import { Loader2, MessageSquarePlus, RefreshCw, Search, Users } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useMemo, useRef, useState, type TouchEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { NewChatSheet } from '../components/NewChatSheet';
import { useConversations } from '../hooks/useConversations';
import { formatInboxTime } from '../lib/timeUtils';
import { Classes } from './Classes';

export function Chats() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'classes' ? 'classes' : 'chats';

  const { conversations, loading, refreshing, error, refresh } = useConversations();
  const [searchText, setSearchText] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);

  // Pull-to-refresh state
  const touchStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const filteredConversations = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const name = c.is_group
        ? c.title || 'Group'
        : c.other_display_name || c.other_username || '';
      const uname = c.other_username || '';
      const preview = c.last_body || '';
      return (
        name.toLowerCase().includes(q) ||
        uname.toLowerCase().includes(q) ||
        preview.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchText]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (activeTab !== 'chats') return;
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
      setPullDistance(Math.min(72, dy * 0.45));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 50 && !refreshing) {
      refresh();
    }
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  return (
    <MobileShell withBottomNavPadding>
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex flex-1 flex-col"
      >
        {/* Top Segmented Control: Chats | Classes */}
        <header className="sticky top-0 z-30 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 pt-3 pb-3 backdrop-blur-md">
          <div
            role="tablist"
            aria-label="Chats and Classes"
            className="grid grid-cols-2 gap-1 rounded-2xl bg-black/6 dark:bg-[#15151F] p-1 border border-black/5 dark:border-white/8"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chats'}
              onClick={() => setSearchParams({})}
              className={`min-h-[40px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'chats'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              Chats
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'classes'}
              onClick={() => setSearchParams({ tab: 'classes' })}
              className={`min-h-[40px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'classes'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white'
              }`}
            >
              Classes
            </button>
          </div>
        </header>

        {activeTab === 'classes' ? (
          <Classes />
        ) : (
          <main className="flex flex-1 flex-col px-4 pt-3 pb-6">
            {/* Pull-to-refresh indicator */}
            {(pullDistance > 8 || refreshing) && (
              <div
                style={{ height: refreshing ? 40 : pullDistance }}
                className="flex items-center justify-center overflow-hidden text-xs font-medium text-[#EC4899]"
              >
                <Loader2 size={16} className="animate-spin mr-2" />
                <span>{refreshing ? 'Refreshing inbox...' : 'Release to refresh'}</span>
              </div>
            )}

            {/* Search Inbox */}
            <div className="relative mb-3 flex items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
              <Search size={16} className="shrink-0 text-[#76768C]" />
              <input
                type="search"
                placeholder="Search chats..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
              />
            </div>

            {loading ? (
              <div className="space-y-2.5 pt-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] p-3 animate-pulse"
                  >
                    <div className="h-12 w-12 rounded-full bg-black/8 dark:bg-white/10" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-36 rounded bg-black/8 dark:bg-white/10" />
                      <div className="h-3 w-48 rounded bg-black/6 dark:bg-white/8" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
                <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
                <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw size={15} />
                    <span>Retry</span>
                  </span>
                </GradientButton>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
                <p className="font-display text-lg font-bold">
                  {searchText.trim()
                    ? 'No matching chats'
                    : 'No chats yet. Say hi to a friend 👋'}
                </p>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  {searchText.trim()
                    ? 'Try searching a different name.'
                    : 'Start a 1-to-1 DM or create a group with your squad.'}
                </p>
                {!searchText.trim() && (
                  <div className="flex justify-center pt-1">
                    <GradientButton fullWidth={false} onClick={() => setNewChatOpen(true)}>
                      New chat
                    </GradientButton>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredConversations.map((conv) => {
                  const displayName = conv.is_group
                    ? conv.title || 'Group Chat'
                    : conv.other_display_name || conv.other_username || 'Friend';
                  const unread = Number(conv.unread_count ?? 0);
                  const isUnread = unread > 0;
                  const previewText = conv.last_body
                    ? conv.last_body
                    : conv.last_at
                      ? '📷 Photo'
                      : 'Start chatting...';

                  return (
                    <button
                      key={conv.conversation_id}
                      type="button"
                      onClick={() => navigate(`/chats/${conv.conversation_id}`)}
                      className={`flex min-h-[68px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        isUnread
                          ? 'border-[#EC4899]/35 bg-white dark:bg-[#181826]'
                          : 'border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      {conv.is_group ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-sm">
                          <Users size={21} />
                        </div>
                      ) : (
                        <Avatar
                          src={conv.other_avatar_url}
                          name={displayName}
                          size="md"
                          ring={isUnread}
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-sm ${
                              isUnread
                                ? 'font-extrabold text-[#111118] dark:text-white'
                                : 'font-semibold text-[#111118] dark:text-[#F5F5FA]'
                            }`}
                          >
                            {displayName}
                          </p>
                          <span className="shrink-0 text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                            {formatInboxTime(conv.last_at)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-xs ${
                              isUnread
                                ? 'font-bold text-[#111118] dark:text-[#E8E8F2]'
                                : 'text-[#76768C] dark:text-[#9898B0]'
                            }`}
                          >
                            {previewText}
                          </p>

                          {isUnread && (
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-gradient px-1.5 text-[10.5px] font-bold text-white tabular-nums">
                              {unread > 99 ? '99+' : unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        )}
      </div>

      {/* Floating New Chat Button (only on Chats segment) */}
      {activeTab === 'chats' && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-30 flex w-full max-w-[480px] -translate-x-1/2 justify-end px-4">
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            aria-label="New chat"
            className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-5 text-sm font-semibold text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer"
          >
            <MessageSquarePlus size={18} />
            <span>New chat</span>
          </button>
        </div>
      )}

      <BottomNav />

      <AnimatePresence>
        {newChatOpen && <NewChatSheet open={newChatOpen} onClose={() => setNewChatOpen(false)} />}
      </AnimatePresence>
    </MobileShell>
  );
}
