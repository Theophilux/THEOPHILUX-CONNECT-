import {
  Ban,
  Flag,
  Heart,
  ImageOff,
  MessageCircle,
  MoreHorizontal,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { FeedPost } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';

const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or bullying',
  'Inappropriate content',
  'Impersonation',
  'Something else',
] as const;

interface PostCardProps {
  post: FeedPost;
  onToggleLike: (postId: string) => void;
  onOpenComments: (post: FeedPost) => void;
  onDeletePost?: (postId: string) => void;
  onUserBlocked?: (blockedUserId: string) => void;
}

export function PostCard({
  post,
  onToggleLike,
  onOpenComments,
  onDeletePost,
  onUserBlocked,
}: PostCardProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [showBigHeart, setShowBigHeart] = useState(false);
  const [imgError, setImgError] = useState(false);

  const lastTapRef = useRef<number>(0);
  const heartTimerRef = useRef<number | null>(null);

  const isMine = user?.id === post.user_id;

  const triggerHeartOverlay = () => {
    setShowBigHeart(true);
    if (heartTimerRef.current) window.clearTimeout(heartTimerRef.current);
    heartTimerRef.current = window.setTimeout(() => {
      setShowBigHeart(false);
    }, 680);
  };

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      lastTapRef.current = 0;
      triggerHeartOverlay();
      if (!post.liked_by_me) {
        onToggleLike(post.id);
      }
    } else {
      lastTapRef.current = now;
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/profile/${post.user_id}?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Post link copied to clipboard! 🔗', 'success');
    } catch {
      showToast('Could not copy link on this browser.', 'error');
    }
  };

  const handleBlockUser = async () => {
    if (!user || !isSupabaseConfigured || isMine) return;
    setSubmittingAction(true);
    try {
      const { error } = await supabase.from('blocks').insert({
        blocker_id: user.id,
        blocked_id: post.user_id,
      });
      if (error && !String(error.message).toLowerCase().includes('duplicate')) {
        throw error;
      }
      setMenuOpen(false);
      onUserBlocked?.(post.user_id);
      showToast(`Blocked @${post.username}`, 'info');
    } catch {
      showToast('Could not block user right now.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user || !isSupabaseConfigured) return;
    setSubmittingAction(true);
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: post.user_id,
        target_post_id: post.id,
        reason: selectedReason,
      });
      if (error) throw error;
      setReportModalOpen(false);
      showToast('Thanks for the heads up. Report sent.', 'success');
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const openProfile = () => {
    navigate(`/profile/${post.user_id}`);
  };

  return (
    <article className="border-b border-black/6 dark:border-white/8 bg-white dark:bg-[#0B0B12]">
      {/* Post Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={openProfile}
          className="flex min-h-[44px] min-w-0 items-center gap-3 text-left cursor-pointer"
        >
          <Avatar
            src={post.avatar_url}
            name={post.display_name || post.username}
            size="sm"
            ring
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-[#111118] dark:text-[#F5F5FA]">
              {post.username}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0]">
              {post.county && <span className="truncate">{post.county}</span>}
              {post.county && <span aria-hidden="true">·</span>}
              <span className="tabular-nums">{formatTimeAgo(post.created_at)}</span>
            </div>
          </div>
        </button>

        {/* Three-dot menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Post options"
            aria-expanded={menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <MoreHorizontal size={20} />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                className="absolute right-0 top-11 z-30 w-44 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-xl py-1"
              >
                {isMine ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeletePost?.(post.id);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 size={16} />
                    <span>Delete</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setReportModalOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Flag size={16} className="text-amber-500" />
                      <span>Report</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={submittingAction}
                      onClick={handleBlockUser}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Ban size={16} />
                      <span>Block</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4:5 Post Media with Double-Tap to Like */}
      <div
        onClick={handleMediaTap}
        className="relative aspect-[4/5] w-full overflow-hidden bg-[#15151F] select-none cursor-pointer"
      >
        {!imgError ? (
          <img
            src={post.media_url}
            alt={post.caption || `Post by ${post.username}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#76768C]">
            <ImageOff size={28} />
            <span className="text-xs">Image unavailable</span>
          </div>
        )}

        <AnimatePresence>
          {showBigHeart && (
            <motion.div
              initial={{ opacity: 0, scale: 0.45 }}
              animate={{ opacity: 1, scale: 1.15 }}
              exit={{ opacity: 0, scale: 1.35 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <Heart
                size={88}
                className="fill-[#EC4899] text-[#EC4899] drop-shadow-[0_10px_24px_rgba(236,72,153,0.65)]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Actions Row */}
      <div className="px-4 pt-2 pb-4 space-y-1.5">
        <div className="flex items-center gap-1 -ml-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.84 }}
            onClick={() => onToggleLike(post.id)}
            aria-label={post.liked_by_me ? 'Unlike post' : 'Like post'}
            aria-pressed={post.liked_by_me}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
          >
            <Heart
              size={23}
              className={
                post.liked_by_me
                  ? 'fill-[#EC4899] text-[#EC4899] transition-colors'
                  : 'text-[#111118] dark:text-[#F5F5FA]'
              }
            />
          </motion.button>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            aria-label="Open comments"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
          >
            <MessageCircle size={22} />
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post link"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
          >
            <Send size={21} />
          </button>
        </div>

        {/* Likes count */}
        <p className="text-sm font-bold tabular-nums text-[#111118] dark:text-white">
          {post.likes_count} {post.likes_count === 1 ? 'like' : 'likes'}
        </p>

        {/* Caption */}
        {post.caption && (
          <p className="text-sm leading-snug text-[#111118] dark:text-[#E8E8F2] break-words">
            <button
              type="button"
              onClick={openProfile}
              className="mr-1.5 font-bold hover:underline cursor-pointer"
            >
              {post.username}
            </button>
            <span>{post.caption}</span>
          </p>
        )}

        {/* Comments link */}
        <button
          type="button"
          onClick={() => onOpenComments(post)}
          className="pt-0.5 text-xs font-medium text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
        >
          {post.comments_count > 0
            ? `View all ${post.comments_count} ${post.comments_count === 1 ? 'comment' : 'comments'}`
            : 'Add a comment...'}
        </button>
      </div>

      {/* Report Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report post"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report post</h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report dialog"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              Why are you reporting @{post.username}&apos;s post?
            </p>

            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(reason)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-2xl border px-4 text-sm font-medium transition-colors cursor-pointer ${
                    selectedReason === reason
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10 text-[#111118] dark:text-[#E8E8F2]'
                  }`}
                >
                  <span>{reason}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-2.5 pt-1">
              <GradientButton variant="secondary" onClick={() => setReportModalOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={submittingAction}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
