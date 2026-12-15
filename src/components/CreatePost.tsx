import { ArrowLeft, Camera, Check, ImagePlus, Sparkles, ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { cropAndCompressPostImage } from '../lib/imageUtils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { Avatar } from './Avatar';
import { BottomNav } from './BottomNav';
import { GradientButton } from './GradientButton';
import { MobileShell } from './MobileShell';

const MAX_CAPTION = 300;

export function CreatePost() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [rawSrc, setRawSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);

  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const [compressedKb, setCompressedKb] = useState<number | null>(null);
  const [caption, setCaption] = useState('');
  const [joinedClasses, setJoinedClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => searchParams.get('classId') ?? ''
  );
  const [step, setStep] = useState<'pick' | 'crop' | 'preview'>('pick');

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
          if (id && name) {
            mapped.push({ id, name });
          }
        }
        mapped.sort((a, b) => a.name.localeCompare(b.name));
        setJoinedClasses(mapped);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please choose a JPG, PNG, or WebP photo.');
      return;
    }

    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawSrc(reader.result);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        setStep('crop');
      }
    };
    reader.onerror = () => setError('Could not open that photo. Try another one.');
    reader.readAsDataURL(file);
  };

  const handleApplyCrop = async () => {
    if (!rawSrc) return;
    setProcessing(true);
    setError(null);
    try {
      const { blob, previewUrl } = await cropAndCompressPostImage(rawSrc, {
        zoom,
        offsetX,
        offsetY,
      });
      if (croppedPreview) URL.revokeObjectURL(croppedPreview);
      setCroppedBlob(blob);
      setCroppedPreview(previewUrl);
      setCompressedKb(Math.max(1, Math.round(blob.size / 1024)));
      setStep('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setProcessing(false);
    }
  };

  const handlePublish = async () => {
    if (!user || !croppedBlob || !isSupabaseConfigured || uploading) return;

    setUploading(true);
    setUploadProgress(20);
    setError(null);

    try {
      const filePath = `${user.id}/${Date.now()}.jpg`;
      setUploadProgress(45);

      const { error: uploadErr } = await supabase.storage
        .from('posts')
        .upload(filePath, croppedBlob, {
          upsert: false,
          contentType: 'image/jpeg',
        });

      if (uploadErr) throw uploadErr;
      setUploadProgress(78);

      const { data: urlData } = supabase.storage.from('posts').getPublicUrl(filePath);

      const { error: insertErr } = await supabase.from('posts').insert({
        user_id: user.id,
        media_url: urlData.publicUrl,
        caption: caption.trim() || null,
        class_id: selectedClassId || null,
      });

      if (insertErr) throw insertErr;
      setUploadProgress(100);

      showToast('Post shared with the squad! 🔥', 'success');
      navigate(selectedClassId ? `/classes/${selectedClassId}` : '/home', { replace: true });
    } catch {
      setError('Could not upload your post right now. Check your connection and try again.');
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const username = profile?.username || user?.user_metadata?.username || 'member';

  return (
    <MobileShell withBottomNavPadding>
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-1 flex-col px-5 pt-5 pb-6">
        <header className="flex items-center justify-between pb-4 border-b border-black/6 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              if (step === 'preview') setStep('crop');
              else if (step === 'crop') setStep('pick');
              else navigate('/home');
            }}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">New Post</h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        <main className="mt-5 flex flex-1 flex-col space-y-5">
          {step === 'pick' && (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6 text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                <Sparkles size={28} />
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold">Share a moment 📸</h2>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  Pick a photo to crop into a crisp 4:5 frame under 800 KB.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#EC4899]/60 cursor-pointer active:scale-[0.98]"
                >
                  <Camera size={18} className="text-[#EC4899]" />
                  <span>Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#7C3AED]/60 cursor-pointer active:scale-[0.98]"
                >
                  <ImagePlus size={18} className="text-[#7C3AED]" />
                  <span>Gallery</span>
                </button>
              </div>
            </div>
          )}

          {step === 'crop' && rawSrc && (
            <div className="space-y-4">
              <div className="mx-auto aspect-[4/5] w-full max-w-[330px] overflow-hidden rounded-2xl border-2 border-[#EC4899] bg-black shadow-brand-glow">
                <img
                  src={rawSrc}
                  alt="Crop 4:5 preview"
                  className="h-full w-full object-cover pointer-events-none select-none"
                  style={{
                    transform: `scale(${zoom}) translate(${offsetX * 18}%, ${offsetY * 18}%)`,
                  }}
                />
              </div>

              <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3">
                <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
                  <ZoomIn size={15} className="shrink-0" />
                  <span className="w-14 shrink-0 font-medium">Zoom</span>
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-[#EC4899]"
                  />
                </label>

                <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
                  <span className="w-20 shrink-0 pl-6 font-medium">Left/Right</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full accent-[#EC4899]"
                  />
                </label>

                <label className="flex items-center gap-3 text-xs text-[#525266] dark:text-[#B4B4C7]">
                  <span className="w-20 shrink-0 pl-6 font-medium">Up/Down</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-[#EC4899]"
                  />
                </label>
              </div>

              <div className="flex gap-3">
                <GradientButton variant="secondary" onClick={() => setStep('pick')}>
                  Change photo
                </GradientButton>
                <GradientButton onClick={handleApplyCrop} loading={processing}>
                  Next: Preview
                </GradientButton>
              </div>
            </div>
          )}

          {step === 'preview' && croppedPreview && (
            <div className="space-y-4">
              {/* Feed-style preview card */}
              <div className="overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={profile?.avatar_url} name={displayName} size="sm" ring />
                    <div>
                      <p className="text-xs font-bold">{username}</p>
                      <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                        {profile?.county || 'Kenya'}
                      </p>
                    </div>
                  </div>
                  {compressedKb && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                      <Check size={12} /> {compressedKb} KB
                    </span>
                  )}
                </div>

                <div className="aspect-[4/5] w-full bg-black overflow-hidden">
                  <img
                    src={croppedPreview}
                    alt="Post preview"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Caption */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="post-caption" className="font-semibold">
                    Caption
                  </label>
                  <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {caption.length} / {MAX_CAPTION}
                  </span>
                </div>
                <textarea
                  id="post-caption"
                  rows={3}
                  maxLength={MAX_CAPTION}
                  placeholder="Write a caption for the squad..."
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>

              {/* Optional Class selector */}
              <div className="space-y-1.5">
                <label htmlFor="post-class-select" className="block text-xs font-semibold">
                  Post to class
                </label>
                <select
                  id="post-class-select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 text-sm text-[#111118] dark:text-[#F5F5FA] focus:border-[#EC4899] focus:outline-none"
                >
                  <option value="">Main feed (Everyone)</option>
                  {joinedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Upload progress bar */}
              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>Sharing your post...</span>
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
                  onClick={() => setStep('crop')}
                >
                  Edit crop
                </GradientButton>
                <GradientButton onClick={handlePublish} loading={uploading}>
                  Share post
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

      <BottomNav />
    </MobileShell>
  );
}
