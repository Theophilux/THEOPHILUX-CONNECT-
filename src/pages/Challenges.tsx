import confetti from 'canvas-confetti';
import { CheckCircle2, Flame, Search, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { ChallengeCard } from '../components/ChallengeCard';
import { CompleteSheet } from '../components/CompleteSheet';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../hooks/useAuth';
import { useChallenges } from '../hooks/useChallenges';
import { useToast } from '../hooks/useToast';
import { useXP } from '../hooks/useXP';
import { getLevelInfo } from '../lib/levels';
import type { ChallengeStatus } from '../lib/types';
import { Games } from './Games';
import { Leaderboard } from './Leaderboard';

type MainTab = 'challenges' | 'leaderboard' | 'games';
type StatusFilter = 'all' | 'todo' | 'done' | 'for_me';

const BASE_CATEGORIES = [
  'All',
  'Fun',
  'Creative',
  'Friendship',
  'Kenya Vibes',
  'Hustle',
  'Fitness',
  'Brain',
] as const;

export function Challenges() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: MainTab =
    rawTab === 'leaderboard' ? 'leaderboard' : rawTab === 'games' ? 'games' : 'challenges';

  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const { xp, levelInfo, streak, applyOptimisticCompletion } = useXP();
  const {
    challenges,
    dailyChallenge,
    assignedByChallengeId,
    hasDatingCategory,
    loading,
    error,
    refresh,
    completeChallenge,
  } = useChallenges();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [activeChallenge, setActiveChallenge] = useState<ChallengeStatus | null>(null);

  const [floatingXp, setFloatingXp] = useState<{ key: number; amount: number } | null>(null);
  const [levelUpData, setLevelUpData] = useState<{
    level: number;
    name: string;
    emoji: string;
  } | null>(null);

  const categories = useMemo(() => {
    const list: Array<{ key: string; label: string }> = BASE_CATEGORIES.map((c) => ({
      key: c,
      label: c,
    }));
    if (hasDatingCategory) {
      list.push({ key: 'Dating', label: 'Dating 💘' });
    }
    return list;
  }, [hasDatingCategory]);

  const filteredChallenges = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    const filtered = challenges.filter((c) => {
      if (selectedCategory !== 'All') {
        if (c.category.trim().toLowerCase() !== selectedCategory.trim().toLowerCase()) {
          return false;
        }
      }

      if (statusFilter === 'todo' && c.completed) return false;
      if (statusFilter === 'done' && !c.completed) return false;
      if (statusFilter === 'for_me' && !assignedByChallengeId[c.id]) return false;

      if (q) {
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesDesc = c.description.toLowerCase().includes(q);
        const matchesCat = c.category.toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesCat) return false;
      }

      return true;
    });

    // Incomplete challenges first, completed challenges below
    return [...filtered].sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [assignedByChallengeId, challenges, searchText, selectedCategory, statusFilter]);

  const showForMeFilter =
    hasDatingCategory || Object.keys(assignedByChallengeId).length > 0;

  const handleCompleteSubmit = async (params: {
    challenge: ChallengeStatus;
    note: string;
    photoBlob: Blob | null;
    shareOnFeed: boolean;
  }) => {
    const xpGained = await completeChallenge(params);
    setActiveChallenge(null);

    const { leveledUp, nextXp } = applyOptimisticCompletion(xpGained);

    confetti({
      particleCount: leveledUp ? 120 : 65,
      spread: 70,
      origin: { y: 0.65 },
      colors: ['#7C3AED', '#EC4899', '#F59E0B', '#10B981'],
    });

    setFloatingXp({ key: Date.now(), amount: xpGained });
    window.setTimeout(() => setFloatingXp(null), 1700);

    if (leveledUp) {
      const nextInfo = getLevelInfo(nextXp);
      setLevelUpData({
        level: nextInfo.level,
        name: nextInfo.name,
        emoji: nextInfo.emoji,
      });
    } else {
      showToast(`Umeweza! +${xpGained} XP 🔥`, 'success');
    }
  };

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        {/* Top Segmented Control: Challenges | Leaderboard | Games */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 pt-3 pb-3 backdrop-blur-md">
          <div
            role="tablist"
            aria-label="Challenges, Leaderboard, and Games"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-black/5 dark:border-white/8 bg-black/6 dark:bg-[#15151F] p-1"
          >
            {(
              [
                { id: 'challenges', label: 'Challenges' },
                { id: 'leaderboard', label: 'Leaderboard' },
                { id: 'games', label: 'Games' },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() =>
                    setSearchParams(tab.id === 'challenges' ? {} : { tab: tab.id })
                  }
                  className={`min-h-[40px] rounded-xl px-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-brand-gradient text-white shadow-brand-glow'
                      : 'text-[#525266] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {activeTab === 'leaderboard' ? (
          <Leaderboard />
        ) : activeTab === 'games' ? (
          <Games />
        ) : (
          <main className="flex flex-1 flex-col px-4 pt-4 pb-6 space-y-4">
            {/* XP & Streak Header Card */}
            <section className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={profile?.avatar_url} name={displayName} size="md" ring />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold truncate">
                      Lv {levelInfo.level} · {levelInfo.name} {levelInfo.emoji}
                    </p>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      {xp} XP total
                    </p>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/12 px-3 py-1.5 text-xs font-bold text-[#F59E0B] shrink-0 tabular-nums">
                  <Flame size={14} className="fill-[#F59E0B]" />
                  <span>{streak} day streak</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#76768C] dark:text-[#9898B0] tabular-nums">
                  <span>Next level</span>
                  <span>{levelInfo.xpInLevel} / 100 XP</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-brand-gradient transition-all duration-500"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
              </div>
            </section>

            {/* Daily Challenge Hero Card */}
            {loading ? (
              <div className="h-40 animate-pulse rounded-3xl bg-black/10 dark:bg-white/10" />
            ) : dailyChallenge ? (
              <section className="relative overflow-hidden rounded-3xl bg-brand-gradient p-5 text-white shadow-brand-glow space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
                    <Sparkles size={14} />
                    <span>Challenge of the Day</span>
                  </span>
                  <span className="rounded-full bg-black/25 px-2.5 py-1 text-xs font-extrabold tabular-nums">
                    +{dailyChallenge.xp} XP
                  </span>
                </div>

                <div className="space-y-1">
                  <h2 className="font-display text-lg font-extrabold leading-snug">
                    {dailyChallenge.title}
                  </h2>
                  {dailyChallenge.description && (
                    <p className="text-sm text-white/90 leading-relaxed">
                      {dailyChallenge.description}
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  {dailyChallenge.completed ? (
                    <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-black/25 px-4 text-xs font-bold text-white">
                      <CheckCircle2 size={16} />
                      <span>Completed today ✅</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveChallenge(dailyChallenge)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white px-5 text-xs font-bold text-[#111118] shadow-md transition-transform active:scale-95 cursor-pointer"
                    >
                      Complete daily challenge
                    </button>
                  )}
                </div>
              </section>
            ) : null}

            {/* Category Chips (horizontal scroll) */}
            <div
              className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5"
              aria-label="Challenge categories"
            >
              {categories.map((cat) => {
                const active = selectedCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setSelectedCategory(cat.key)}
                    className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-brand-gradient text-white shadow-brand-glow'
                        : 'border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7] hover:border-[#EC4899]/50'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Search + To do | Done Filter */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex flex-1 items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
                <Search size={15} className="shrink-0 text-[#76768C]" />
                <input
                  type="search"
                  placeholder="Search challenges..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
                />
              </div>

              <div
                role="group"
                aria-label="Completion status filter"
                className={`grid gap-1 rounded-full border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-1 shrink-0 ${
                  showForMeFilter ? 'grid-cols-4' : 'grid-cols-3'
                }`}
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'todo', label: 'To do' },
                    { id: 'done', label: 'Done' },
                    ...(showForMeFilter ? [{ id: 'for_me', label: 'For me' }] : []),
                  ] as Array<{ id: StatusFilter; label: string }>
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      className={`min-h-[34px] rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-brand-gradient text-white'
                          : 'text-[#525266] dark:text-[#9898B0]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Challenges List */}
            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-36 rounded-2xl bg-black/8 dark:bg-white/10" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
                <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
                <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
                  Try again
                </GradientButton>
              </div>
            ) : filteredChallenges.length === 0 ? (
              <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-2">
                <p className="font-display text-base font-bold">
                  {statusFilter === 'for_me'
                    ? 'No Date Dares assigned yet 💘'
                    : 'No challenges found 🔍'}
                </p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                  {statusFilter === 'for_me'
                    ? 'When a Dating match sends you a Date Dare in chat, it will appear right here.'
                    : 'Try another category or clear your search filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredChallenges.map((c) => (
                  <ChallengeCard
                    key={c.id}
                    challenge={c}
                    assignedLabel={assignedByChallengeId[c.id]?.label ?? null}
                    onSelect={(item) => setActiveChallenge(item)}
                  />
                ))}
              </div>
            )}
          </main>
        )}
      </div>

      <BottomNav />

      {/* Complete Challenge Bottom Sheet */}
      <AnimatePresence>
        {activeChallenge && (
          <CompleteSheet
            challenge={activeChallenge}
            onClose={() => setActiveChallenge(null)}
            onSubmit={handleCompleteSubmit}
          />
        )}
      </AnimatePresence>

      {/* Floating +XP Toast Animation */}
      <AnimatePresence>
        {floatingXp && (
          <motion.div
            key={floatingXp.key}
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: -40, scale: 1.08 }}
            exit={{ opacity: 0, y: -80 }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-full bg-brand-gradient px-5 py-2.5 font-display text-base font-extrabold text-white shadow-brand-glow tabular-nums"
          >
            +{floatingXp.amount} XP 🔥
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-screen LEVEL UP Celebration */}
      <AnimatePresence>
        {levelUpData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label="Level up celebration"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-6"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-[380px] rounded-3xl border border-white/15 bg-[#15151F] p-7 text-center text-white shadow-2xl space-y-5"
            >
              <button
                type="button"
                onClick={() => setLevelUpData(null)}
                aria-label="Close level up modal"
                className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-gradient text-4xl shadow-brand-glow">
                {levelUpData.emoji}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#F59E0B]">
                  LEVEL UP 🎉
                </p>
                <h2 className="font-display text-2xl font-extrabold">
                  Level {levelUpData.level} · {levelUpData.name}
                </h2>
                <p className="text-sm text-[#B4B4C7]">
                  Fire! You are climbing the ranks across Kenya. Keep the streak alive!
                </p>
              </div>

              <GradientButton onClick={() => setLevelUpData(null)}>
                Poa! Keep going 🔥
              </GradientButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
