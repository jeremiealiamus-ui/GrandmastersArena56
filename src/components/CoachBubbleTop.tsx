import React from 'react';
import {ChevronRight, EyeOff, GraduationCap, Loader2} from 'lucide-react';
import type {MoveClassification} from '../types/chess';
import {MOVE_BADGE_META} from '../utils/moveBadges';

export type CoachBubbleTone = 'neutral' | 'success' | 'error' | 'warning' | 'info';

export interface CoachBubbleTopProps {
  message: string;
  headline?: string;
  tone?: CoachBubbleTone;
  classification?: MoveClassification | null;
  stepLabel?: string;
  loading?: boolean;
  moreLabel?: string;
  onOpenMore?: () => void;
  onDismiss?: () => void;
  rightAction?: React.ReactNode;
  className?: string;
}

const TONE_BORDER: Record<CoachBubbleTone, string> = {
  neutral: 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
  success: 'border-emerald-500/45 bg-emerald-500/10',
  error: 'border-rose-500/45 bg-rose-500/10',
  warning: 'border-amber-500/45 bg-amber-500/10',
  info: 'border-[var(--accent)]/45 bg-[var(--accent-soft)]',
};

const TONE_AVATAR: Record<CoachBubbleTone, string> = {
  neutral: 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]',
  success: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-500',
  error: 'border-rose-500/50 bg-rose-500/15 text-rose-500',
  warning: 'border-amber-500/50 bg-amber-500/15 text-amber-500',
  info: 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]',
};

export const CoachBubbleTop: React.FC<CoachBubbleTopProps> = ({
  message,
  headline,
  tone = 'neutral',
  classification = null,
  stepLabel,
  loading = false,
  moreLabel = 'Plus',
  onOpenMore,
  onDismiss,
  rightAction,
  className = '',
}) => {
  const badge = classification ? MOVE_BADGE_META[classification] : null;
  const hasTopRow = Boolean(badge || stepLabel || headline || rightAction || onOpenMore || onDismiss);

  return (
    <div
      className={`mx-auto flex w-full max-w-[640px] shrink-0 items-center gap-2.5 px-2.5 py-1.5 ${className}`}
    >
      {/* Compact 40x40 Coach Avatar */}
      <div
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${TONE_AVATAR[tone]}`}
        aria-hidden="true"
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <GraduationCap className="h-5 w-5" />
        )}
        {badge && (
          <span
            className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold shadow-sm"
            style={{backgroundColor: badge.bg, color: badge.fg}}
            title={badge.label}
          >
            {badge.symbol}
          </span>
        )}
      </div>

      {/* Speech Bubble capped to 3 lines max so board + eval bar stay 100% visible */}
      <div
        className={`relative min-w-0 flex-1 rounded-2xl rounded-tl-md border px-3 py-1.5 transition-fast ${TONE_BORDER[tone]}`}
      >
        {hasTopRow && (
          <div className="mb-0.5 flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              {badge && (
                <span
                  className="shrink-0 text-[11px] font-bold"
                  style={{color: badge.textColor}}
                >
                  {badge.shortLabel}
                </span>
              )}
              {stepLabel && (
                <span className="shrink-0 rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--accent)]">
                  {stepLabel}
                </span>
              )}
              {headline && (
                <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                  {headline}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {rightAction}
              {onOpenMore && (
                <button
                  type="button"
                  onClick={onOpenMore}
                  className="inline-flex min-h-[24px] items-center gap-0.5 rounded-md bg-[var(--bg-elevated)] px-1.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-fast"
                >
                  <span>{moreLabel}</span>
                  <ChevronRight className="h-3 w-3" />
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  title="Masquer la bulle Coach"
                  aria-label="Masquer la bulle Coach"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-fast"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <p className="line-clamp-3 text-[12px] leading-[1.35] text-[var(--text-primary)]">
          {message}
        </p>
      </div>
    </div>
  );
};
