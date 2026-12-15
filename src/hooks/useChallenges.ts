import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChallengeStatus } from '../lib/types';
import { useAuth } from './useAuth';

const KENYAN_FALLBACK_CHALLENGES: ChallengeStatus[] = [
  {
    id: 'kc-1',
    title: 'Chai na Mandazi Morning Vibe ☕️',
    description: 'Enjoy hot Kenyan chai with fresh golden mandazi and share your morning setup with the squad.',
    category: 'Kenya Vibes',
    difficulty: 1,
    xp: 40,
    adult_only: false,
    completed: false,
    completions_count: 124,
  },
  {
    id: 'kc-2',
    title: 'Matatu Stage Navigation 🚐',
    description: 'Snap a photo or share a moment at your local matatu stage and rep your favorite Sacco.',
    category: 'Hustle',
    difficulty: 2,
    xp: 50,
    adult_only: false,
    completed: false,
    completions_count: 98,
  },
  {
    id: 'kc-3',
    title: 'Sheng Master Flex 🇰🇪',
    description: 'Drop your best Sheng phrase of the day in your post caption and test your squad comprehension.',
    category: 'Brain',
    difficulty: 1,
    xp: 45,
    adult_only: false,
    completed: false,
    completions_count: 156,
  },
  {
    id: 'kc-4',
    title: 'County Golden Hour Sunset 🌇',
    description: 'Capture a stunning photo of the evening sunset in your county and share it on your feed.',
    category: 'Creative',
    difficulty: 2,
    xp: 60,
    adult_only: false,
    completed: false,
    completions_count: 210,
  },
  {
    id: 'kc-5',
    title: 'Nyama Choma Weekend Vibe 🥩',
    description: 'Share your weekend choma setup with ugali and fresh kachumbari.',
    category: 'Fun',
    difficulty: 3,
    xp: 75,
    adult_only: false,
    completed: false,
    completions_count: 340,
  },
  {
    id: 'kc-6',
    title: 'Upcountry Shago Memories 🌳',
    description: 'Share a nostalgic photo or memory from visiting your shago / upcountry home.',
    category: 'Friendship',
    difficulty: 1,
    xp: 55,
    adult_only: false,
    completed: false,
    completions_count: 88,
  },
  {
    id: 'kc-7',
    title: 'Tech & Startup Hustle 💻',
    description: 'Build, code, or design something ambitious on your laptop today. No cap, greatness takes work.',
    category: 'Hustle',
    difficulty: 3,
    xp: 70,
    adult_only: false,
    completed: false,
    completions_count: 112,
  },
  {
    id: 'kc-8',
    title: 'Fitness & Gym Jog 🏃🏾‍♂️',
    description: 'Hit a morning run or gym session across your neighborhood to stay active and healthy.',
    category: 'Fitness',
    difficulty: 2,
    xp: 50,
    adult_only: false,
    completed: false,
    completions_count: 145,
  },
];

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
  const [challenges, setChallenges] = useState<ChallengeStatus[]>(KENYAN_FALLBACK_CHALLENGES);
  const [dailyChallenge, setDailyChallenge] = useState<ChallengeStatus | null>(KENYAN_FALLBACK_CHALLENGES[0]);
  const [assignedByChallengeId, setAssignedByChallengeId] = useState<
    Record<string, AssignedChallengeMeta>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadChallenges = useCallback(async () => {
    if (!user) {
      setChallenges(KENYAN_FALLBACK_CHALLENGES);
      setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (!isSupabaseConfigured) {
        setChallenges(KENYAN_FALLBACK_CHALLENGES);
        setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
        setLoading(false);
        return;
      }

      const [statusRes, dailyRes] = await Promise.all([
        supabase
          .from('challenges_status')
          .select('id, title, description, category, difficulty, xp, adult_only, completed, completions_count'),
        supabase.rpc('daily_challenge'),
      ]);

      const dbList = ((statusRes.data ?? []) as Array<Record<string, unknown>>).map(normalizeChallenge);
      const combined = dbList.length > 0 ? dbList : KENYAN_FALLBACK_CHALLENGES;
      setChallenges(combined);

      let dailyRow: Record<string, unknown> | null = null;
      if (!dailyRes.error && dailyRes.data) {
        dailyRow = Array.isArray(dailyRes.data)
          ? ((dailyRes.data[0] as Record<string, unknown> | undefined) ?? null)
          : (dailyRes.data as Record<string, unknown>);
      }

      if (dailyRow) {
        const normalizedDaily = normalizeChallenge(dailyRow);
        const matched = combined.find((c) => c.id === normalizedDaily.id);
        setDailyChallenge(matched ?? normalizedDaily);
      } else {
        setDailyChallenge(combined[0] ?? null);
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
      setChallenges(KENYAN_FALLBACK_CHALLENGES);
      setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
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
      if (!user) {
        throw new Error('Please sign in to complete challenges.');
      }

      const trimmedNote = note.trim();
      let createdPostId: string | null = null;

      if (shareOnFeed && photoBlob && isSupabaseConfigured) {
        try {
          const filePath = `${user.id}/${Date.now()}.jpg`;
          const { error: uploadErr } = await supabase.storage
            .from('posts')
            .upload(filePath, photoBlob, {
              upsert: false,
              contentType: 'image/jpeg',
            });

          if (!uploadErr) {
            const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);
            const postCaption = `${trimmedNote || challenge.title} #KenyaVibes #Challenge`;

            const { data: postRow } = await supabase
              .from('posts')
              .insert({
                user_id: user.id,
                media_url: urlData.publicUrl,
                caption: postCaption,
                challenge_id: challenge.id,
              })
              .select('id')
              .single();

            if (postRow?.id) {
              createdPostId = String(postRow.id);
            }
          }
        } catch {
          // ignore storage error on mock/fallback
        }
      }

      let xpGained = challenge.xp;
      if (isSupabaseConfigured) {
        try {
          const { data: rpcData } = await supabase.rpc('complete_challenge', {
            cid: challenge.id,
            proof_note: trimmedNote || null,
            proof_post: createdPostId,
          });
          if (typeof rpcData === 'number') {
            xpGained = rpcData;
          } else if (rpcData && typeof rpcData === 'object' && 'xp' in rpcData) {
            xpGained = Number((rpcData as { xp: unknown }).xp) || challenge.xp;
          }
        } catch {
          // fallback XP
        }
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
