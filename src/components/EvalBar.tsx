import React from 'react';
import type {PieceColor} from '../types/chess';

interface EvalBarProps {
  evalCp: number; // White perspective
  orientation: PieceColor;
  horizontal?: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({evalCp, orientation, horizontal = false}) => {
  // Smooth sigmoid-like mapping to 5%..95%
  const clamped = Math.max(-1200, Math.min(1200, evalCp));
  const whitePct = Math.round(50 + (clamped / 1200) * 46);
  const absPawns = Math.abs(evalCp) / 100;
  const label =
    Math.abs(evalCp) >= 2200
      ? evalCp > 0
        ? 'M+'
        : 'M-'
      : `${evalCp >= 0 ? '+' : '-'}${absPawns.toFixed(1)}`;

  if (horizontal) {
    return (
      <div className="flex w-full items-center gap-2">
        <span className="w-11 shrink-0 font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
          {label}
        </span>
        <div className="relative h-2.5 flex-1 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[#1E2530]">
          <div
            className="h-full bg-[#F1F5F9] transition-all duration-200"
            style={{width: `${whitePct}%`}}
          />
        </div>
      </div>
    );
  }

  const bottomPct = orientation === 'w' ? whitePct : 100 - whitePct;
  const bottomIsWhite = orientation === 'w';

  return (
    <div
      className="relative flex h-full w-7 shrink-0 flex-col justify-between overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[#1B222C]"
      title={`Évaluation moteur : ${label}`}
    >
      <div
        className="absolute inset-x-0 bottom-0 transition-all duration-200"
        style={{
          height: `${bottomPct}%`,
          backgroundColor: bottomIsWhite ? '#F1F5F9' : '#1B222C',
        }}
      />
      {!bottomIsWhite && (
        <div
          className="absolute inset-x-0 top-0 transition-all duration-200"
          style={{
            height: `${100 - bottomPct}%`,
            backgroundColor: '#F1F5F9',
          }}
        />
      )}
      <span className="relative z-10 pt-1 text-center font-mono-num text-[9px] font-bold text-[#94A3B8] mix-blend-difference">
        {evalCp < 0 ? label : ''}
      </span>
      <span className="relative z-10 pb-1 text-center font-mono-num text-[9px] font-bold text-[#94A3B8] mix-blend-difference">
        {evalCp >= 0 ? label : ''}
      </span>
    </div>
  );
};
