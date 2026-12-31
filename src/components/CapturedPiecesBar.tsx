import React, {useMemo} from 'react';
import {Chess} from 'chess.js';
import type {PieceColor, PieceType} from '../types/chess';
import {ChessPieceSvg} from './ChessPieces';

const PIECE_MAT: Record<PieceType, number> = {p: 1, n: 3, b: 3, r: 5, q: 9, k: 0};

export function computeCapturedSummary(fen: string) {
  const initial: Record<PieceType, number> = {p: 8, n: 2, b: 2, r: 2, q: 1, k: 1};
  const currentW: Record<PieceType, number> = {p: 0, n: 0, b: 0, r: 0, q: 0, k: 0};
  const currentB: Record<PieceType, number> = {p: 0, n: 0, b: 0, r: 0, q: 0, k: 0};
  let c: Chess;
  try {
    c = new Chess(fen);
  } catch {
    c = new Chess();
  }
  for (const row of c.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      if (sq.color === 'w') currentW[sq.type as PieceType]++;
      else currentB[sq.type as PieceType]++;
    }
  }
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];
  let wScore = 0;
  let bScore = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p'] as PieceType[]) {
    const lostB = Math.max(0, initial[t] - currentB[t]);
    const lostW = Math.max(0, initial[t] - currentW[t]);
    for (let i = 0; i < lostB; i++) capturedByWhite.push(t);
    for (let i = 0; i < lostW; i++) capturedByBlack.push(t);
    wScore += currentW[t] * PIECE_MAT[t];
    bScore += currentB[t] * PIECE_MAT[t];
  }
  return {
    capturedByWhite,
    capturedByBlack,
    diff: wScore - bScore,
  };
}

interface CapturedPiecesBarProps {
  fen: string;
  /** Which player's captures to render (pieces taken BY this color) */
  capturedBy: PieceColor;
  label?: string;
}

export const CapturedPiecesBar: React.FC<CapturedPiecesBarProps> = ({
  fen,
  capturedBy,
  label,
}) => {
  const summary = useMemo(() => computeCapturedSummary(fen), [fen]);
  const pieces = capturedBy === 'w' ? summary.capturedByWhite : summary.capturedByBlack;
  const capturedColor: PieceColor = capturedBy === 'w' ? 'b' : 'w';
  const matAdvantage = capturedBy === 'w' ? summary.diff : -summary.diff;

  return (
    <div
      className="flex min-h-[22px] items-center gap-1.5"
      aria-label={`Pièces prises par les ${capturedBy === 'w' ? 'Blancs' : 'Noirs'}`}
    >
      {label && (
        <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]">{label}</span>
      )}
      {pieces.length > 0 ? (
        <div className="flex flex-wrap items-center -space-x-1">
          {pieces.map((pieceType, idx) => (
            <span
              key={`${pieceType}-${idx}`}
              className="inline-block h-[18px] w-[18px] shrink-0"
              style={{
                filter:
                  capturedColor === 'b'
                    ? 'drop-shadow(0 0 1.2px rgba(255,255,255,0.55))'
                    : 'drop-shadow(0 1px 1px rgba(0,0,0,0.45))',
              }}
            >
              <ChessPieceSvg type={pieceType} color={capturedColor} />
            </span>
          ))}
        </div>
      ) : (
        <span className="text-[11px] text-[var(--text-muted)]/60">Aucune prise</span>
      )}
      {matAdvantage > 0 && (
        <span className="ml-0.5 font-mono-num text-[11px] font-bold text-[var(--accent)]">
          +{matAdvantage}
        </span>
      )}
    </div>
  );
};
