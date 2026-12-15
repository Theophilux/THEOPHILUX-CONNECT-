import { Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { supabase } from '../lib/supabase';
import { formatTimeAgo } from '../lib/timeUtils';
import type { StoryGroup } from '../lib/types';
import { Avatar } from './Avatar';
import { markStoryAsViewed } from './StoriesRow';

interface StoryViewerProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onStoryViewed?: (storyId: string) => void;
  onStoryDeleted?: () => void;
}

const STORY_DURATION_MS = 5000;

export function StoryViewer({
  groups,
  initialGroupIndex,
  onClose,
  onStoryViewed,
  onStoryDeleted,
}: StoryViewerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragY, setDragY] = useState(0);

  const elapsedRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const onStoryViewedRef = useRef(onStoryViewed);
  onStoryViewedRef.current = onStoryViewed;

  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];
  const currentStoryId = currentStory?.id ?? null;

  // Mark story viewed whenever it becomes active
  useEffect(() => {
    if (!currentStoryId) return;
    markStoryAsViewed(currentStoryId);
    onStoryViewedRef.current?.(currentStoryId);
  }, [currentStoryId]);

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      elapsedRef.current = 0;
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      elapsedRef.current = 0;
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentGroup, groupIdx, groups.length, onClose, storyIdx]);

  const goPrev = useCallback(() => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      elapsedRef.current = 0;
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      elapsedRef.current = 0;
      setProgress(0);
    } else {
      elapsedRef.current = 0;
      setProgress(0);
    }
  }, [groupIdx, groups, storyIdx]);

  // Auto-advance timer (5 seconds) with hold-to-pause support
  useEffect(() => {
    if (!currentStory || paused) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const delta = lastTickRef.current ? now - lastTickRef.current : 0;
      lastTickRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(100, (elapsedRef.current / STORY_DURATION_MS) * 100);
      setProgress(pct);

      if (elapsedRef.current >= STORY_DURATION_MS) {
        goNext();
      }
    }, 40);

    return () => window.clearInterval(interval);
  }, [currentStory, goNext, paused]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onClose]);

  if (!currentGroup || !currentStory) return null;

  const isMine = user?.id === currentGroup.user_id;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setPaused(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dy = e.clientY - pointerStartRef.current.y;
    if (dy > 0) {
      setDragY(Math.min(180, dy));
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setPaused(false);

    if (!start) {
      setDragY(0);
      return;
    }

    const dy = e.clientY - start.y;
    const dx = Math.abs(e.clientX - start.x);
    const duration = Date.now() - start.time;

    // Swipe down to close
    if (dy > 85 && dy > dx) {
      setDragY(0);
      onClose();
      return;
    }

    setDragY(0);

    // Quick tap left/right (only if user didn't hold for long pause)
    if (duration < 280 && Math.abs(dy) < 20 && dx < 20) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relativeX = (e.clientX - rect.left) / rect.width;
      if (relativeX < 0.35) {
        goPrev();
      } else {
        goNext();
      }
    }
  };

  const handleDeleteStory = async () => {
    if (!isMine || !user) return;
    setPaused(true);
    try {
      const { error } = await supabase
        .from('stories')
        .delete()
        .eq('id', currentStory.id)
        .eq('user_id', user.id);
      if (error) throw error;
      showToast('Story deleted', 'info');
      onStoryDeleted?.();
      onClose();
    } catch {
      showToast('Could not delete story right now.', 'error');
      setPaused(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${currentGroup.username}'s story`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none touch-none"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          setPaused(false);
          setDragY(0);
        }}
        style={{ transform: `translateY(${dragY}px)` }}
        className="relative flex h-full w-full max-w-[480px] flex-col justify-between overflow-hidden bg-[#0B0B12] transition-transform duration-150"
      >
        {/* Story Image */}
        <img
          src={currentStory.media_url}
          alt={currentStory.caption || `${currentGroup.username}'s story`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Top scrim & controls */}
        <div className="relative z-10 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-3 pt-3 pb-8">
          {/* Progress bars */}
          <div className="flex gap-1.5 pb-3">
            {currentGroup.stories.map((st, idx) => {
              const barPct = idx < storyIdx ? 100 : idx === storyIdx ? progress : 0;
              return (
                <div
                  key={st.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  <div
                    className="h-full rounded-full bg-white transition-none"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Author & actions */}
          <div
            className="flex items-center justify-between gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/profile/${currentGroup.user_id}`);
              }}
              className="flex min-h-[44px] items-center gap-2.5 text-left cursor-pointer"
            >
              <Avatar
                src={currentGroup.avatar_url}
                name={currentGroup.display_name || currentGroup.username}
                size="sm"
              />
              <div>
                <p className="text-sm font-bold text-white leading-tight">
                  {currentGroup.username}
                </p>
                <p className="text-xs text-white/75 tabular-nums">
                  {formatTimeAgo(currentStory.created_at)}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1">
              {isMine && (
                <button
                  type="button"
                  onClick={handleDeleteStory}
                  aria-label="Delete story"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-white/85 hover:bg-white/15 cursor-pointer"
                >
                  <Trash2 size={18} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white/90 hover:bg-white/15 cursor-pointer"
              >
                <X size={22} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom caption scrim */}
        <div className="relative z-10 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 pt-10 pb-8">
          {currentStory.caption && (
            <p className="text-center text-sm font-medium leading-relaxed text-white">
              {currentStory.caption}
            </p>
          )}
          <p className="mt-2 text-center text-[11px] text-white/55">
            {paused ? 'Paused' : 'Tap sides to skip · Hold to pause · Swipe down to close'}
          </p>
        </div>
      </div>
    </div>
  );
}
