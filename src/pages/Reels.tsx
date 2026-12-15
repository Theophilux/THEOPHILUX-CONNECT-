import { Heart, MessageCircle, Music, RefreshCw, Send, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../hooks/useAuth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';

export function Reels() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [reels, setReels] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchReels = async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('feed_posts')
        .select(
          'id, user_id, class_id, media_url, caption, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me'
        )
        .order('created_at', { ascending: false })
        .limit(20);

      if (err) throw err;
      setReels((data ?? []) as FeedPost[]);
    } catch {
      setError('Could not load Reels right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReels();
  }, []);

  const handleToggleLike = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const target = reels.find((r) => r.id === postId);
    if (!target) return;

    const nextLiked = !target.liked_by_me;
    setReels((prev) =>
      prev.map((r) =>
        r.id === postId
          ? {
              ...r,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, r.likes_count + (nextLiked ? 1 : -1)),
            }
          : r
      )
    );

    try {
      if (nextLiked) {
        await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id });
      } else {
        await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', user.id);
      }
    } catch {
      // Revert on error
      setReels((prev) =>
        prev.map((r) =>
          r.id === postId
            ? { ...r, liked_by_me: target.liked_by_me, likes_count: target.likes_count }
            : r
        )
      );
    }
  };

  const activeReel = reels[currentIndex];

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col bg-black text-white relative overflow-hidden">
        {/* Top Bar */}
        <header className="absolute top-0 left-0 right-0 z-30 flex h-14 items-center justify-between px-4 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow">
              <Sparkles size={15} />
            </span>
            <h1 className="font-display text-base font-bold tracking-wide">Reels</h1>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-md text-white transition-colors cursor-pointer"
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </header>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-primary border-t-transparent" />
          </div>
        ) : error ? (
          <div className="m-auto p-6 text-center space-y-3">
            <p className="text-sm text-rose-400">{error}</p>
            <GradientButton variant="secondary" fullWidth={false} onClick={fetchReels}>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw size={15} />
                <span>Retry</span>
              </span>
            </GradientButton>
          </div>
        ) : reels.length === 0 ? (
          <div className="m-auto p-8 text-center space-y-4">
            <p className="font-display text-lg font-bold">No Reels yet</p>
            <p className="text-sm text-white/70">Share a video or photo to kick off Reels.</p>
            <GradientButton fullWidth={false} onClick={() => navigate('/add')}>
              Create post
            </GradientButton>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="flex-1 relative flex flex-col justify-center items-center overflow-hidden"
          >
            {activeReel && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0B0B12]">
                <img
                  src={activeReel.media_url}
                  alt={activeReel.caption || 'Reel media'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />

                {/* Gradient overlays */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/40 pointer-events-none" />

                {/* Bottom caption & creator info */}
                <div className="absolute bottom-20 left-4 right-20 z-20 space-y-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/profile/${activeReel.user_id}`)}
                    className="flex items-center gap-3 text-left cursor-pointer group"
                  >
                    <Avatar
                      src={activeReel.avatar_url}
                      name={activeReel.display_name || activeReel.username}
                      size="md"
                      ring
                    />
                    <div>
                      <p className="font-display text-sm font-bold text-white group-hover:underline">
                        {activeReel.display_name}
                      </p>
                      <p className="text-xs text-white/70">@{activeReel.username}</p>
                    </div>
                  </button>

                  {activeReel.caption && (
                    <p className="text-sm text-white/90 line-clamp-3 leading-relaxed">
                      {activeReel.caption}
                    </p>
                  )}

                  <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs backdrop-blur-md text-white/90">
                    <Music size={12} className="animate-pulse text-[#EC4899]" />
                    <span>Original Audio — Theophilux Connect</span>
                  </div>
                </div>

                {/* Right Action Bar */}
                <div className="absolute right-4 bottom-24 z-20 flex flex-col items-center gap-5">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(activeReel.id)}
                    aria-label="Like reel"
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition-transform active:scale-95 ${
                        activeReel.liked_by_me
                          ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30'
                          : 'bg-white/15 text-white'
                      }`}
                    >
                      <Heart
                        size={22}
                        className={activeReel.liked_by_me ? 'fill-current' : ''}
                      />
                    </div>
                    <span className="text-xs font-bold tabular-nums">
                      {activeReel.likes_count}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveCommentsPost(activeReel)}
                    aria-label="Open comments"
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 backdrop-blur-md text-white transition-transform active:scale-95">
                      <MessageCircle size={22} />
                    </div>
                    <span className="text-xs font-bold tabular-nums">
                      {activeReel.comments_count}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: 'Check out this Reel on Theophilux Connect!',
                          url: window.location.href,
                        }).catch(() => {});
                      } else {
                        navigator.clipboard.writeText(window.location.href);
                      }
                    }}
                    aria-label="Share reel"
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 backdrop-blur-md text-white transition-transform active:scale-95">
                      <Send size={20} />
                    </div>
                    <span className="text-xs font-bold">Share</span>
                  </button>
                </div>

                {/* Next / Prev navigation indicators */}
                <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-1.5 z-20">
                  {reels.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Go to reel ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === currentIndex ? 'w-6 bg-brand-primary' : 'w-1.5 bg-white/40'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <BottomNav />

      {activeCommentsPost && (
        <CommentsSheet
          post={activeCommentsPost}
          onClose={() => setActiveCommentsPost(null)}
          onCommentCountChange={(postId, delta) =>
            setReels((prev) =>
              prev.map((r) =>
                r.id === postId
                  ? { ...r, comments_count: Math.max(0, r.comments_count + delta) }
                  : r
              )
            )
          }
        />
      )}
    </MobileShell>
  );
}
