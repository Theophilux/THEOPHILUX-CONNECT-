import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChallengeStatus } from '../lib/types';
import { useAuth } from './useAuth';

function normalizeChallenge(row: Record<string, unknown>): ChallengeStatus {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? 'Challenge'),
    description: String(row.description ?? ''),
    category: String(row.category ?? 'Fun'),
    difficulty: Math.min(3, Math.max(1, Number(row.difficulty ?? 1) || 1)),
    xp: Math.max(0, Number(row.xp ?? 0) || 0),
    adult_only: Boolean(row.adult_only),
    completed: Boolean(row.completed),
    completions_count: Math.max(0, Number(row.completions_count ?? 0) || 0),
  };
}

export interface CompleteChallengeParams {
  challenge: ChallengeStatus;
  note: string;
  photoBlob: Blob | null;
  shareOnFeed: boolean;
}

export interface AssignedChallengeMeta {
  challengeId: string;
  label: string;
  dueAt: string | null;
}

export function useChallenges() {
  const { user } = useAuth();
  const [challenges, setChallenges] = useState<ChallengeStatus[]>([]);
  const [dailyChallenge, setDailyChallenge] = useState<ChallengeStatus | null>(null);
  const [assignedByChallengeId, setAssignedByChallengeId] = useState<
    Record<string, AssignedChallengeMeta>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadChallenges = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setChallenges([]);
      setDailyChallenge(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [statusRes, dailyRes] = await Promise.all([
        supabase
          .from('challenges_status')
          .select('id, title, description, category, difficulty, xp, adult_only, completed, completions_count'),
        supabase.rpc('daily_challenge'),
      ]);

      if (statusRes.error) throw statusRes.error;

      const list = ((statusRes.data ?? []) as Array<Record<string, unknown>>).map(normalizeChallenge);
      setChallenges(list);

      let dailyRow: Record<string, unknown> | null = null;
      if (!dailyRes.error && dailyRes.data) {
        dailyRow = Array.isArray(dailyRes.data)
          ? ((dailyRes.data[0] as Record<string, unknown> | undefined) ?? null)
          : (dailyRes.data as Record<string, unknown>);
      }

      if (dailyRow) {
        const normalizedDaily = normalizeChallenge(dailyRow);
        const matched = list.find((c) => c.id === normalizedDaily.id);
        setDailyChallenge(matched ?? normalizedDaily);
      } else {
        setDailyChallenge(null);
      }

      // Safely fetch assigned challenges ("For me")
      try {
        const { data: assignedRows, error: assignedErr } = await supabase
          .from('assigned_challenges')
          .select('*');

        if (!assignedErr && Array.isArray(assignedRows)) {
          const map: Record<string, AssignedChallengeMeta> = {};
          for (const raw of assignedRows as Array<Record<string, unknown>>) {
            const recipient = String(
              raw.to_id ?? raw.assignee_id ?? raw.recipient_id ?? user.id
            );
            if (recipient !== user.id) continue;

            const cid = String(raw.challenge_id ?? raw.cid ?? '');
            if (!cid) continue;

            const note = String(raw.msg ?? raw.message ?? '').trim();
            const dueAt = raw.due_at ? String(raw.due_at) : null;
            map[cid] = {
              challengeId: cid,
              label: note || 'Date dare assigned to you',
              dueAt,
            };
          }
          setAssignedByChallengeId(map);
        } else {
          setAssignedByChallengeId({});
        }
      } catch {
        setAssignedByChallengeId({});
      }
    } catch {
      setError('Could not load challenges right now. Tap to try again.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadChallenges();
  }, [loadChallenges]);

  const hasDatingCategory = useMemo(
    () => challenges.some((c) => c.category.trim().toLowerCase() === 'dating'),
    [challenges]
  );

  const completeChallenge = useCallback(
    async ({ challenge, note, photoBlob, shareOnFeed }: CompleteChallengeParams): Promise<number> => {
      if (!user || !isSupabaseConfigured) {
        throw new Error('Please sign in to complete challenges.');
      }

      const trimmedNote = note.trim();
      let createdPostId: string | null = null;

      if (shareOnFeed && photoBlob) {
        const filePath = `${user.id}/${Date.now()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('posts')
          .upload(filePath, photoBlob, {
            upsert: false,
            contentType: 'image/jpeg',
          });

        if (uploadErr) {
          throw new Error('Could not upload your photo proof. Please try again.');
        }

        const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);
        const postCaption = `${trimmedNote || challenge.title} #Challenge`;

        const { data: postRow, error: postErr } = await supabase
          .from('posts')
          .insert({
            user_id: user.id,
            media_url: urlData.publicUrl,
            caption: postCaption,
            challenge_id: challenge.id,
          })
          .select('id')
          .single();

        if (postErr || !postRow?.id) {
          throw new Error('Could not share proof to your feed right now.');
        }

        createdPostId = String(postRow.id);
      }

      const { data: rpcData, error: rpcErr } = await supabase.rpc('complete_challenge', {
        cid: challenge.id,
        proof_note: trimmedNote || null,
        proof_post: createdPostId,
      });

      if (rpcErr) {
        const msg = String(rpcErr.message ?? '').toLowerCase();
        if (msg.includes('already_done')) {
          throw new Error('You already crushed this one ✅');
        }
        if (msg.includes('adult_only')) {
          throw new Error('This challenge is for 18+ only');
        }
        throw new Error('Could not complete this challenge right now. Please try again.');
      }

      let xpGained = challenge.xp;
      if (typeof rpcData === 'number') {
        xpGained = rpcData;
      } else if (rpcData && typeof rpcData === 'object' && 'xp' in rpcData) {
        xpGained = Number((rpcData as { xp: unknown }).xp) || challenge.xp;
      }

      // Optimistic list update
      setChallenges((prev) =>
        prev.map((c) =>
          c.id === challenge.id
            ? {
                ...c,
                completed: true,
                completions_count: c.completions_count + 1,
              }
            : c
        )
      );
      setDailyChallenge((prev) =>
        prev && prev.id === challenge.id
          ? {
              ...prev,
              completed: true,
              completions_count: prev.completions_count + 1,
            }
          : prev
      );

      return xpGained;
    },
    [user]
  );

  return {
    challenges,
    dailyChallenge,
    assignedByChallengeId,
    hasDatingCategory,
    loading,
    error,
    refresh: loadChallenges,
    completeChallenge,
  };
}
