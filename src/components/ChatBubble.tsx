import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useRef, type PointerEvent } from 'react';
import { formatMessageTime } from '../lib/timeUtils';
import type { ChatMemberProfile, ChatMessage } from '../lib/types';
import { Avatar } from './Avatar';

interface ChatBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  isGroup: boolean;
  showSenderHeader: boolean;
  showTime: boolean;
  sender?: ChatMemberProfile;
  onImageClick: (url: string) => void;
  onRetry: (tempId: string) => void;
  onRequestDelete: (message: ChatMessage) => void;
}

export function ChatBubble({
  message,
  isMine,
  isGroup,
  showSenderHeader,
  showTime,
  sender,
  onImageClick,
  onRetry,
  onRequestDelete,
}: ChatBubbleProps) {
  const pressTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  const imageUrl = message.media_url || message.localPreviewUrl;
  const senderName = sender?.display_name || sender?.username || 'Friend';

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    startPosRef.current = null;
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isMine || message.clientStatus === 'sending') return;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      onRequestDelete(message);
    }, 480);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!startPosRef.current || pressTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 12 || dy > 12) {
      clearPressTimer();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`flex w-full ${isMine ? 'justify-end' : 'justify-start'}`}
    >
      <div
        className={`flex max-w-[80%] items-end gap-2 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {/* Sender avatar in group chats */}
        {isGroup && !isMine && (
          <div className="w-8 shrink-0">
            {showSenderHeader ? (
              <Avatar src={sender?.avatar_url} name={senderName} size="sm" className="!h-8 !w-8" />
            ) : null}
          </div>
        )}

        <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
          {isGroup && !isMine && showSenderHeader && (
            <span className="mb-1 px-1 text-[11px] font-semibold text-[#76768C] dark:text-[#9898B0]">
              {senderName}
            </span>
          )}

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={clearPressTimer}
            onPointerCancel={clearPressTimer}
            onPointerLeave={clearPressTimer}
            onContextMenu={(e) => {
              if (!isMine || message.clientStatus === 'sending') return;
              e.preventDefault();
              onRequestDelete(message);
            }}
            className={`relative overflow-hidden select-text ${
              isMine
                ? 'rounded-2xl rounded-br-sm bg-brand-gradient text-white shadow-sm'
                : 'rounded-2xl rounded-bl-sm border border-black/6 dark:border-white/8 bg-white dark:bg-[#1B1B27] text-[#111118] dark:text-[#F5F5FA]'
            } ${imageUrl && !message.body ? 'p-1' : 'px-3.5 py-2.5'}`}
          >
            {imageUrl && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onImageClick(imageUrl);
                }}
                className={`block overflow-hidden rounded-xl cursor-pointer ${
                  message.body ? 'mb-2' : ''
                }`}
              >
                <img
                  src={imageUrl}
                  alt="Shared in chat"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-full max-w-[240px] object-cover"
                />
              </button>
            )}

            {message.body && (
              <p className="whitespace-pre-wrap break-words text-[14.5px] leading-snug">
                {message.body}
              </p>
            )}
          </div>

          {/* Status / Timestamp row */}
          {(showTime || message.clientStatus) && (
            <div className="mt-1 flex items-center gap-2 px-1 text-[10.5px] text-[#76768C] dark:text-[#9898B0]">
              {message.clientStatus === 'sending' ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 size={10} className="animate-spin" />
                  <span>Sending...</span>
                </span>
              ) : message.clientStatus === 'failed' ? (
                <button
                  type="button"
                  onClick={() => onRetry(message.id)}
                  className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  <AlertCircle size={11} />
                  <span>Failed</span>
                  <RotateCcw size={10} />
                  <span>Retry</span>
                </button>
              ) : showTime ? (
                <span className="tabular-nums">{formatMessageTime(message.created_at)}</span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
