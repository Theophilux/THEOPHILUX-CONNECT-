import confetti from 'canvas-confetti';
import { Camera, Check, Clock, Flame, ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { compressProofImage } from '../lib/imageUtils';
import type { ChallengeStatus } from '../lib/types';
import { GradientButton } from './GradientButton';

const MAX_NOTE = 300;

interface CompleteSheetProps {
  challenge: ChallengeStatus;
  onClose: () => void;
  onSubmit: (params: {
    challenge: ChallengeStatus;
    note: string;
    photoBlob: Blob | null;
    shareOnFeed: boolean;
  }) => Promise<void>;
}

export function CompleteSheet({ challenge, onClose, onSubmit }: CompleteSheetProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [note, setNote] = useState('');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoKb, setPhotoKb] = useState<number | null>(null);
  const [shareOnFeed, setShareOnFeed] = useState(false);

  // In-app interactive monitoring task state
  const [interactiveDone, setInteractiveDone] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(10);
  const timerRef = useRef<number | null>(null);

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [photoPreview]);

  const handleStartTimer = () => {
    if (timerRunning || interactiveDone) return;
    setTimerRunning(true);
    setTimerSeconds(10);
    timerRef.current = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          setTimerRunning(false);
          setInteractiveDone(true);
          confetti({ particleCount: 60, spread: 50, origin: { y: 0.6 } });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please pick a JPG, PNG, or WebP photo.');
      return;
    }

    setProcessingPhoto(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read photo.'));
        reader.readAsDataURL(file);
      });

      const { blob, previewUrl } = await compressProofImage(dataUrl);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoBlob(blob);
      setPhotoPreview(previewUrl);
      setPhotoKb(Math.max(1, Math.round(blob.size / 1024)));
      setShareOnFeed(true);
      setInteractiveDone(true);
    } catch {
      setError('Could not prepare that photo. Try another one.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoBlob(null);
    setPhotoPreview(null);
    setPhotoKb(null);
    setShareOnFeed(false);
  };

  const handleSubmit = async () => {
    if (submitting || processingPhoto) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        challenge,
        note,
        photoBlob,
        shareOnFeed: Boolean(photoBlob && shareOnFeed),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not complete this challenge right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Complete ${challenge.title}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-3.5">
          <div className="min-w-0 pr-3">
            <p className="text-xs font-bold text-[#F59E0B] tabular-nums">+{challenge.xp} XP</p>
            <h2 className="font-display text-base font-bold truncate">{challenge.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close complete sheet"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoPick}
            className="hidden"
          />

          {/* In-App Monitored Performance Box */}
          <div className="rounded-2xl border border-brand-primary/30 bg-gradient-to-br from-[#7C3AED]/10 via-[#EC4899]/10 to-[#F59E0B]/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#EC4899]">
                <Sparkles size={14} />
                <span>In-App Monitored Arena</span>
              </span>
              {interactiveDone ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-500">
                  <Check size={14} /> Verified ✅
                </span>
              ) : (
                <span className="text-xs font-medium text-[#76768C]">Pending action</span>
              )}
            </div>

            <p className="text-sm font-medium leading-snug text-[#111118] dark:text-[#F5F5FA]">
              {challenge.description}
            </p>

            {!interactiveDone && (
              <div className="pt-1 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={timerRunning}
                  onClick={handleStartTimer}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient text-xs font-bold text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Clock size={16} />
                  <span>{timerRunning ? `Monitoring... (${timerSeconds}s)` : 'Start 10s In-App Focus & Verification Timer'}</span>
                </button>

                <div className="flex items-center justify-between text-center">
                  <span className="text-[11px] text-[#76768C] w-full">
                    Or snap a photo proof below to instantly verify ✨
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="challenge-note" className="font-semibold">
                Add a note (optional)
              </label>
              <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                {note.length} / {MAX_NOTE}
              </span>
            </div>
            <textarea
              id="challenge-note"
              rows={3}
              maxLength={MAX_NOTE}
              placeholder="How did it go? Drop the vibes..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
            />
          </div>

          {/* Optional Photo Proof */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Add photo proof (optional)</span>
              {photoKb && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                  <Check size={12} /> {photoKb} KB
                </span>
              )}
            </div>

            {photoPreview ? (
              <div className="relative overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-black">
                <img
                  src={photoPreview}
                  alt="Challenge proof preview"
                  className="max-h-48 w-full object-cover"
                />
                <div className="absolute right-2 top-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Change photo"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black/85 cursor-pointer"
                  >
                    <Camera size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    aria-label="Remove photo"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-600/85 text-white hover:bg-rose-600 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={processingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] px-4 text-sm font-semibold text-[#525266] dark:text-[#B4B4C7] hover:border-[#EC4899]/60 cursor-pointer"
              >
                <ImagePlus size={18} className="text-[#EC4899]" />
                <span>{processingPhoto ? 'Compressing photo...' : 'Add photo proof'}</span>
              </button>
            )}
          </div>

          {/* Share on Feed toggle */}
          <label
            className={`flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-black/8 dark:border-white/10 px-4 py-2.5 ${
              photoBlob ? 'cursor-pointer' : 'opacity-60'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">Share on my feed</p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                {photoBlob
                  ? 'Posts your photo proof with #Challenge'
                  : 'Add a photo above to share on your feed'}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!photoBlob}
              checked={shareOnFeed}
              onChange={(e) => setShareOnFeed(e.target.checked)}
              className="h-5 w-5 accent-[#EC4899] cursor-pointer"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300"
            >
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-black/6 dark:border-white/8 px-5 py-4 pb-safe">
          <GradientButton onClick={handleSubmit} loading={submitting} disabled={processingPhoto}>
            Complete & claim +{challenge.xp} XP
          </GradientButton>
        </div>
      </motion.div>
    </motion.div>
  );
}
