import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Film,
  GripVertical,
  ImagePlus,
  Loader2,
  MapPin,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Tag,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { captureVideoThumbnail, cropAndCompressPostImage } from '../lib/imageUtils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { BottomNav } from './BottomNav';
import { GradientButton } from './GradientButton';
import { MentionInput } from './MentionInput';
import { MobileShell } from './MobileShell';
import { SongPickerModal } from './SongPickerModal';
import { VerifiedBadge } from './VerifiedBadge';

const MAX_CAPTION = 300;
const MAX_CAROUSEL_ITEMS = 10;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_VIDEO_SECONDS = 60;

interface DraftMediaItem {
  id: string;
  kind: 'image' | 'video';
  file?: File;
  uploadBlob: Blob;
  previewUrl: string;
  thumbnailBlob?: Blob;
  thumbnailPreviewUrl?: string;
  sizeLabel: string;
}

export function CreatePost() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const initialMode = searchParams.get('type') === 'reel' ? 'reel' : 'post';
  const [postMode, setPostMode] = useState<'post' | 'reel'>(initialMode);

  // Inputs
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const reelInputRef = useRef<HTMLInputElement>(null);
  const reelRecordInputRef = useRef<HTMLInputElement>(null);

  // Carousel media items (up to 10 photos/videos)
  const [mediaItems, setMediaItems] = useState<DraftMediaItem[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Reel single video
  const [reelItem, setReelItem] = useState<DraftMediaItem | null>(null);
  const [audioTitle, setAudioTitle] = useState('Original Audio · Kenya Vibes');

  // Attached Song for Photo/Carousel Posts
  const [attachedSong, setAttachedSong] = useState<{
    title: string;
    artist: string;
    audioUrl: string;
    coverUrl?: string;
  } | null>(null);
  const [showSongPicker, setShowSongPicker] = useState(false);
  const songAudioRef = useRef<HTMLAudioElement | null>(null);
  const [songAudioPlaying, setSongAudioPlaying] = useState(false);

  // Extra IG fields
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [taggedPeople, setTaggedPeople] = useState<PersonSummary[]>([]);
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState('');
  const [tagResults, setTagResults] = useState<PersonSummary[]>([]);
  const [searchingTags, setSearchingTags] = useState(false);

  const [commentsOff, setCommentsOff] = useState(false);
  const [hideLikes, setHideLikes] = useState(false);

  const [joinedClasses, setJoinedClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => searchParams.get('classId') ?? ''
  );

  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    let active = true;

    supabase
      .from('class_members')
      .select('class_id, classes(id, name)')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (!active || !data) return;
        const mapped: Array<{ id: string; name: string }> = [];
        for (const row of data as Array<Record<string, unknown>>) {
          const rawCls = row.classes as
            | { id?: string; name?: string }
            | Array<{ id?: string; name?: string }>
            | null
            | undefined;
          const cls = Array.isArray(rawCls) ? rawCls[0] : rawCls;
          const id = cls?.id ? String(cls.id) : row.class_id ? String(row.class_id) : '';
          const name = cls?.name ? String(cls.name) : '';
          if (id && name) mapped.push({ id, name });
        }
        mapped.sort((a, b) => a.name.localeCompare(b.name));
        setJoinedClasses(mapped);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // Search profiles for tagging
  useEffect(() => {
    if (!tagModalOpen || !isSupabaseConfigured) return;
    let cancelled = false;
    setSearchingTags(true);

    const timer = window.setTimeout(async () => {
      try {
        let query = supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, is_verified')
          .limit(20);

        const q = tagQuery.trim().replace(/[%_]/g, '');
        if (q) {
          query = query.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
        }

        const { data } = await query;
        if (cancelled) return;
        const list = ((data ?? []) as PersonSummary[]).filter((p) => p.id !== user?.id);
        list.sort((a, b) => Number(Boolean(b.is_verified)) - Number(Boolean(a.is_verified)));
        setTagResults(list);
      } catch {
        if (!cancelled) setTagResults([]);
      } finally {
        if (!cancelled) setSearchingTags(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tagModalOpen, tagQuery, user?.id]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });

  const processSingleImageFile = async (file: File): Promise<DraftMediaItem> => {
    const dataUrl = await readFileAsDataUrl(file);
    const { blob, previewUrl } = await cropAndCompressPostImage(dataUrl);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'image',
      file,
      uploadBlob: blob,
      previewUrl,
      sizeLabel: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
    };
  };

  const processSingleVideoFile = async (file: File): Promise<DraftMediaItem> => {
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error(
        `"${file.name}" is larger than 50 MB. Please trim or pick a smaller video.`
      );
    }

    const { blob: thumbBlob, previewUrl: thumbPreview, duration } =
      await captureVideoThumbnail(file);

    if (duration > MAX_VIDEO_SECONDS + 0.5) {
      URL.revokeObjectURL(thumbPreview);
      throw new Error(
        `"${file.name}" is ${Math.round(duration)}s long. Videos can be up to 60 seconds.`
      );
    }

    const videoUrl = URL.createObjectURL(file);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'video',
      file,
      uploadBlob: file,
      previewUrl: videoUrl,
      thumbnailBlob: thumbBlob,
      thumbnailPreviewUrl: thumbPreview,
      sizeLabel: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
    };
  };

  const handleCarouselFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_CAROUSEL_ITEMS - mediaItems.length;
    if (remainingSlots <= 0) {
      setError('You can select up to 10 photos or videos per post.');
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast(`Only the first ${remainingSlots} item(s) were added (max 10).`, 'warning');
    }

    setProcessing(true);
    setError(null);
    try {
      const processed: DraftMediaItem[] = [];
      for (const file of toProcess) {
        if (file.type.startsWith('image/')) {
          processed.push(await processSingleImageFile(file));
        } else if (file.type.startsWith('video/')) {
          processed.push(await processSingleVideoFile(file));
        } else {
          showToast(`Skipped unsupported file "${file.name}".`, 'warning');
        }
      }

      if (processed.length > 0) {
        setMediaItems((prev) => [...prev, ...processed]);
        setStep('details');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare one of your files.');
    } finally {
      setProcessing(false);
    }
  };

  const handleReelFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      setError('Please pick a valid MP4, WebM, or MOV video for your Reel.');
      return;
    }

    setProcessing(true);
    setError(null);
    try {
      const item = await processSingleVideoFile(file);
      if (reelItem) {
        URL.revokeObjectURL(reelItem.previewUrl);
        if (reelItem.thumbnailPreviewUrl) URL.revokeObjectURL(reelItem.thumbnailPreviewUrl);
      }
      setReelItem(item);
      setStep('details');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load that video.');
    } finally {
      setProcessing(false);
    }
  };

  const removeMediaAt = (idx: number) => {
    setMediaItems((prev) => {
      const target = prev[idx];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        if (target.thumbnailPreviewUrl) URL.revokeObjectURL(target.thumbnailPreviewUrl);
      }
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) setStep('pick');
      else if (activePreviewIdx >= next.length) setActivePreviewIdx(next.length - 1);
      return next;
    });
  };

  const moveMediaItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= mediaItems.length || fromIdx === toIdx) return;
    setMediaItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setActivePreviewIdx(toIdx);
  };

  const toggleTaggedPerson = (person: PersonSummary) => {
    setTaggedPeople((prev) => {
      const exists = prev.some((p) => p.id === person.id);
      if (exists) return prev.filter((p) => p.id !== person.id);
      if (prev.length >= 10) {
        showToast('You can tag up to 10 people per post.', 'warning');
        return prev;
      }
      return [...prev, person];
    });
  };

  const handlePublish = async () => {
    if (!user || uploading) return;

    if (postMode === 'reel' && !reelItem) {
      setError('Please select a video for your Reel.');
      return;
    }
    if (postMode === 'post' && mediaItems.length === 0) {
      setError('Please select at least 1 photo or video.');
      return;
    }

    setUploading(true);
    setUploadProgress(10);
    setError(null);

    try {
      const stamp = Date.now();

      if (postMode === 'reel' && reelItem) {
        const ext = reelItem.file?.name.split('.').pop()?.toLowerCase() || 'mp4';
        const videoPath = `${user.id}/${stamp}-0.${ext}`;
        const thumbPath = `${user.id}/${stamp}-thumb.jpg`;

        let finalVideoUrl = reelItem.previewUrl;
        let finalThumbUrl = reelItem.thumbnailPreviewUrl || reelItem.previewUrl;

        if (isSupabaseConfigured) {
          setUploadProgress(30);
          const { error: vidErr } = await supabase.storage
            .from('posts')
            .upload(videoPath, reelItem.uploadBlob, {
              upsert: false,
              contentType: reelItem.file?.type || 'video/mp4',
            });
          if (vidErr) throw vidErr;
          finalVideoUrl = supabase.storage.from('posts').getPublicUrl(videoPath).data.publicUrl;

          setUploadProgress(55);
          if (reelItem.thumbnailBlob) {
            const { error: thumbErr } = await supabase.storage
              .from('posts')
              .upload(thumbPath, reelItem.thumbnailBlob, {
                upsert: false,
                contentType: 'image/jpeg',
              });
            if (!thumbErr) {
              finalThumbUrl = supabase.storage.from('posts').getPublicUrl(thumbPath).data.publicUrl;
            }
          }

          setUploadProgress(80);
          const { data: insertedPost, error: postErr } = await supabase
            .from('posts')
            .insert({
              user_id: user.id,
              media_url: finalThumbUrl,
              caption: caption.trim() || null,
              location: location.trim().slice(0, 60) || null,
              is_reel: true,
              comments_off: commentsOff,
              hide_likes: hideLikes,
              class_id: selectedClassId || null,
            })
            .select('id')
            .single();

          if (postErr) throw postErr;

          await supabase.from('post_media').insert({
            post_id: insertedPost.id,
            url: finalVideoUrl,
            kind: 'video',
            position: 0,
          });

          if (taggedPeople.length > 0) {
            await supabase.from('post_tags').insert(
              taggedPeople.map((p) => ({
                post_id: insertedPost.id,
                user_id: p.id,
              }))
            );
          }
        }

        // Local cache for immediate Reels playback when demoing offline
        try {
          const localReel = {
            id: `user-reel-${stamp}`,
            userId: user.id,
            username: profile?.username || user.email?.split('@')[0] || 'you',
            displayName: profile?.display_name || 'You',
            avatarUrl: profile?.avatar_url || null,
            videoUrl: finalVideoUrl,
            caption: caption.trim() || 'My new reel on Theophilux Connect 🔥',
            audioTitle: audioTitle.trim() || 'Original Audio',
            audioArtist: profile?.display_name || 'You',
            audioCoverUrl: profile?.avatar_url || undefined,
            likesCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            likedByMe: false,
            savedByMe: false,
            isFollowing: false,
            county: profile?.county || 'Nairobi',
          };
          const rawExisting = localStorage.getItem('theophilux_user_reels');
          const existing = rawExisting ? JSON.parse(rawExisting) : [];
          localStorage.setItem('theophilux_user_reels', JSON.stringify([localReel, ...existing]));
        } catch {}

        setUploadProgress(100);
        showToast('Reel published! 🎬🔥', 'success');
        navigate('/reels', { replace: true });
        return;
      }

      // Carousel Post upload
      const uploadedMedia: Array<{ url: string; kind: 'image' | 'video'; position: number }> = [];
      let coverMediaUrl = '';

      if (isSupabaseConfigured) {
        const total = mediaItems.length;
        for (let i = 0; i < total; i++) {
          const item = mediaItems[i];
          const ext =
            item.kind === 'video'
              ? item.file?.name.split('.').pop()?.toLowerCase() || 'mp4'
              : 'jpg';
          const path = `${user.id}/${stamp}-${i}.${ext}`;

          const { error: upErr } = await supabase.storage.from('posts').upload(path, item.uploadBlob, {
            upsert: false,
            contentType:
              item.kind === 'video' ? item.file?.type || 'video/mp4' : 'image/jpeg',
          });
          if (upErr) throw upErr;

          const publicUrl = supabase.storage.from('posts').getPublicUrl(path).data.publicUrl;
          uploadedMedia.push({ url: publicUrl, kind: item.kind, position: i });

          // First item sets post.media_url (capture thumbnail if video)
          if (i === 0) {
            if (item.kind === 'image') {
              coverMediaUrl = publicUrl;
            } else if (item.thumbnailBlob) {
              const thumbPath = `${user.id}/${stamp}-thumb.jpg`;
              const { error: thumbErr } = await supabase.storage
                .from('posts')
                .upload(thumbPath, item.thumbnailBlob, {
                  upsert: false,
                  contentType: 'image/jpeg',
                });
              coverMediaUrl = thumbErr
                ? publicUrl
                : supabase.storage.from('posts').getPublicUrl(thumbPath).data.publicUrl;
            } else {
              coverMediaUrl = publicUrl;
            }
          }

          setUploadProgress(Math.round(15 + ((i + 1) / total) * 60));
        }

        let finalCaption = caption.trim();
        if (attachedSong) {
          finalCaption = `${finalCaption} [audio:${attachedSong.title}|${attachedSong.artist}|${attachedSong.audioUrl}]`.trim();
        }

        const { data: insertedPost, error: postErr } = await supabase
          .from('posts')
          .insert({
            user_id: user.id,
            media_url: coverMediaUrl,
            caption: finalCaption || null,
            location: location.trim().slice(0, 60) || null,
            is_reel: false,
            comments_off: commentsOff,
            hide_likes: hideLikes,
            class_id: selectedClassId || null,
          })
          .select('id')
          .single();

        if (postErr) throw postErr;

        setUploadProgress(88);
        if (uploadedMedia.length > 0) {
          const { error: mediaErr } = await supabase.from('post_media').insert(
            uploadedMedia.map((m) => ({
              post_id: insertedPost.id,
              url: m.url,
              kind: m.kind,
              position: m.position,
            }))
          );
          if (mediaErr) throw mediaErr;
        }

        if (taggedPeople.length > 0) {
          await supabase.from('post_tags').insert(
            taggedPeople.map((p) => ({
              post_id: insertedPost.id,
              user_id: p.id,
            }))
          );
        }
      } else {
        // Offline / preview local save
        let finalCaption = caption.trim();
        if (attachedSong) {
          finalCaption = `${finalCaption} [audio:${attachedSong.title}|${attachedSong.artist}|${attachedSong.audioUrl}]`.trim();
        }
        const localPost = {
          id: `local-post-${stamp}`,
          user_id: user.id,
          username: profile?.username || 'you',
          display_name: profile?.display_name || 'You',
          avatar_url: profile?.avatar_url || null,
          county: profile?.county || 'Nairobi',
          location: location.trim() || null,
          media_url: mediaItems[0].thumbnailPreviewUrl || mediaItems[0].previewUrl,
          media: mediaItems.map((m, idx) => ({
            url: m.previewUrl,
            kind: m.kind,
            position: idx,
          })),
          caption: finalCaption || null,
          comments_off: commentsOff,
          hide_likes: hideLikes,
          created_at: new Date().toISOString(),
          likes_count: 0,
          comments_count: 0,
          liked_by_me: false,
          saved_by_me: false,
        };
        const raw = localStorage.getItem('theophilux_user_posts');
        const existing = raw ? JSON.parse(raw) : [];
        localStorage.setItem('theophilux_user_posts', JSON.stringify([localPost, ...existing]));
      }

      setUploadProgress(100);
      showToast(
        mediaItems.length > 1
          ? `Carousel (${mediaItems.length} slides) shared! 🔥`
          : 'Post shared with the squad! 🔥',
        'success'
      );
      navigate(selectedClassId ? `/classes/${selectedClassId}` : '/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload your media right now. Check your connection and try again.'
      );
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const username = profile?.username || user?.user_metadata?.username || 'member';
  const currentCarouselItem = mediaItems[activePreviewIdx] ?? mediaItems[0];

  return (
    <MobileShell withBottomNavPadding>
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCarouselFilesChange}
        className="hidden"
      />
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
        multiple
        onChange={handleCarouselFilesChange}
        className="hidden"
      />
      <input
        ref={reelInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={handleReelFileChange}
        className="hidden"
      />
      <input
        ref={reelRecordInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleReelFileChange}
        className="hidden"
      />

      <div className="flex flex-1 flex-col px-5 pt-5 pb-6">
        <header className="flex items-center justify-between pb-3 border-b border-black/6 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              if (step === 'details') setStep('pick');
              else navigate('/home');
            }}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">
            {postMode === 'reel' ? 'Create Reel 🎬' : 'New Post 📸'}
          </h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        {/* Mode Toggle: Post (Carousel) vs Reel */}
        {step === 'pick' && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/6 dark:bg-[#15151F] p-1 border border-black/5 dark:border-white/8">
            <button
              type="button"
              onClick={() => {
                setPostMode('post');
                setError(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                postMode === 'post'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              <ImagePlus size={15} />
              <span>Post / Carousel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPostMode('reel');
                setError(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                postMode === 'reel'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              <Film size={15} />
              <span>Reel</span>
            </button>
          </div>
        )}

        <main className="mt-4 flex flex-1 flex-col space-y-5">
          {step === 'pick' && (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6 text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                {processing ? (
                  <Loader2 size={28} className="animate-spin" />
                ) : postMode === 'reel' ? (
                  <Film size={28} />
                ) : (
                  <Sparkles size={28} />
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold">
                  {postMode === 'reel' ? 'Share a Video Reel 🎬' : 'Create a Post or Carousel ✨'}
                </h2>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  {postMode === 'reel'
                    ? 'Pick or record a vertical video up to 60 seconds (max 50 MB).'
                    : 'Select up to 10 photos or videos, reorder slides, tag friends, and add music.'}
                </p>
              </div>

              {postMode === 'reel' ? (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => reelRecordInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#EC4899]/60 cursor-pointer"
                  >
                    <Camera size={18} className="text-[#EC4899]" />
                    <span>Record</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => reelInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
                  >
                    <Video size={18} />
                    <span>Pick video</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#EC4899]/60 cursor-pointer"
                  >
                    <Camera size={18} className="text-[#EC4899]" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => mediaInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
                  >
                    <ImagePlus size={18} />
                    <span>Gallery (1–10)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'details' && (
            <div className="space-y-4">
              {/* Preview Card */}
              <div className="overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={profile?.avatar_url} name={displayName} size="sm" ring />
                    <div>
                      <p className="flex items-center gap-1 text-xs font-bold">
                        <span>{username}</span>
                        {profile?.is_verified && <VerifiedBadge size={12} />}
                      </p>
                      <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                        {location.trim() || profile?.county || 'Kenya'} ·{' '}
                        {postMode === 'reel'
                          ? 'Reel 🎬'
                          : mediaItems.length > 1
                          ? `${activePreviewIdx + 1}/${mediaItems.length}`
                          : 'Post'}
                      </p>
                    </div>
                  </div>
                  {postMode === 'reel' && reelItem ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                      <Volume2 size={13} /> {reelItem.sizeLabel}
                    </span>
                  ) : currentCarouselItem ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                      <Check size={12} /> {currentCarouselItem.sizeLabel}
                    </span>
                  ) : null}
                </div>

                <div className="aspect-[4/5] w-full bg-black overflow-hidden relative flex items-center justify-center">
                  {postMode === 'reel' && reelItem ? (
                    <video
                      src={reelItem.previewUrl}
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : currentCarouselItem?.kind === 'video' ? (
                    <video
                      src={currentCarouselItem.previewUrl}
                      controls
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : currentCarouselItem ? (
                    <img
                      src={currentCarouselItem.previewUrl}
                      alt="Selected preview"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
              </div>

              {/* Carousel Slide Reorder Strip (Drag or Arrows + Add More) */}
              {postMode === 'post' && (
                <div className="space-y-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Slides ({mediaItems.length}/10) · Drag or tap arrows to reorder</span>
                    {mediaItems.length < MAX_CAROUSEL_ITEMS && (
                      <button
                        type="button"
                        onClick={() => mediaInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[#EC4899] font-bold cursor-pointer"
                      >
                        <Plus size={14} /> Add more
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {mediaItems.map((item, idx) => (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null && dragIndex !== idx) {
                            moveMediaItem(dragIndex, idx);
                          }
                          setDragIndex(null);
                        }}
                        className={`relative shrink-0 w-20 rounded-xl border p-1 transition-all ${
                          idx === activePreviewIdx
                            ? 'border-[#EC4899] bg-[#EC4899]/10'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActivePreviewIdx(idx)}
                          className="relative block h-20 w-full overflow-hidden rounded-lg bg-black cursor-pointer"
                        >
                          <img
                            src={
                              item.kind === 'video'
                                ? item.thumbnailPreviewUrl || item.previewUrl
                                : item.previewUrl
                            }
                            alt={`Slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {item.kind === 'video' && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/70 p-0.5 text-white">
                              <Video size={10} />
                            </span>
                          )}
                          <span className="absolute top-1 left-1 flex items-center gap-0.5 rounded bg-black/70 px-1 text-[10px] font-bold text-white">
                            <GripVertical size={9} />
                            {idx + 1}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => removeMediaAt(idx)}
                          aria-label={`Remove slide ${idx + 1}`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow cursor-pointer"
                        >
                          <X size={11} />
                        </button>

                        <div className="mt-1 flex items-center justify-between px-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveMediaItem(idx, idx - 1)}
                            aria-label="Move left"
                            className="rounded p-0.5 text-[#76768C] disabled:opacity-30 hover:text-[#111118] dark:hover:text-white cursor-pointer"
                          >
                            <ArrowLeft size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === mediaItems.length - 1}
                            onClick={() => moveMediaItem(idx, idx + 1)}
                            aria-label="Move right"
                            className="rounded p-0.5 text-[#76768C] disabled:opacity-30 hover:text-[#111118] dark:hover:text-white cursor-pointer"
                          >
                            <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Music attachment for photo/carousel posts */}
              {postMode === 'post' && currentCarouselItem?.kind === 'image' && (
                <div className="space-y-2">
                  {attachedSong ? (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!songAudioRef.current) return;
                          if (songAudioPlaying) {
                            songAudioRef.current.pause();
                            setSongAudioPlaying(false);
                          } else {
                            songAudioRef.current.src = attachedSong.audioUrl;
                            songAudioRef.current.volume = 1.0;
                            songAudioRef.current.play().catch(() => {});
                            setSongAudioPlaying(true);
                          }
                        }}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-brand-gradient flex items-center justify-center text-white">
                          {songAudioPlaying ? <Pause size={15} /> : <Play size={15} />}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            🎵 {attachedSong.title}
                          </p>
                          <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                            {attachedSong.artist}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          songAudioRef.current?.pause();
                          setSongAudioPlaying(false);
                          setAttachedSong(null);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C]"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSongPicker(true)}
                      className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-dashed border-[#EC4899]/50 bg-[#EC4899]/5 px-4 text-xs font-bold text-[#EC4899] hover:bg-[#EC4899]/10 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Music size={16} />
                        <span>Add Song (Online &amp; Local Audio)</span>
                      </span>
                      <span className="rounded-lg bg-[#EC4899] px-2.5 py-1 text-[11px] text-white font-bold">
                        + Add Music
                      </span>
                    </button>
                  )}
                </div>
              )}

              {postMode === 'reel' && (
                <div className="space-y-1.5">
                  <label htmlFor="audio-title" className="flex items-center gap-1.5 text-xs font-semibold">
                    <Music size={14} className="text-[#EC4899]" />
                    <span>Audio Track Title</span>
                  </label>
                  <input
                    id="audio-title"
                    type="text"
                    maxLength={60}
                    value={audioTitle}
                    onChange={(e) => setAudioTitle(e.target.value)}
                    className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
                  />
                </div>
              )}

              {/* Caption with @mention autocomplete */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="post-caption" className="font-semibold">
                    Caption
                  </label>
                  <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {caption.length} / {MAX_CAPTION}
                  </span>
                </div>
                <MentionInput
                  id="post-caption"
                  multiline
                  rows={3}
                  maxLength={MAX_CAPTION}
                  placeholder="Write a caption, add #hashtags or @mention friends..."
                  value={caption}
                  onChange={setCaption}
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label htmlFor="post-location" className="flex items-center gap-1.5 text-xs font-semibold">
                  <MapPin size={14} className="text-[#EC4899]" />
                  <span>Location</span>
                </label>
                <input
                  id="post-location"
                  type="text"
                  maxLength={60}
                  placeholder="Add location (e.g. Westlands, Nairobi)"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
                />
              </div>

              {/* Tag People */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setTagModalOpen(true)}
                  className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Tag size={15} className="text-[#EC4899]" />
                    <span>Tag people</span>
                  </span>
                  <span className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                    {taggedPeople.length > 0 ? `${taggedPeople.length} tagged` : 'Add'}
                  </span>
                </button>

                {taggedPeople.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {taggedPeople.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleTaggedPerson(p)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EC4899]/12 px-2.5 py-1 text-xs font-semibold text-[#EC4899] cursor-pointer"
                      >
                        <span>@{p.username}</span>
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Post to Class */}
              <div className="space-y-1.5">
                <label htmlFor="post-class-select" className="block text-xs font-semibold">
                  Post to class
                </label>
                <select
                  id="post-class-select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 text-sm focus:border-[#EC4899] focus:outline-none"
                >
                  <option value="">Main feed (Everyone)</option>
                  {joinedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Privacy / Post Switches */}
              <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                <label className="flex min-h-[50px] items-center justify-between px-4 py-2 cursor-pointer">
                  <span className="text-sm font-medium">Turn off commenting</span>
                  <input
                    type="checkbox"
                    checked={commentsOff}
                    onChange={(e) => setCommentsOff(e.target.checked)}
                    className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                  />
                </label>
                <label className="flex min-h-[50px] items-center justify-between px-4 py-2 cursor-pointer">
                  <span className="text-sm font-medium">Hide like count</span>
                  <input
                    type="checkbox"
                    checked={hideLikes}
                    onChange={(e) => setHideLikes(e.target.checked)}
                    className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                  />
                </label>
              </div>

              {/* Upload Progress */}
              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>Uploading to Theophilux Connect...</span>
                    <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-brand-gradient transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <GradientButton
                  variant="secondary"
                  disabled={uploading}
                  onClick={() => setStep('pick')}
                >
                  Back
                </GradientButton>
                <GradientButton onClick={handlePublish} loading={uploading}>
                  {postMode === 'reel' ? 'Publish Reel 🚀' : 'Share Post 📸'}
                </GradientButton>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
            >
              {error}
            </div>
          )}
        </main>
      </div>

      {/* Tag People Modal */}
      {tagModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tag people"
          onClick={() => setTagModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-[440px] flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl overflow-hidden pb-safe"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <h3 className="font-display text-base font-bold">Tag people ({taggedPeople.length}/10)</h3>
              <button
                type="button"
                onClick={() => setTagModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 border-b border-black/6 dark:border-white/8">
              <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3">
                <Search size={15} className="text-[#76768C]" />
                <input
                  type="search"
                  placeholder="Search by username or name..."
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  className="w-full min-h-[42px] bg-transparent px-2 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {searchingTags ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-[#EC4899]" />
                </div>
              ) : tagResults.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#76768C]">No profiles found.</p>
              ) : (
                tagResults.map((person) => {
                  const isTagged = taggedPeople.some((p) => p.id === person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => toggleTaggedPerson(person)}
                      className="flex min-h-[48px] w-full items-center justify-between rounded-2xl px-2.5 py-2 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3 text-left">
                        <Avatar
                          src={person.avatar_url}
                          name={person.display_name || person.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 text-sm font-bold truncate">
                            <span className="truncate">@{person.username}</span>
                            {person.is_verified && <VerifiedBadge size={12} />}
                          </p>
                          <p className="text-xs text-[#76768C] dark:text-[#9898B0] truncate">
                            {person.display_name}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                          isTagged
                            ? 'border-[#EC4899] bg-[#EC4899] text-white'
                            : 'border-black/20 dark:border-white/25'
                        }`}
                      >
                        {isTagged && <Check size={13} />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <audio ref={songAudioRef} onEnded={() => setSongAudioPlaying(false)} playsInline />

      {showSongPicker && (
        <SongPickerModal
          onSelectTrack={(track) => {
            setAttachedSong(track);
            setShowSongPicker(false);
            showToast(`Attached "${track.title}" to post 🎵`, 'success');
          }}
          onClose={() => setShowSongPicker(false)}
        />
      )}

      <BottomNav />
    </MobileShell>
  );
}
