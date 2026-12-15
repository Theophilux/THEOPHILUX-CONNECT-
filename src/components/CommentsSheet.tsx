import { Loader2, Send, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { FeedPost, PostComment } from '../lib/types';
import { Avatar } from './Avatar';

interface CommentsSheetProps {
  post: FeedPost | null;
  onClose: () => void;
  onCommentCountChange?: (postId: string, delta: number) => void;
}

const MAX_COMMENT_LENGTH = 500;

export function CommentsSheet({ post, onClose, onCommentCountChange }: CommentsSheetProps) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const commentsRef = useRef<PostComment[]>(comments);
  commentsRef.current = comments;

  const onCommentCountChangeRef = useRef(onCommentCountChange);
  onCommentCountChangeRef.current = onCommentCountChange;

  const normalizeRow = (row: Record<string, unknown>): PostComment => {
    const rawProfiles = row.profiles as
      | { username?: string; avatar_url?: string | null }
      | Array<{ username?: string; avatar_url?: string | null }>
      | null
      | undefined;

    const prof = Array.isArray(rawProfiles) ? rawProfiles[0] : rawProfiles;
    return {
      id: String(row.id),
      post_id: String(row.post_id),
      user_id: String(row.user_id),
      body: String(row.body ?? ''),
      created_at: String(row.created_at),
      profiles: prof
        ? {
            username: String(prof.username ?? 'friend'),
            avatar_url: prof.avatar_url ? String(prof.avatar_url) : null,
          }
        : null,
    };
  };

  const postId = post?.id ?? null;

  const fetchComments = useCallback(async () => {
    if (!postId || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('comments')
        .select('id, post_id, user_id, body, created_at, profiles(username, avatar_url)')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });

      if (fetchErr) throw fetchErr;
      setComments((data ?? []).map((r) => normalizeRow(r as Record<string, unknown>)));
    } catch {
      setError('Could not load comments right now.');
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (!postId) return;
    fetchComments();

    if (!isSupabaseConfigured) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`comments-post-${postId}-${uniqueId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        async (payload) => {
          const inserted = payload.new as Record<string, unknown> | undefined;
          if (!inserted?.id) return;
          const insertedId = String(inserted.id);

          if (commentsRef.current.some((c) => c.id === insertedId)) return;

          // Fetch enriched row with profile info
          const { data } = await supabase
            .from('comments')
            .select('id, post_id, user_id, body, created_at, profiles(username, avatar_url)')
            .eq('id', insertedId)
            .maybeSingle();

          if (!data) return;
          const normalized = normalizeRow(data as Record<string, unknown>);
          if (commentsRef.current.some((c) => c.id === normalized.id)) return;

          setComments((prev) =>
            prev.some((c) => c.id === normalized.id) ? prev : [...prev, normalized]
          );
          onCommentCountChangeRef.current?.(postId, 1);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          const deletedId = payload.old?.id ? String(payload.old.id) : null;
          if (!deletedId) return;
          if (!commentsRef.current.some((c) => c.id === deletedId)) return;

          setComments((prev) => prev.filter((c) => c.id !== deletedId));
          onCommentCountChangeRef.current?.(postId, -1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchComments, postId]);

  if (!post) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || !user || !isSupabaseConfigured || sending) return;
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      showToast('Keep comments under 500 characters.', 'warning');
      return;
    }

    setSending(true);
    try {
      const { data, error: insertErr } = await supabase
        .from('comments')
        .insert({
          post_id: post.id,
          user_id: user.id,
          body: trimmed,
        })
        .select('id, post_id, user_id, body, created_at')
        .single();

      if (insertErr) throw insertErr;

      const newComment: PostComment = {
        id: String(data.id),
        post_id: String(data.post_id),
        user_id: String(data.user_id),
        body: String(data.body),
        created_at: String(data.created_at),
        profiles: {
          username: profile?.username || user.user_metadata?.username || 'you',
          avatar_url: profile?.avatar_url ?? null,
        },
      };

      if (!commentsRef.current.some((c) => c.id === newComment.id)) {
        setComments((prev) =>
          prev.some((c) => c.id === newComment.id) ? prev : [...prev, newComment]
        );
        onCommentCountChangeRef.current?.(post.id, 1);
      }
      setBody('');
    } catch {
      showToast('Could not post your comment right now.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const prev = comments;
    setComments((curr) => curr.filter((c) => c.id !== commentId));
    onCommentCountChange?.(post.id, -1);

    try {
      const { error: delErr } = await supabase
        .from('comments')
        .delete()
        .eq('id', commentId)
        .eq('user_id', user.id);
      if (delErr) throw delErr;
    } catch {
      setComments(prev);
      onCommentCountChange?.(post.id, 1);
      showToast('Could not delete comment right now.', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[78dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        {/* Drag handle & Header */}
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-3">
          <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between">
            <div className="w-10" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold">Comments</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111118] dark:hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 animate-pulse">
                  <div className="h-9 w-9 rounded-full bg-black/8 dark:bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-28 rounded bg-black/8 dark:bg-white/10" />
                    <div className="h-3 w-3/4 rounded bg-black/6 dark:bg-white/8" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-rose-500">{error}</p>
              <button
                type="button"
                onClick={fetchComments}
                className="text-xs font-semibold text-[#EC4899] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-sm font-semibold">No comments yet</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Start the conversation — drop the first vibe! 💬
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const isMine = user?.id === c.user_id;
              const uname = c.profiles?.username || 'friend';
              return (
                <div key={c.id} className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/profile/${c.user_id}`);
                    }}
                    className="shrink-0 cursor-pointer"
                  >
                    <Avatar src={c.profiles?.avatar_url} name={uname} size="sm" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/profile/${c.user_id}`);
                        }}
                        className="text-xs font-bold hover:underline cursor-pointer"
                      >
                        {uname}
                      </button>
                      <span className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                        {formatTimeAgo(c.created_at)}
                      </span>
                    </div>
                    <p className="text-sm leading-snug text-[#111118] dark:text-[#E8E8F2] break-words">
                      {c.body}
                    </p>
                  </div>

                  {isMine && (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(c.id)}
                      aria-label="Delete comment"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pinned Comment Input */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-4 py-3 pb-safe"
        >
          <div className="flex items-center gap-2.5">
            <Avatar
              src={profile?.avatar_url}
              name={profile?.display_name || user?.user_metadata?.display_name || 'You'}
              size="sm"
            />
            <div className="relative flex-1">
              <input
                type="text"
                maxLength={MAX_COMMENT_LENGTH}
                placeholder={`Comment as ${profile?.username || 'you'}...`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full min-h-[44px] rounded-full border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 pr-14 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
              />
              {body.length > 400 && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#76768C] tabular-nums">
                  {MAX_COMMENT_LENGTH - body.length}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={!body.trim() || sending}
              aria-label="Send comment"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-opacity disabled:opacity-40 cursor-pointer"
            >
              {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
