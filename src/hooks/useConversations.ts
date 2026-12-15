import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ConversationInboxItem } from '../lib/types';
import { useAuth } from './useAuth';

export function notifyInboxRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tc:inbox-refresh'));
  }
}

export function useConversations() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchConversations = useCallback(
    async (isRefresh = false) => {
      if (!user || !isSupabaseConfigured) {
        setConversations([]);
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      }
      setError(null);

      try {
        const { data, error: rpcErr } = await supabase.rpc('my_conversations');
        if (rpcErr) throw rpcErr;

        const rows = ((data ?? []) as ConversationInboxItem[]).sort((a, b) => {
          const ta = a.last_at ? new Date(a.last_at).getTime() : 0;
          const tb = b.last_at ? new Date(b.last_at).getTime() : 0;
          return tb - ta;
        });

        setConversations(rows);
      } catch {
        setError('Could not load your chats right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    setLoading(true);
    fetchConversations(false);
  }, [fetchConversations]);

  // Realtime refresh when any message arrives or local read/send occurs
  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;

    const handleLocalRefresh = () => {
      fetchConversations(false);
    };
    window.addEventListener('tc:inbox-refresh', handleLocalRefresh);

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`inbox-messages-${user.id}-${uniqueId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('tc:inbox-refresh', handleLocalRefresh);
      supabase.removeChannel(channel);
    };
  }, [fetchConversations, user]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + Math.max(0, Number(c.unread_count ?? 0)), 0),
    [conversations]
  );

  const refresh = useCallback(async () => {
    await fetchConversations(true);
  }, [fetchConversations]);

  return {
    conversations,
    totalUnread,
    loading,
    refreshing,
    error,
    refresh,
  };
}
