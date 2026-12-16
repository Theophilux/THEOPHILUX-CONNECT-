import {
  Bookmark,
  Heart,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Music,
  Pause,
  Pin,
  Play,
  Send,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useProfileStyle } from '../hooks/useProfileStyles';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { FeedPost, PostTagUser } from '../lib/types';
import { AvatarRing } from './AvatarRing';
import { MediaCarousel } from './MediaCarousel';
import { PostMenu } from './PostMenu';
import { RichText } from './RichText';
import { ShareSheet } from './ShareSheet';
import { VerifiedBadge } from './VerifiedBadge';

interface PostCardProps {
  post: FeedPost;
  onToggleLike: (postId: string) => void;
  onToggleSave?: (postId: string) => void;
  onOpenComments: (post: FeedPost) => void;
  onPostUpdated?: (postId: string, patch: Partial<FeedPost>) => void;
  onDeletePost?: (postId: string) => void;
  onUserBlocked?: (blockedUserId: string) => void;
  onNotInterested?: (postId: string) => void;
}

export function PostCard({
  post,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onPostUpdated,
  onDeletePost,
  onUserBlocked,
  onNotInterested,
}: PostCardProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const authorStyle = useProfileStyle(post.user_id);

  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [taggedUsers, setTaggedUsers] = useState<PostTagUser[]>([]);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);

  // Attached Audio/Song state for photo posts
  const audioMatch = post.caption?.match(/\[audio:(.*?)\|(.*?)\|(.*?)\]/);
  const attachedSongTitle = post.audio_title || (audioMatch ? audioMatch[1] : null);
  const attachedSongArtist = post.audio_artist || (audioMatch ? audioMatch[2] : null);
  const attachedSongUrl = post.audio_url || (audioMatch ? audioMatch[3] : null);
  const displayCaption = post.caption
    ? post.caption.replace(/\[audio:(.*?)\|(.*?)\|(.*?)\]/, '').trim()
    : null;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);

  const isMine = user?.id === post.user_id;

  // Fetch tagged users on this post if remote post
  useEffect(() => {
    if (!isSupabaseConfigured || post.id.startsWith('seed-') || post.id.startsWith('local-')) {
      return;
    }
    let cancelled = false;
    supabase
      .from('post_tags')
      .select('user_id, profiles:user_id(username, display_name, avatar_url, is_verified)')
      .eq('post_id', post.id)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const mapped: PostTagUser[] = [];
        for (const row of data as Array<Record<string, unknown>>) {
          const rawProf = row.profiles as
            | Record<string, unknown>
            | Array<Record<string, unknown>>
            | null
            | undefined;
          const prof = Array.isArray(rawProf) ? rawProf[0] : rawProf;
          if (!prof?.username) continue;
          mapped.push({
            user_id: String(row.user_id),
            username: String(prof.username),
            display_name: prof.display_name ? String(prof.display_name) : undefined,
            avatar_url: prof.avatar_url ? String(prof.avatar_url) : null,
            is_verified: Boolean(prof.is_verified),
          });
        }
        setTaggedUsers(mapped);
      });

    return () => {
      cancelled = true;
    };
  }, [post.id]);

  const toggleSongPlayback = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!audioRef.current || !attachedSongUrl) return;

    if (audioPlaying) {
      audioRef.current.pause();
      setAudioPlaying(false);
    } else {
      audioRef.current.volume = 1.0;
      audioRef.current
        .play()
        .then(() => setAudioPlaying(true))
        .catch(() => {});
    }
  };

  const openProfile = () => {
    navigate(`/profile/${post.user_id}`);
  };

  const shouldTruncate = Boolean(
    displayCaption &&
      !captionExpanded &&
      (displayCaption.length > 105 || displayCaption.split('\n').length > 2)
  );

  return (
    <article className="border-b border-black/6 dark:border-white/8 bg-white dark:bg-[#0B0B12]">
      {attachedSongUrl && (
        <audio
          ref={audioRef}
          src={attachedSongUrl}
          loop
          onEnded={() => setAudioPlaying(false)}
        />
      )}

      {/* Post Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={openProfile}
            className="flex min-h-[44px] min-w-0 items-center gap-3 text-left cursor-pointer"
          >
            <AvatarRing
              src={post.avatar_url}
              name={post.display_name || post.username}
              size="sm"
              ringStyle={authorStyle.ring_style}
              fallbackBrandRing
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1 flex-wrap">
                <p className="truncate text-sm font-bold leading-tight text-[#111118] dark:text-[#F5F5FA]">
                  {post.username}
                </p>
                {post.is_verified && <VerifiedBadge size={14} />}
                {post.pinned && (
                  <Pin size={12} className="ml-1 text-[#EC4899] shrink-0" aria-label="Pinned" />
                )}
                {post.is_boosted && (
                  <span className="ml-1 inline-flex shrink-0 items-center rounded-full bg-gradient-to-r from-[#7C3AED]/15 to-[#EC4899]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#EC4899]">
                    🚀 Boosted
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 text-xs text-[#76768C] dark:text-[#9898B0]">
                {post.location ? (
                  <span className="inline-flex items-center gap-0.5 truncate max-w-[175px] font-medium text-[#525266] dark:text-[#B4B4C7]">
                    <MapPin size={10} className="shrink-0 text-[#EC4899]" />
                    <span className="truncate">{post.location}</span>
                  </span>
                ) : post.county ? (
                  <span className="truncate">{post.county}</span>
                ) : null}
                {(post.location || post.county) && <span aria-hidden="true">·</span>}
                <span className="tabular-nums">{formatTimeAgo(post.created_at)}</span>
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Post options"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <MoreHorizontal size={20} />
        </button>
      </div>

      {/* Tagged people line */}
      {taggedUsers.length > 0 && (
        <div className="px-4 pb-2 -mt-1">
          <button
            type="button"
            onClick={() => setTagsModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
          >
            <Users size={12} className="text-[#EC4899]" />
            <span>
              with{' '}
              <span className="font-semibold text-[#111118] dark:text-[#E8E8F2]">
                @{taggedUsers[0].username}
                {taggedUsers.length > 1 ? `, @${taggedUsers[1].username}` : ''}
                {taggedUsers.length > 2 ? ` +${taggedUsers.length - 2} more` : ''}
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Instagram Music Badge for Photo Posts with Attached Song */}
      {attachedSongTitle && (
        <div className="px-4 pb-2">
          <button
            type="button"
            onClick={toggleSongPlayback}
            className="inline-flex items-center gap-2 rounded-full border border-black/8 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.06] px-3 py-1 text-xs font-semibold text-[#111118] dark:text-[#F5F5FA] hover:border-[#EC4899]/50 transition-colors cursor-pointer"
          >
            <Music
              size={13}
              className={audioPlaying ? 'text-[#EC4899] animate-pulse' : 'text-[#76768C]'}
            />
            <span className="truncate max-w-[210px]">
              {attachedSongArtist} · {attachedSongTitle}
            </span>

            {audioPlaying ? (
              <span className="flex gap-0.5 items-end h-3 ml-1">
                <span className="w-0.5 bg-[#EC4899] animate-pulse h-full" />
                <span className="w-0.5 bg-[#EC4899] animate-pulse h-2/3" />
                <span className="w-0.5 bg-[#EC4899] animate-pulse h-4/5" />
              </span>
            ) : (
              <span className="text-[10px] text-[#76768C] uppercase font-bold ml-1">
                Tap to Play
              </span>
            )}
          </button>
        </div>
      )}

      {/* Media Carousel (Single or Multi-Slide Image/Video) */}
      <MediaCarousel
        media={post.media}
        fallbackUrl={post.media_url}
        fallbackType={post.media_type}
        altText={displayCaption || `Post by ${post.username}`}
        onDoubleTapLike={() => {
          if (!post.liked_by_me) {
            onToggleLike(post.id);
          }
        }}
      />

      {/* Actions Row */}
      <div className="px-4 pt-2 pb-4 space-y-1.5">
        <div className="flex items-center justify-between -ml-2">
          <div className="flex items-center gap-1">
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
              onClick={() => setShareOpen(true)}
              aria-label="Share post"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
            >
              <Send size={21} />
            </button>
          </div>

          <div className="flex items-center gap-1 -mr-2">
            {attachedSongUrl && (
              <button
                type="button"
                onClick={toggleSongPlayback}
                aria-label="Toggle song"
                className="flex h-11 items-center gap-1 px-2 text-xs font-semibold text-[#EC4899] hover:opacity-80 cursor-pointer"
              >
                {audioPlaying ? <Pause size={15} /> : <Play size={15} />}
                <span>{audioPlaying ? 'Pause' : 'Music'}</span>
              </button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.85 }}
              onClick={() => onToggleSave?.(post.id)}
              aria-label={post.saved_by_me ? 'Unsave post' : 'Save post'}
              aria-pressed={Boolean(post.saved_by_me)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#111118] dark:text-[#F5F5FA] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
            >
              <Bookmark
                size={22}
                className={
                  post.saved_by_me
                    ? 'fill-[#111118] text-[#111118] dark:fill-white dark:text-white'
                    : ''
                }
              />
            </motion.button>
          </div>
        </div>

        {/* Likes count */}
        <p className="text-sm font-bold tabular-nums text-[#111118] dark:text-white">
          {post.hide_likes && !isMine
            ? 'Liked by others'
            : `${post.likes_count} ${post.likes_count === 1 ? 'like' : 'likes'}`}
        </p>

        {/* Caption with 2-line "more" truncation + tappable #hashtags & @mentions */}
        {displayCaption && (
          <div className="text-sm leading-snug text-[#111118] dark:text-[#E8E8F2] break-words">
            <p className={shouldTruncate ? 'line-clamp-2' : ''}>
              <button
                type="button"
                onClick={openProfile}
                className="mr-1.5 inline-flex items-center gap-1 font-bold hover:underline cursor-pointer align-baseline"
              >
                <span>{post.username}</span>
                {post.is_verified && <VerifiedBadge size={12} />}
              </button>
              <RichText text={displayCaption} />
            </p>
            {shouldTruncate && (
              <button
                type="button"
                onClick={() => setCaptionExpanded(true)}
                className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
              >
                more
              </button>
            )}
          </div>
        )}

        {/* Comments link */}
        {post.comments_off ? (
          <p className="pt-0.5 text-xs text-[#76768C] dark:text-[#9898B0]">
            Comments are turned off for this post
          </p>
        ) : (
          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="pt-0.5 text-xs font-medium text-[#76768C] dark:text-[#9898B0] hover:text-[#111118] dark:hover:text-white cursor-pointer"
          >
            {post.comments_count > 0
              ? `View all ${post.comments_count} ${post.comments_count === 1 ? 'comment' : 'comments'}`
              : 'Add a comment...'}
          </button>
        )}
      </div>

      {/* Tagged People Sheet */}
      {tagsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="In this post"
          onClick={() => setTagsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-3 shadow-2xl pb-safe"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">In this post</h3>
              <button
                type="button"
                onClick={() => setTagsModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {taggedUsers.map((person) => (
                <button
                  key={person.user_id}
                  type="button"
                  onClick={() => {
                    setTagsModalOpen(false);
                    navigate(`/profile/${person.user_id}`);
                  }}
                  className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <AvatarRing
                    src={person.avatar_url}
                    name={person.display_name || person.username}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-sm font-bold truncate">
                      <span className="truncate">@{person.username}</span>
                      {person.is_verified && <VerifiedBadge size={13} />}
                    </p>
                    {person.display_name && (
                      <p className="text-xs text-[#76768C] dark:text-[#9898B0] truncate">
                        {person.display_name}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Three-dot PostMenu */}
      {menuOpen && (
        <PostMenu
          post={post}
          onClose={() => setMenuOpen(false)}
          onToggleSave={onToggleSave}
          onPostUpdated={onPostUpdated}
          onDeletePost={onDeletePost}
          onUserBlocked={onUserBlocked}
          onNotInterested={onNotInterested}
        />
      )}

      {/* Share Sheet */}
      {shareOpen && <ShareSheet post={post} onClose={() => setShareOpen(false)} />}
    </article>
  );
}
