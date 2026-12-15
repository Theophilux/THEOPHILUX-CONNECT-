import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeKenyaStreak, getBadgesForCount, getLevelInfo, toKenyaDateKey } from '../lib/levels';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './useAuth';

export function useXP() {
  const { user, profile, refreshProfile } = useAuth();

  const [submissionDates, setSubmissionDates] = useState<string[]>([]);
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [optimisticXpBump, setOptimisticXpBump] = useState<number>(0);
  const [baseProfileXp, setBaseProfileXp] = useState<number>(Number(profile?.xp ?? 0));
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const serverXp = Number(profile?.xp ?? 0);
    setBaseProfileXp(serverXp);
    setOptimisticXpBump(0);
  }, [profile?.xp]);

  const fetchSubmissions = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setSubmissionDates([]);
      setCompletedCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('challenge_submissions')
        .select('challenge_id, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = (data ?? []) as Array<{ challenge_id: string; created_at: string }>;
      setCompletedCount(rows.length);
      setSubmissionDates(rows.map((r) => String(r.created_at)));
    } catch {
      // Keep prior state silently if transient
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const xp = useMemo(
    () => Math.max(0, baseProfileXp + optimisticXpBump),
    [baseProfileXp, optimisticXpBump]
  );

  const levelInfo = useMemo(() => getLevelInfo(xp), [xp]);
  const streak = useMemo(() => computeKenyaStreak(submissionDates), [submissionDates]);
  const badges = useMemo(() => getBadgesForCount(completedCount), [completedCount]);

  const applyOptimisticCompletion = useCallback(
    (xpGained: number) => {
      const prevLevel = getLevelInfo(xp).level;
      const nextXp = xp + Math.max(0, xpGained);
      const nextLevel = getLevelInfo(nextXp).level;

      setOptimisticXpBump((prev) => prev + Math.max(0, xpGained));
      setCompletedCount((prev) => prev + 1);

      const nowIso = new Date().toISOString();
      const todayKey = toKenyaDateKey(nowIso);
      setSubmissionDates((prev) => {
        if (prev.some((ts) => toKenyaDateKey(ts) === todayKey)) {
          return prev;
        }
        return [nowIso, ...prev];
      });

      void Promise.all([refreshProfile(), fetchSubmissions()]);

      return {
        leveledUp: nextLevel > prevLevel,
        newLevel: nextLevel,
        nextXp,
      };
    },
    [fetchSubmissions, refreshProfile, xp]
  );

  const refresh = useCallback(async () => {
    await Promise.all([refreshProfile(), fetchSubmissions()]);
  }, [fetchSubmissions, refreshProfile]);

  return {
    xp,
    levelInfo,
    streak,
    completedCount,
    badges,
    loading,
    applyOptimisticCompletion,
    refresh,
  };
}
