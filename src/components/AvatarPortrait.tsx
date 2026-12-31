import React, {useEffect, useState} from 'react';
import {
  AVATAR_ASSETS,
  COACH_MOOD_ASSETS,
  TIER_RING_PALETTE,
  type CoachMood,
} from '../data/graphicPack';
import type {BotTier} from '../types/chess';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type AvatarStatus = 'none' | 'turn' | 'winner' | 'alert';

interface AvatarPortraitProps {
  /** 'coach' | 'engine-stockfish' | 'player-default' | any bot.id ('bot-01-leo' .. 'bot-18-kronos') */
  id: string;
  /** Used when id === 'coach' to switch expression dynamically */
  mood?: CoachMood;
  tier?: BotTier;
  size?: AvatarSize;
  status?: AvatarStatus;
  alt?: string;
  monogramFallback?: string;
  className?: string;
}

const SIZE_PX: Record<AvatarSize, number> = {
  xs: 28,
  sm: 36,
  md: 46,
  lg: 64,
  xl: 84,
};

type LoadStage = 'individual' | 'sheet' | 'fallback';

export const AvatarPortrait: React.FC<AvatarPortraitProps> = ({
  id,
  mood = 'neutral',
  tier,
  size = 'md',
  status = 'none',
  alt,
  monogramFallback,
  className = '',
}) => {
  const isCoach = id === 'coach';
  const coachSpec = COACH_MOOD_ASSETS[mood];
  const asset = !isCoach ? AVATAR_ASSETS[id] : undefined;

  const [stage, setStage] = useState<LoadStage>('individual');

  useEffect(() => {
    setStage('individual');
  }, [id, mood]);

  const px = SIZE_PX[size];
  const tierPalette = tier ? TIER_RING_PALETTE[tier] : undefined;

  const ringColor =
    status === 'winner'
      ? '#EAB308'
      : status === 'turn'
      ? 'var(--accent, #81B64C)'
      : status === 'alert'
      ? '#F0B429'
      : isCoach
      ? coachSpec.ring
      : asset?.ringColor ?? tierPalette?.ring ?? '#81B64C';

  const fallbackBg = isCoach
    ? coachSpec.bg
    : asset?.fallbackBg ?? tierPalette?.bg ?? '#3A3733';

  const label = alt ?? (isCoach ? 'Coach Grandmaster Arena' : asset?.label ?? id);
  const monogram = (monogramFallback ?? (isCoach ? 'CO' : asset?.monogram ?? id.slice(0, 2))).toUpperCase();

  const individualSrc = isCoach ? coachSpec.individualUrl : asset?.individualUrl;
  const standaloneSheetSrc = isCoach ? coachSpec.standaloneUrl : asset?.standaloneUrl;
  const sprite = !isCoach ? asset?.sprite : undefined;

  const statusClasses =
    status === 'winner'
      ? 'ceramic-avatar-winner'
      : status === 'turn'
      ? 'ceramic-avatar-turn'
      : asset?.isMasterPrestigious
      ? 'ceramic-avatar-master'
      : '';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none ${statusClasses} ${className}`}
      style={{
        width: px,
        height: px,
        backgroundColor: fallbackBg,
        boxShadow: `0 0 0 2px ${ringColor}, 0 4px 12px rgba(0, 0, 0, 0.35)`,
      }}
      title={label}
      aria-label={label}
    >
      {/* Stage 1: Individual WebP (when sliced via scripts/slice_assets.py) */}
      {stage === 'individual' && individualSrc && (
        <img
          src={individualSrc}
          alt={label}
          draggable={false}
          onError={() => setStage(standaloneSheetSrc || sprite ? 'sheet' : 'fallback')}
          className="h-full w-full object-cover object-top"
        />
      )}

      {/* Stage 2a: Direct standalone PNG in public/assets/sheets/ (Coach & Stockfish Engine) */}
      {stage === 'sheet' && standaloneSheetSrc && (
        <img
          src={standaloneSheetSrc}
          alt={label}
          draggable={false}
          onError={() => setStage('fallback')}
          className="h-full w-full object-cover object-top"
        />
      )}

      {/* Stage 2b: Auto-cropped CSS sprite from public/assets/sheets/ (Zero-terminal AI Studio mode) */}
      {stage === 'sheet' && !standaloneSheetSrc && sprite && (
        <>
          {/* Hidden probe to trigger clean fallback if the sheet image hasn't been uploaded yet */}
          <img
            src={sprite.sheetUrl}
            alt=""
            aria-hidden="true"
            onError={() => setStage('fallback')}
            className="hidden"
          />
          <div
            role="img"
            aria-label={label}
            className="h-full w-full rounded-full bg-no-repeat"
            style={{
              backgroundImage: `url(${sprite.sheetUrl})`,
              backgroundSize: `${Math.round(sprite.zoom * 100)}% auto`,
              backgroundPosition: `${sprite.posX}% ${sprite.posY}%`,
            }}
          />
        </>
      )}

      {/* Stage 3: Clean matte ceramic monogram fallback (never broken image) */}
      {(stage === 'fallback' || (!individualSrc && !standaloneSheetSrc && !sprite)) && (
        <span
          className="font-display font-bold tracking-tight"
          style={{
            fontSize: Math.max(11, Math.round(px * 0.34)),
            color: asset?.isMasterPrestigious ? '#F3F2EE' : '#1F2933',
          }}
        >
          {monogram}
        </span>
      )}
    </div>
  );
};
