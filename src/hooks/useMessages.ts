import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChatMessage } from '../lib/types';
import { useAuth } from './useAuth';
import { notifyInboxRefresh } from './useConversations';
import { useToast } from './useToast';

const PAGE_SIZE = 30;

interface UseMessagesOptions {
  conversationId: string;
  onIncomingMessage?: () => void;
}

export function useMessages({ conversationId, onIncomingMessage }: UseMessagesOptions) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const onIncomingRef = useRef(onIncomingMessage);
  onIncomingRef.current = onIncomingMessage;

  const loadLatest = useCallback(async () => {
    if (!conversationId || !user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, body, media_url, created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (fetchErr) throw fetchErr;

      const rows = ((data ?? []) as ChatMessage[]).reverse();
      setMessages(rows);
      setHasMoreOlder((data ?? []).length === PAGE_SIZE);
    } catch {
      setError('Could not load messages right now.');
    } finally {
      setLoading(false);
    }
  }, [conversationId, user]);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  // Realtime subscription for messages in this conversation
  useEffect(() => {
    if (!conversationId || !user || !isSupabaseConfigured) return;

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(`chat-messages-${conversationId}-${uniqueId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as ChatMessage | undefined;
          if (!row?.id) return;

          if (messagesRef.current.some((m) => m.id === row.id)) return;

          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [...prev, row];
          });

          if (row.sender_id !== user.id) {
            onIncomingRef.current?.();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const deletedId = payload.old?.id ? String(payload.old.id) : null;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, user]);

  const loadOlder = useCallback(async (): Promise<boolean> => {
    if (!conversationId || !user || loadingOlder || !hasMoreOlder || !isSupabaseConfigured) {
      return false;
    }

    const oldest = messagesRef.current.find((m) => !m.id.startsWith('temp-'));
    if (!oldest) return false;

    setLoadingOlder(true);
    try {
      const { data, error: olderErr } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, body, media_url, created_at')
        .eq('conversation_id', conversationId)
        .lt('created_at', oldest.created_at)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (olderErr) throw olderErr;

      const olderRows = ((data ?? []) as ChatMessage[]).reverse();
      setHasMoreOlder((data ?? []).length === PAGE_SIZE);

      if (olderRows.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const uniqueOlder = olderRows.filter((m) => !seen.has(m.id));
          return [...uniqueOlder, ...prev];
        });
      }
      return olderRows.length > 0;
    } catch {
      showToast('Could not load older messages right now.', 'error');
      return false;
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, hasMoreOlder, loadingOlder, showToast, user]);

  const executeSend = useCallback(
    async (tempId: string, body: string | null, mediaBlob?: Blob) => {
      if (!user || !conversationId || !isSupabaseConfigured) return;

      try {
        let uploadedUrl: string | null = null;
        if (mediaBlob) {
          const path = `${user.id}/chat/${Date.now()}.jpg`;
          const { error: uploadErr } = await supabase.storage
            .from('posts')
            .upload(path, mediaBlob, { upsert: false, contentType: 'image/jpeg' });
          if (uploadErr) throw uploadErr;

          const { data: urlData } = supabase.storage.from('posts').getPublicUrl(path);
          uploadedUrl = urlData.publicUrl;
        }

        const { data: inserted, error: insertErr } = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: user.id,
            body: body?.trim() || null,
            media_url: uploadedUrl,
          })
          .select('id, conversation_id, sender_id, body, media_url, created_at')
          .single();

        if (insertErr) throw insertErr;

        const saved = inserted as ChatMessage;
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          if (withoutTemp.some((m) => m.id === saved.id)) {
            return withoutTemp;
          }
          return [...withoutTemp, saved];
        });
        notifyInboxRefresh();
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, clientStatus: 'failed' } : m))
        );
      }
    },
    [conversationId, user]
  );

  const sendMessage = useCallback(
    async (params: { body?: string; mediaBlob?: Blob; localPreviewUrl?: string }) => {
      if (!user || !conversationId || !isSupabaseConfigured) return;
      const trimmedBody = params.body?.trim() || null;
      if (!trimmedBody && !params.mediaBlob) return;

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticMsg: ChatMessage = {
        id: tempId,
        conversation_id: conversationId,
        sender_id: user.id,
        body: trimmedBody,
        media_url: null,
        localPreviewUrl: params.localPreviewUrl,
        pendingBlob: params.mediaBlob,
        created_at: new Date().toISOString(),
        clientStatus: 'sending',
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      await executeSend(tempId, trimmedBody, params.mediaBlob);
    },
    [conversationId, executeSend, user]
  );

  const retryMessage = useCallback(
    async (tempId: string) => {
      const target = messagesRef.current.find((m) => m.id === tempId);
      if (!target) return;

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, clientStatus: 'sending' } : m))
      );
      await executeSend(tempId, target.body, target.pendingBlob);
    },
    [executeSend]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!user || !isSupabaseConfigured) return;
      if (messageId.startsWith('temp-')) {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
        return;
      }

      const prevList = messagesRef.current;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));

      try {
        const { error: delErr } = await supabase
          .from('messages')
          .delete()
          .eq('id', messageId)
          .eq('sender_id', user.id);
        if (delErr) throw delErr;
        notifyInboxRefresh();
      } catch {
        setMessages(prevList);
        showToast('Could not delete that message right now.', 'error');
      }
    },
    [showToast, user]
  );

  return {
    messages,
    loading,
    loadingOlder,
    hasMoreOlder,
    error,
    reload: loadLatest,
    loadOlder,
    sendMessage,
    retryMessage,
    deleteMessage,
  };
}
