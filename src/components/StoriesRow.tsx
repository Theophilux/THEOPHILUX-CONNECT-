import { Loader2, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { compressStoryImage } from '../lib/imageUtils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { StoryGroup, StoryItem } from '../lib/types';
import { Avatar } from './Avatar';
import { GradientButton } from './GradientButton';

const VIEWED_STORAGE_KEY = 'tc_viewed_stories';

export function getViewedStoryIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(VIEWED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markStoryAsViewed(storyId: string) {
  if (typeof window === 'undefined') return;
  const current = getViewedStoryIds();
  if (current.has(storyId)) return;
  current.add(storyId);
  const trimmed = Array.from(current).slice(-300);
  window.localStorage.setItem(VIEWED_STORAGE_KEY, JSON.stringify(trimmed));
}

interface StoriesRowProps {
  onOpenStories: (groups: StoryGroup[], startGroupIndex: number) => void;
  refreshTrigger?: number;
}

export function StoriesRow({ onOpenStories, refreshTrigger = 0 }: StoriesRowProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [myStories, setMyStories] = useState<StoryItem[]>([]);
  const [followingGroups, setFollowingGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewedIds, setViewedIds] = useState<Set<string>>(() => getViewedStoryIds());

  // Add story composer modal state
  const [draftPreview, setDraftPreview] = useState<string | null>(null);
  const [draftBlob, setDraftBlob] = useState<Blob | null>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadStories = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      const { data: followRows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id);

      const followingIds = (followRows ?? []).map((r) => String(r.following_id));
      const targetUserIds = Array.from(new Set([user.id, ...followingIds]));

      const nowIso = new Date().toISOString();
      const { data: storyRows, error: storiesError } = await supabase
        .from('stories')
        .select('id, user_id, media_url, caption, created_at, expires_at')
        .in('user_id', targetUserIds)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: true });

      if (storiesError) throw storiesError;

      const stories = (storyRows ?? []) as StoryItem[];
      const mine = stories.filter((s) => s.user_id === user.id);
      setMyStories(mine);

      const otherUserIds = Array.from(
        new Set(stories.filter((s) => s.user_id !== user.id).map((s) => s.user_id))
      );

      if (otherUserIds.length === 0) {
        setFollowingGroups([]);
        return;
      }

      const { data: profileRows } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', otherUserIds);

      const profileMap = new Map(
        (profileRows ?? []).map((p) => [
          String(p.id),
          {
            username: String(p.username),
            display_name: String(p.display_name),
            avatar_url: p.avatar_url ? String(p.avatar_url) : null,
          },
        ])
      );

      const viewed = getViewedStoryIds();
      setViewedIds(viewed);

      const grouped = otherUserIds
        .map((uid) => {
          const userStories = stories.filter((s) => s.user_id === uid);
          const prof = profileMap.get(uid);
          if (!prof || userStories.length === 0) return null;
          const hasUnviewed = userStories.some((s) => !viewed.has(s.id));
          return {
            user_id: uid,
            username: prof.username,
            display_name: prof.display_name,
            avatar_url: prof.avatar_url,
            stories: userStories,
            hasUnviewed,
          } satisfies StoryGroup;
        })
        .filter((g): g is StoryGroup => g !== null)
        .sort((a, b) => Number(b.hasUnviewed) - Number(a.hasUnviewed));

      setFollowingGroups(grouped);
    } catch {
      // Quietly handle so stories row never blocks feed
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadStories();
  }, [loadStories, refreshTrigger]);

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Pick a JPG, PNG, or WebP image for your story.', 'error');
      return;
    }

    setCompressing(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });

      const { blob, previewUrl } = await compressStoryImage(dataUrl);
      if (draftPreview) URL.revokeObjectURL(draftPreview);
      setDraftBlob(blob);
      setDraftPreview(previewUrl);
      setDraftCaption('');
    } catch {
      showToast('Could not prepare that image. Try another photo.', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const handleCloseDraft = () => {
    if (draftPreview) URL.revokeObjectURL(draftPreview);
    setDraftPreview(null);
    setDraftBlob(null);
    setDraftCaption('');
  };

  const handlePublishStory = async () => {
    if (!user || !draftBlob || !isSupabaseConfigured) return;

    setUploading(true);
    try {
      const path = `${user.id}/stories/${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('posts')
        .upload(path, draftBlob, { upsert: false, contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(path);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const { error: insertError } = await supabase.from('stories').insert({
        user_id: user.id,
        media_url: urlData.publicUrl,
        caption: draftCaption.trim() || null,
        expires_at: expiresAt,
      });

      if (insertError) throw insertError;

      showToast('Story posted! 🔥', 'success');
      handleCloseDraft();
      await loadStories();
    } catch {
      showToast('Could not post your story right now. Try again!', 'error');
    } finally {
      setUploading(false);
    }
  };

  const openViewerForGroup = (clickedIndex: number) => {
    const myGroup: StoryGroup | null =
      myStories.length > 0 && user
        ? {
            user_id: user.id,
            username: profile?.username || 'you',
            display_name: profile?.display_name || 'Your story',
            avatar_url: profile?.avatar_url ?? null,
            stories: myStories,
            hasUnviewed: myStories.some((s) => !viewedIds.has(s.id)),
          }
        : null;

    const allGroups = myGroup ? [myGroup, ...followingGroups] : [...followingGroups];
    onOpenStories(allGroups, clickedIndex);
  };

  const myName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const myHasUnviewed = myStories.some((s) => !viewedIds.has(s.id));

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFilePick}
        className="hidden"
      />

      <section
        aria-label="Stories"
        className="border-b border-black/6 dark:border-white/8 py-3 px-4 overflow-x-auto no-scrollbar"
      >
        <div className="flex items-start gap-3.5">
          {/* Your story bubble */}
          <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (myStories.length > 0) {
                    openViewerForGroup(0);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex h-16 w-16 items-center justify-center rounded-full p-[2.5px] transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] ${
                  myStories.length > 0
                    ? myHasUnviewed
                      ? 'bg-brand-gradient shadow-brand-glow'
                      : 'bg-black/20 dark:bg-white/20'
                    : 'bg-black/10 dark:bg-white/12'
                }`}
                aria-label={myStories.length > 0 ? 'View your story' : 'Add to your story'}
              >
                <div className="h-full w-full overflow-hidden rounded-full ring-2 ring-[#F6F6FA] dark:ring-[#0B0B12]">
                  <Avatar
                    src={profile?.avatar_url}
                    name={myName}
                    size="md"
                    className="!h-full !w-full"
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Add a new story"
                className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#F6F6FA] dark:border-[#0B0B12] bg-brand-gradient text-white shadow-sm cursor-pointer active:scale-90"
              >
                {compressing ? <Loader2 size={12} className="animate-spin" /> : <Plus size={13} strokeWidth={3} />}
              </button>
            </div>

            <span className="w-full truncate text-center text-[11px] font-medium text-[#525266] dark:text-[#B4B4C7]">
              Your story
            </span>
          </div>

          {/* Skeleton placeholders while loading */}
          {loading &&
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                <div className="h-16 w-16 animate-pulse rounded-full bg-black/8 dark:bg-white/8" />
                <div className="h-2.5 w-12 animate-pulse rounded bg-black/8 dark:bg-white/8" />
              </div>
            ))}

          {/* Following users' stories */}
          {!loading &&
            followingGroups.map((group, idx) => {
              const hasUnviewed = group.stories.some((s) => !viewedIds.has(s.id));
              const groupIndex = myStories.length > 0 ? idx + 1 : idx;

              return (
                <button
                  key={group.user_id}
                  type="button"
                  onClick={() => openViewerForGroup(groupIndex)}
                  className="flex w-16 shrink-0 flex-col items-center gap-1.5 cursor-pointer group focus-visible:outline-none"
                >
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full p-[2.5px] transition-transform group-active:scale-95 ${
                      hasUnviewed
                        ? 'bg-brand-gradient shadow-brand-glow'
                        : 'bg-black/15 dark:bg-white/20'
                    }`}
                  >
                    <div className="h-full w-full overflow-hidden rounded-full ring-2 ring-[#F6F6FA] dark:ring-[#0B0B12]">
                      <Avatar
                        src={group.avatar_url}
                        name={group.display_name || group.username}
                        size="md"
                        className="!h-full !w-full"
                      />
                    </div>
                  </div>

                  <span className="w-full truncate text-center text-[11px] font-medium text-[#111118] dark:text-[#E8E8F2]">
                    {group.username}
                  </span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Add Story Modal */}
      {draftPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview your story"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="relative flex w-full max-w-[420px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#15151F] text-white shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <h2 className="font-display text-sm font-bold">Share to your story</h2>
              <button
                type="button"
                onClick={handleCloseDraft}
                aria-label="Close story preview"
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative aspect-[9/14] max-h-[58dvh] w-full bg-black overflow-hidden">
              <img
                src={draftPreview}
                alt="Story preview"
                className="h-full w-full object-contain"
              />
            </div>

            <div className="p-4 space-y-3">
              <input
                type="text"
                maxLength={150}
                placeholder="Add a caption (optional)..."
                value={draftCaption}
                onChange={(e) => setDraftCaption(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-white/12 bg-[#0B0B12] px-4 text-sm text-white placeholder:text-white/45 focus:border-[#EC4899] focus:outline-none"
              />
              <GradientButton onClick={handlePublishStory} loading={uploading}>
                Share story 🔥
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
