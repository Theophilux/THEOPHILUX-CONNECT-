import { ArrowUp, Crown, Loader2, Menu, RefreshCw, Search, Video } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { StoriesRow } from '../components/StoriesRow';
import { StoryViewer } from '../components/StoryViewer';
import { useAuth } from '../hooks/useAuth';
import { useIsAdultUser } from '../hooks/useDating';
import { useFeed, type FeedTab } from '../hooks/useFeed';
import { fetchCaptionPermissions } from '../lib/captionThis';
import type { FeedPost, StoryGroup } from '../lib/types';

export function Home() {
  const navigate = useNavigate();
  const { user, isOwner } = useAuth();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const [hasAdminAccess, setHasAdminAccess] = useState(isOwner);

  useEffect(() => {
    if (!user) {
      setHasAdminAccess(false);
      return;
    }
    if (isOwner) {
      setHasAdminAccess(true);
    }
    let active = true;
    fetchCaptionPermissions()
      .then((p) => {
        if (active) {
          setHasAdminAccess(
            isOwner || p.is_founder || p.is_global_admin || p.is_community_admin
          );
        }
      })
      .catch(() => {
        if (active) setHasAdminAccess(isOwner);
      });
    return () => {
      active = false;
    };
  }, [isOwner, user]);

  const [tab, setTab] = useState<FeedTab>('for_you');
  const {
    posts,
    loading,
    loadingMore,
    refreshing,
    hasMore,
    error,
    hasNewPosts,
    refresh,
    loadMore,
    toggleLike,
    deletePost,
    removePostsByUser,
    incrementCommentCount,
  } = useFeed(tab);

  const [storyViewerState, setStoryViewerState] = useState<{
    groups: StoryGroup[];
    startIndex: number;
  } | null>(null);
  const [storiesRefreshTick, setStoriesRefreshTick] = useState(0);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Pull-to-refresh state
  const touchStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore, loading]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 2) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0 && window.scrollY <= 2) {
      setPullDistance(Math.min(76, dy * 0.45));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 52 && !refreshing) {
      refresh();
      setStoriesRefreshTick((n) => n + 1);
    }
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  const handleTapNewPosts = async () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await refresh();
  };

  return (
    <MobileShell withBottomNavPadding>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex flex-1 flex-col"
      >
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 backdrop-blur-md">
          <Logo size="sm" />

          <div className="flex items-center gap-1.5">
            {hasAdminAccess && (
              <button
                type="button"
                onClick={() => navigate('/games/caption-this?tab=admin')}
                aria-label="Open Owner Admin Studio"
                title="Owner & Admin Studio"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F59E0B]/15 text-[#F59E0B] hover:bg-[#F59E0B]/25 transition-colors cursor-pointer"
              >
                <Crown size={19} />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/reels')}
              aria-label="Open Reels"
              title="Reels Feed"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Video size={20} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/search')}
              aria-label="Search people"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Search size={21} />
            </button>
            {adultReady && isAdult && (
              <button
                type="button"
                onClick={() => navigate('/dating')}
                aria-label="Open Dating"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-gradient text-lg text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer"
              >
                <span aria-hidden="true">💘</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((p) => !p)}
                aria-label="More menu"
                title="More Features"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Menu size={21} />
              </button>

              {moreMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMoreMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl py-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        navigate('/dating');
                      }}
                      className="flex min-h-[44px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <span className="text-lg">💘</span>
                      <span>Dating 18+ 💘</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        navigate('/reels');
                      }}
                      className="flex min-h-[44px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Video size={17} className="text-[#EC4899]" />
                      <span>Reels Feed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        navigate('/challenges?tab=games');
                      }}
                      className="flex min-h-[44px] w-full items-center gap-3 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <span className="text-lg">🎮</span>
                      <span>Squad Games &amp; Trivia</span>
                    </button>
                    {hasAdminAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          navigate('/games/caption-this?tab=admin');
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 px-4 text-sm font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/10 cursor-pointer"
                      >
                        <Crown size={17} />
                        <span>Admin Studio</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Realtime "New posts ↑" Floating Pill */}
        <AnimatePresence>
          {hasNewPosts && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              onClick={handleTapNewPosts}
              className="fixed top-16 left-1/2 z-30 flex min-h-[38px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-brand-gradient px-4 py-1.5 text-xs font-bold text-white shadow-brand-glow cursor-pointer"
            >
              <ArrowUp size={14} strokeWidth={2.6} />
              <span>New posts</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Pull-to-refresh visual indicator */}
        {(pullDistance > 8 || refreshing) && (
          <div
            style={{ height: refreshing ? 44 : pullDistance }}
            className="flex items-center justify-center overflow-hidden text-xs font-medium text-[#EC4899] transition-all"
          >
            <Loader2 size={18} className="animate-spin mr-2" />
            <span>{refreshing ? 'Refreshing feed...' : 'Release to refresh'}</span>
          </div>
        )}

        {/* Stories Row */}
        <StoriesRow
          refreshTrigger={storiesRefreshTick}
          onOpenStories={(groups, startIndex) =>
            setStoryViewerState({ groups, startIndex })
          }
        />

        {/* Feed Tabs: For You | Following */}
        <div
          role="tablist"
          aria-label="Feed filter"
          className="grid grid-cols-2 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          {(
            [
              { id: 'for_you', label: 'For You' },
              { id: 'following', label: 'Following' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative flex min-h-[46px] items-center justify-center text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-[#111118] dark:text-white'
                    : 'text-[#76768C] dark:text-[#8E8EA8] hover:text-[#111118] dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-6 right-6 h-[2.5px] rounded-full bg-brand-gradient" />
                )}
              </button>
            );
          })}
        </div>

        {/* Feed Body */}
        <main className="flex-1">
          {loading ? (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {Array.from({ length: 2 }).map((_, idx) => (
                <div key={idx} className="p-4 space-y-3 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-black/8 dark:bg-white/10" />
                    <div className="space-y-1.5">
                      <div className="h-3 w-28 rounded bg-black/8 dark:bg-white/10" />
                      <div className="h-2.5 w-20 rounded bg-black/6 dark:bg-white/8" />
                    </div>
                  </div>
                  <div className="aspect-[4/5] w-full rounded-2xl bg-black/8 dark:bg-white/8" />
                  <div className="h-3 w-24 rounded bg-black/8 dark:bg-white/10" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw size={15} />
                  <span>Retry</span>
                </span>
              </GradientButton>
            </div>
          ) : posts.length === 0 ? (
            <div className="m-5 rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
              <p className="font-display text-lg font-bold">
                {tab === 'following'
                  ? 'Follow some Theophilux friends to fill your feed 🔥'
                  : 'No posts yet — drop the first vibe ✨'}
              </p>
              <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                {tab === 'following'
                  ? 'Search for friends across all 47 counties and follow them to see their posts here.'
                  : 'Snap a photo or share a moment with the squad.'}
              </p>
              <div className="pt-1 flex justify-center">
                <GradientButton
                  fullWidth={false}
                  onClick={() => navigate(tab === 'following' ? '/search' : '/add')}
                >
                  {tab === 'following' ? 'Find friends' : 'Create post'}
                </GradientButton>
              </div>
            </div>
          ) : (
            <div>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onToggleLike={toggleLike}
                  onOpenComments={setActiveCommentsPost}
                  onDeletePost={deletePost}
                  onUserBlocked={removePostsByUser}
                />
              ))}

              <div ref={sentinelRef} className="py-6 flex items-center justify-center">
                {loadingMore ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#EC4899]" />
                ) : !hasMore ? (
                  <p className="text-xs text-[#76768C] dark:text-[#8E8EA8]">
                    You&apos;re all caught up 🔥
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </main>
      </div>

      <BottomNav />

      {storyViewerState && (
        <StoryViewer
          groups={storyViewerState.groups}
          initialGroupIndex={storyViewerState.startIndex}
          onClose={() => {
            setStoryViewerState(null);
            setStoriesRefreshTick((n) => n + 1);
          }}
          onStoryDeleted={() => setStoriesRefreshTick((n) => n + 1)}
        />
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={incrementCommentCount}
          />
        )}
      </AnimatePresence>
    </MobileShell>
  );
}
