import {
  Activity,
  FileText,
  Flag,
  Heart,
  RefreshCw,
  Target,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AdminStats } from '../../lib/types';

export function AdminDashboard({ onOpenReports }: { onOpenReports?: () => void }) {
  const { showToast } = useToast();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pullOffset, setPullOffset] = useState(0);
  const startYRef = useRef<number | null>(null);

  const loadStats = useCallback(
    async (isManual = false) => {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      if (isManual) setRefreshing(true);
      try {
        const { data, error } = await supabase.rpc('admin_stats');
        if (error) throw error;
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
        if (row) {
          setStats({
            total_users: Number(row.total_users ?? 0),
            active_today: Number(row.active_today ?? 0),
            posts_today: Number(row.posts_today ?? 0),
            dares_completed: Number(row.dares_completed ?? 0),
            open_reports: Number(row.open_reports ?? 0),
            new_signups_week: Number(row.new_signups_week ?? 0),
            active_dating_profiles: Number(row.active_dating_profiles ?? 0),
            total_xp: Number(row.total_xp ?? 0),
          });
        }
      } catch {
        showToast('Could not load admin stats.', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 4) {
      startYRef.current = e.touches[0].clientY;
    } else {
      startYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 0) setPullOffset(Math.min(72, dy * 0.45));
  };

  const handleTouchEnd = () => {
    if (pullOffset > 44) {
      void loadStats(true);
    }
    setPullOffset(0);
    startYRef.current = null;
  };

  const cards = [
    {
      label: 'Total users',
      value: stats?.total_users ?? 0,
      Icon: Users,
      accent: 'text-[#7C3AED] bg-[#7C3AED]/12',
    },
    {
      label: 'Active today',
      value: stats?.active_today ?? 0,
      Icon: Activity,
      accent: 'text-emerald-500 bg-emerald-500/12',
    },
    {
      label: 'Posts today',
      value: stats?.posts_today ?? 0,
      Icon: FileText,
      accent: 'text-[#EC4899] bg-[#EC4899]/12',
    },
    {
      label: 'Dares completed',
      value: stats?.dares_completed ?? 0,
      Icon: Target,
      accent: 'text-[#F59E0B] bg-[#F59E0B]/12',
    },
    {
      label: 'Open reports',
      value: stats?.open_reports ?? 0,
      Icon: Flag,
      accent: 'text-rose-500 bg-rose-500/12',
      onClick: onOpenReports,
    },
    {
      label: 'New signups (7d)',
      value: stats?.new_signups_week ?? 0,
      Icon: UserPlus,
      accent: 'text-sky-500 bg-sky-500/12',
    },
    {
      label: 'Dating profiles',
      value: stats?.active_dating_profiles ?? 0,
      Icon: Heart,
      accent: 'text-pink-500 bg-pink-500/12',
    },
    {
      label: 'Total XP earned',
      value: stats?.total_xp ?? 0,
      Icon: Zap,
      accent: 'text-amber-500 bg-amber-500/12',
    },
  ];

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="space-y-4"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
          {pullOffset > 20 ? 'Release to refresh…' : 'Live community overview'}
        </p>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadStats(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {cards.map((card) => {
            const Icon = card.Icon;
            const Wrapper = card.onClick ? 'button' : 'div';
            return (
              <Wrapper
                key={card.label}
                type={card.onClick ? 'button' : undefined}
                onClick={card.onClick}
                className={`rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 text-left space-y-2 ${
                  card.onClick ? 'cursor-pointer hover:border-rose-500/40' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}
                  >
                    <Icon size={17} />
                  </span>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold tabular-nums">
                    {card.value.toLocaleString()}
                  </p>
                  <p className="text-xs font-medium text-[#76768C] dark:text-[#9898B0]">
                    {card.label}
                  </p>
                </div>
              </Wrapper>
            );
          })}
        </div>
      )}
    </div>
  );
}
