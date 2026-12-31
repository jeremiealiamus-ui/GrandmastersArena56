import React, {useEffect, useState} from 'react';
import {Award, Crown, Flame, Trophy, Zap} from 'lucide-react';
import {
  DIVISION_MEDAL_ASSETS,
  GAMIFICATION_ICON_ASSETS,
  type GamificationIconId,
  type UiIconSpec,
} from '../data/graphicPack';

type IconSize = 'xs' | 'sm' | 'md' | 'lg';
const SIZE_MAP: Record<IconSize, number> = {
  xs: 20,
  sm: 28,
  md: 40,
  lg: 56,
};

const CeramicIconRenderer: React.FC<{
  spec: UiIconSpec;
  size: IconSize;
  fallback: React.ReactNode;
  className?: string;
}> = ({spec, size, fallback, className = ''}) => {
  const [stage, setStage] = useState<'individual' | 'sheet' | 'fallback'>('individual');

  useEffect(() => {
    setStage('individual');
  }, [spec.id]);

  const px = SIZE_MAP[size];

  if (stage === 'individual') {
    return (
      <img
        src={spec.individualUrl}
        alt={spec.label}
        width={px}
        height={px}
        draggable={false}
        onError={() => setStage('sheet')}
        className={`inline-block shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
        style={{width: px, height: px}}
      />
    );
  }

  if (stage === 'sheet') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg ${className}`}
        style={{width: px, height: px}}
        title={spec.label}
        aria-label={spec.label}
      >
        <img
          src={spec.sheetUrl}
          alt=""
          aria-hidden="true"
          onError={() => setStage('fallback')}
          className="hidden"
        />
        <span
          className="h-full w-full bg-no-repeat"
          style={{
            backgroundImage: `url(${spec.sheetUrl})`,
            backgroundSize: `${spec.bgSizePct}% auto`,
            backgroundPosition: `${spec.posX}% ${spec.posY}%`,
          }}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{width: px, height: px, color: spec.accentColor}}
      title={spec.label}
    >
      {fallback}
    </span>
  );
};

export const DivisionMedallion: React.FC<{
  divisionName: string;
  size?: IconSize;
  className?: string;
}> = ({divisionName, size = 'md', className = ''}) => {
  const spec = DIVISION_MEDAL_ASSETS[divisionName] ?? DIVISION_MEDAL_ASSETS.Novice;
  return (
    <CeramicIconRenderer
      spec={spec}
      size={size}
      className={className}
      fallback={<Award className="h-[75%] w-[75%]" />}
    />
  );
};

export const GamificationIcon: React.FC<{
  name: GamificationIconId;
  size?: IconSize;
  className?: string;
}> = ({name, size = 'sm', className = ''}) => {
  const spec = GAMIFICATION_ICON_ASSETS[name];
  const fallback =
    name === 'streak-flame' ? (
      <Flame className="h-[80%] w-[80%]" />
    ) : name === 'puzzle-bolt' ? (
      <Zap className="h-[80%] w-[80%]" />
    ) : name === 'trophy' ? (
      <Trophy className="h-[80%] w-[80%]" />
    ) : (
      <Crown className="h-[80%] w-[80%]" />
    );

  return <CeramicIconRenderer spec={spec} size={size} className={className} fallback={fallback} />;
};
