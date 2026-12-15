import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost } from '../lib/types';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

export type FeedTab = 'for_you' | 'following';

const PAGE_SIZE = 10;

export function useFeed(tab: FeedTab) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasNewPosts, setHasNewPosts] = useState(false);

  const pageRef = useRef(0);
  const postsRef = useRef<FeedPost[]>([]);
  postsRef.current = posts;

  const fetchPage = useCallback(
    async (pageIndex: number, mode: 'initial' | 'more' | 'refresh') => {
      if (!isSupabaseConfigured || !user) {
        setLoading(false);
        return;
      }

      if (mode === 'initial') setLoading(true);
      if (mode === 'more') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'more') setError(null);

      try {
        const [{ data: blockRows }, followingRes] = await Promise.all([
          supabase.from('blocks').select('blocked_id').eq('blocker_id', user.id),
          tab === 'following'
            ? supabase.from('follows').select('following_id').eq('follower_id', user.id)
            : Promise.resolve({ data: null, error: null }),
        ]);

        const blockedIds = new Set((blockRows ?? []).map((b) => String(b.blocked_id)));

        let query = supabase
          .from('feed_posts')
          .select(
            'id, user_id, class_id, media_url, caption, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me'
          )
          .order('created_at', { ascending: false });

        if (tab === 'following') {
          const followingIds = (followingRes.data ?? []).map((f) => String(f.following_id));
          const allowedIds = Array.from(new Set([user.id, ...followingIds])).filter(
            (id) => !blockedIds.has(id)
          );
          if (allowedIds.length === 0) {
            setPosts([]);
            setHasMore(false);
            return;
          }
          query = query.in('user_id', allowedIds);
        }

        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, error: fetchError } = await query.range(from, to);

        if (fetchError) {
          throw fetchError;
        }

        const rawRows = (data ?? []) as FeedPost[];
        const cleanRows = rawRows.filter((row) => !blockedIds.has(row.user_id));

        setHasMore(rawRows.length === PAGE_SIZE);
        pageRef.current = pageIndex;

        if (mode === 'more') {
          setPosts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const next = [...prev];
            for (const item of cleanRows) {
              if (!seen.has(item.id)) next.push(item);
            }
            return next;
          });
        } else {
          setPosts(cleanRows);
          setHasNewPosts(false);
        }
      } catch {
        if (mode === 'more') {
          showToast('Could not load more posts right now.', 'error');
        } else {
          setError('Could not load your feed right now. Pull down or tap retry.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [tab, user, showToast]
  );

  useEffect(() => {
    pageRef.current = 0;
    setHasMore(true);
    setHasNewPosts(false);
    fetchPage(0, 'initial');
  }, [fetchPage]);

  // Realtime listener for newly created posts
  useEffect(() => {
    if (!isSupabaseConfigured || !user) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`feed-posts-${tab}-${user.id}-${uniqueId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          const newId = payload.new?.id ? String(payload.new.id) : null;
          if (!newId) return;
          const alreadyExists = postsRef.current.some((p) => p.id === newId);
          if (!alreadyExists) {
            setHasNewPosts(true);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tab, user]);

  const refresh = useCallback(async () => {
    await fetchPage(0, 'refresh');
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || refreshing || !hasMore) return;
    await fetchPage(pageRef.current + 1, 'more');
  }, [fetchPage, hasMore, loading, loadingMore, refreshing]);

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!user || !isSupabaseConfigured) return;

      const target = postsRef.current.find((p) => p.id === postId);
      if (!target) return;

      const nextLiked = !target.liked_by_me;
      const delta = nextLiked ? 1 : -1;

      // Optimistic update
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                liked_by_me: nextLiked,
                likes_count: Math.max(0, (p.likes_count ?? 0) + delta),
              }
            : p
        )
      );

      try {
        if (nextLiked) {
          const { error: likeErr } = await supabase
            .from('post_likes')
            .insert({ post_id: postId, user_id: user.id });
          if (likeErr) throw likeErr;
        } else {
          const { error: unlikeErr } = await supabase
            .from('post_likes')
            .delete()
            .eq('post_id', postId)
            .eq('user_id', user.id);
          if (unlikeErr) throw unlikeErr;
        }
      } catch {
        // Revert optimistic update
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  liked_by_me: target.liked_by_me,
                  likes_count: target.likes_count,
                }
              : p
          )
        );
        showToast('Could not update like right now. Try again!', 'error');
      }
    },
    [user, showToast]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!user || !isSupabaseConfigured) return;

      const prevPosts = postsRef.current;
      setPosts((prev) => prev.filter((p) => p.id !== postId));

      try {
        const { error: delErr } = await supabase
          .from('posts')
          .delete()
          .eq('id', postId)
          .eq('user_id', user.id);
        if (delErr) throw delErr;
        showToast('Post deleted', 'info');
      } catch {
        setPosts(prevPosts);
        showToast('Could not delete that post right now.', 'error');
      }
    },
    [user, showToast]
  );

  const removePostsByUser = useCallback((blockedUserId: string) => {
    setPosts((prev) => prev.filter((p) => p.user_id !== blockedUserId));
  }, []);

  const incrementCommentCount = useCallback((postId: string, delta: number) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments_count: Math.max(0, (p.comments_count ?? 0) + delta) }
          : p
      )
    );
  }, []);

  return {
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
  };
}
