import { CheckCircle2, Flame, Users } from 'lucide-react';
import type { ChallengeStatus } from '../lib/types';

interface ChallengeCardProps {
  challenge: ChallengeStatus;
  assignedLabel?: string | null;
  onSelect: (challenge: ChallengeStatus) => void;
}

export function ChallengeCard({ challenge, assignedLabel, onSelect }: ChallengeCardProps) {
  const difficultyFlames = Math.min(3, Math.max(1, challenge.difficulty || 1));

  return (
    <article
      className={`rounded-2xl border p-4 transition-all ${
        challenge.completed
          ? 'border-emerald-500/25 bg-white/60 dark:bg-[#15151F]/60 opacity-70'
          : assignedLabel
            ? 'border-[#EC4899]/40 bg-white dark:bg-[#15151F]'
            : 'border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]'
      }`}
    >
      {assignedLabel && (
        <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#EC4899]/12 px-2.5 py-1 text-[11px] font-bold text-[#EC4899]">
          <span>💘</span>
          <span>{assignedLabel}</span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {/* Clean inline metadata row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#76768C] dark:text-[#9898B0]">
            <span className="font-semibold text-[#EC4899]">{challenge.category}</span>
            <span aria-hidden="true">·</span>
            <span
              className="inline-flex items-center gap-0.5 text-[#F59E0B]"
              aria-label={`Difficulty ${difficultyFlames} out of 3`}
            >
              {Array.from({ length: 3 }).map((_, idx) => (
                <Flame
                  key={idx}
                  size={13}
                  className={
                    idx < difficultyFlames
                      ? 'fill-[#F59E0B] text-[#F59E0B]'
                      : 'text-black/15 dark:text-white/15'
                  }
                />
              ))}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-[#F59E0B] tabular-nums">+{challenge.xp} XP</span>
          </div>

          <h3 className="font-display text-base font-bold text-[#111118] dark:text-[#F5F5FA] leading-snug">
            {challenge.title}
          </h3>

          {challenge.description && (
            <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {challenge.description}
            </p>
          )}
        </div>

        {challenge.completed && (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500"
            aria-label="Completed"
          >
            <CheckCircle2 size={20} />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/6">
        <span className="inline-flex items-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
          <Users size={13} />
          <span>{challenge.completions_count} completed</span>
        </span>

        {challenge.completed ? (
          <span className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-bold text-emerald-500">
            <CheckCircle2 size={15} />
            <span>Crushed it</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onSelect(challenge)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand-gradient px-5 text-xs font-semibold text-white shadow-brand-glow transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            Complete
          </button>
        )}
      </div>
    </article>
  );
}
