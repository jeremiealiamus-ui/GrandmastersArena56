import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Chess, type Square} from 'chess.js';
import type {
  BoardArrow,
  BoardMoveBadge,
  PieceColor,
  PieceType,
  Premove,
} from '../types/chess';
import {MOVE_BADGE_META} from '../utils/moveBadges';
import {ChessPieceSvg} from './ChessPieces';

interface UserArrow {
  from: string;
  to: string;
  color: string;
}

interface ChessBoard2DProps {
  fen: string;
  orientation: PieceColor;
  interactive?: boolean;
  allowedColor?: PieceColor | 'both';
  lastMove?: {from: string; to: string} | null;
  arrows?: BoardArrow[];
  moveBadge?: BoardMoveBadge | null;
  showCoordinates?: boolean;
  autoPromoteQueen?: boolean;
  animationsEnabled?: boolean;
  highlightSquare?: string | null;
  premoveEnabled?: boolean;
  premove?: Premove | null;
  onSetPremove?: (pm: Premove | null) => void;
  onMove?: (from: string, to: string, promotion?: PieceType) => boolean | void;
  onSquareClick?: (sq: string) => void;
  squareFeedback?: {square: string; kind: 'correct' | 'wrong'} | null;
}

interface ActiveDragRef {
  pointerId: number;
  pointerType: string;
  from: string;
  piece: {type: PieceType; color: PieceColor};
  startX: number;
  startY: number;
  moved: boolean;
  isPremove: boolean;
  wasAlreadySelected: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToGrid(sq: string, orientation: PieceColor): {col: number; row: number} {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  return {
    col: orientation === 'w' ? fileIdx : 7 - fileIdx,
    row: orientation === 'w' ? rankIdx : 7 - rankIdx,
  };
}

function squareToPercent(sq: string, orientation: PieceColor): {x: number; y: number} {
  const {col, row} = squareToGrid(sq, orientation);
  return {
    x: col * 12.5 + 6.25,
    y: row * 12.5 + 6.25,
  };
}

function isKnightJump(from: string, to: string): boolean {
  const df = Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0]));
  const dr = Math.abs(RANKS.indexOf(from[1]) - RANKS.indexOf(to[1]));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
}

function getRightClickColor(e: {shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean}): string {
  if (e.shiftKey) return '#81B64C';
  if (e.altKey) return '#5BA4CF';
  if (e.ctrlKey) return '#E6A23C';
  return '#E05252';
}

export const ChessBoard2D: React.FC<ChessBoard2DProps> = ({
  fen,
  orientation,
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  arrows = [],
  moveBadge = null,
  showCoordinates = true,
  autoPromoteQueen = false,
  animationsEnabled = true,
  highlightSquare = null,
  premoveEnabled = false,
  premove = null,
  onSetPremove,
  onMove,
  onSquareClick,
  squareFeedback = null,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<ActiveDragRef | null>(null);
  const rightDragRef = useRef<{from: string; color: string} | null>(null);

  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [premoveSelectedSq, setPremoveSelectedSq] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);

  // Visual-only state for the floating piece & hovered target square (never detaches listeners!)
  const [dragVisual, setDragVisual] = useState<{
    from: string;
    piece: {type: PieceType; color: PieceColor};
    x: number;
    y: number;
    isTouch: boolean;
    hoveredSq: string | null;
  } | null>(null);

  const [userArrows, setUserArrows] = useState<UserArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<Record<string, string>>({});

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Reset transient selection on position change
  useEffect(() => {
    dragRef.current = null;
    setSelectedSq(null);
    setPremoveSelectedSq(null);
    setPendingPromotion(null);
    setDragVisual(null);
    setUserArrows([]);
    setUserHighlights({});
  }, [fen]);

  const legalMovesFromSelected = useMemo(() => {
    if (!selectedSq || !interactive) return [];
    try {
      return chess.moves({square: selectedSq as Square, verbose: true});
    } catch {
      return [];
    }
  }, [chess, selectedSq, interactive]);

  const legalTargets = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const m of legalMovesFromSelected) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [legalMovesFromSelected]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const b = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c];
        if (cell && cell.type === 'k' && cell.color === turn) {
          return `${FILES[c]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess]);

  const canInteractWithColor = (color: PieceColor) => {
    if (!interactive) return false;
    if (chess.turn() !== color) return false;
    if (allowedColor !== 'both' && allowedColor !== color) return false;
    return true;
  };

  const canPremoveColor = (color: PieceColor) => {
    if (!premoveEnabled || !onSetPremove) return false;
    if (allowedColor === 'both') return false;
    if (color !== allowedColor) return false;
    return chess.turn() !== allowedColor;
  };

  const attemptMove = (from: string, to: string) => {
    if (!onMove || from === to) return false;
    const moves = chess.moves({square: from as Square, verbose: true});
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    const isPromo = matching.some((m) => Boolean(m.promotion));
    if (isPromo) {
      if (autoPromoteQueen) {
        onMove(from, to, 'q');
        setSelectedSq(null);
        return true;
      }
      setPendingPromotion({from, to, color: chess.turn()});
      return true;
    }

    onMove(from, to);
    setSelectedSq(null);
    return true;
  };

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;
    const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
    const rank = orientation === 'w' ? RANKS[row] : RANKS[7 - row];
    return `${file}${rank}`;
  };

  const startCapturedDrag = (
    e: React.PointerEvent,
    from: string,
    piece: {type: PieceType; color: PieceColor},
    isPremove: boolean,
    wasAlreadySelected: boolean
  ) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;

    dragRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      from,
      piece,
      startX,
      startY,
      moved: false,
      isPremove,
      wasAlreadySelected,
    };

    try {
      boardRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Some synthetic environments don't support setPointerCapture
    }
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPromotion) return;

    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    // Right-click on desktop: cancel premove OR start tactical arrow/highlight
    if (e.pointerType === 'mouse' && e.button === 2) {
      e.preventDefault();
      if (premove && onSetPremove) {
        onSetPremove(null);
        setPremoveSelectedSq(null);
        return;
      }
      rightDragRef.current = {from: sq, color: getRightClickColor(e)};
      return;
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // Prevent browser gesture interference on touch devices
    if (e.pointerType === 'touch') {
      e.preventDefault();
    }

    // Clear right-click annotations on primary press
    if (userArrows.length > 0) setUserArrows([]);
    if (Object.keys(userHighlights).length > 0) setUserHighlights({});

    // Direct square-click mode (Vision / Coordinates trainer)
    if (onSquareClick) {
      onSquareClick(sq);
      return;
    }

    const piece = chess.get(sq as Square);

    // Premove flow when waiting for opponent
    if (premoveEnabled && onSetPremove && allowedColor !== 'both' && chess.turn() !== allowedColor) {
      if (premoveSelectedSq) {
        if (premoveSelectedSq === sq) {
          setPremoveSelectedSq(null);
          onSetPremove(null);
          return;
        }
        if (piece && piece.color === allowedColor) {
          setPremoveSelectedSq(sq);
          startCapturedDrag(
            e,
            sq,
            {type: piece.type as PieceType, color: piece.color as PieceColor},
            true,
            false
          );
          return;
        }
        onSetPremove({from: premoveSelectedSq, to: sq});
        setPremoveSelectedSq(null);
        return;
      }

      if (piece && canPremoveColor(piece.color as PieceColor)) {
        setPremoveSelectedSq(sq);
        startCapturedDrag(
          e,
          sq,
          {type: piece.type as PieceType, color: piece.color as PieceColor},
          true,
          false
        );
      } else if (premove) {
        onSetPremove(null);
      }
      return;
    }

    if (!interactive) return;

    // Tap-to-move when a piece is already selected and user taps a legal target square
    if (selectedSq && legalTargets.has(sq)) {
      attemptMove(selectedSq, sq);
      return;
    }

    if (piece && canInteractWithColor(piece.color as PieceColor)) {
      const already = selectedSq === sq;
      setSelectedSq(sq);
      startCapturedDrag(
        e,
        sq,
        {type: piece.type as PieceType, color: piece.color as PieceColor},
        false,
        already
      );
    } else {
      setSelectedSq(null);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;

    const nx = e.clientX - rect.left;
    const ny = e.clientY - rect.top;

    // Measure distance strictly from the initial press point (fixes slow-finger mobile drop bugs!)
    if (!active.moved) {
      const distFromStart = Math.hypot(nx - active.startX, ny - active.startY);
      if (distFromStart < 6) return;
      active.moved = true;
    }

    const isTouch = active.pointerType === 'touch';
    // Slight upward offset on touch so the user's thumb doesn't hide the target square
    const targetClientY = isTouch ? e.clientY - 14 : e.clientY;
    const hoveredSq = getSquareFromPoint(e.clientX, targetClientY);

    setDragVisual({
      from: active.from,
      piece: active.piece,
      x: nx,
      y: ny,
      isTouch,
      hoveredSq,
    });
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    // Handle desktop right-click release
    if (e.pointerType === 'mouse' && e.button === 2 && rightDragRef.current) {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      const {from, color} = rightDragRef.current;
      rightDragRef.current = null;
      if (sq) {
        if (from === sq) {
          setUserHighlights((prev) => {
            const next = {...prev};
            if (next[sq] === color) delete next[sq];
            else next[sq] = color;
            return next;
          });
        } else {
          setUserArrows((prev) => {
            const existsIdx = prev.findIndex((a) => a.from === from && a.to === sq);
            if (existsIdx >= 0) return prev.filter((_, i) => i !== existsIdx);
            return [...prev, {from, to: sq, color}];
          });
        }
      }
      return;
    }

    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    dragRef.current = null;

    try {
      if (boardRef.current?.hasPointerCapture(e.pointerId)) {
        boardRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    setDragVisual(null);

    if (cancelled) return;

    const isTouch = active.pointerType === 'touch';
    const targetClientY = isTouch && active.moved ? e.clientY - 14 : e.clientY;
    const targetSq = getSquareFromPoint(e.clientX, targetClientY);

    if (active.moved) {
      if (targetSq && targetSq !== active.from) {
        if (active.isPremove) {
          onSetPremove?.({from: active.from, to: targetSq});
          setPremoveSelectedSq(null);
        } else {
          attemptMove(active.from, targetSq);
        }
      }
    } else if (active.wasAlreadySelected && !active.isPremove) {
      // Second crisp tap on the same already-selected piece deselects it
      setSelectedSq(null);
    }
  };

  const rows = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const cols = orientation === 'w' ? FILES : [...FILES].reverse();

  const arrowColor = (kind: BoardArrow['kind']) => {
    switch (kind) {
      case 'opportunity':
        return 'var(--arrow-opportunity)';
      case 'theory':
        return 'var(--arrow-theory)';
      case 'risk':
        return 'var(--arrow-risk)';
      case 'played':
        return 'var(--arrow-warning)';
    }
  };

  const slideDelta = useMemo(() => {
    if (!animationsEnabled || !lastMove) return null;
    const fromGrid = squareToGrid(lastMove.from, orientation);
    const toGrid = squareToGrid(lastMove.to, orientation);
    return {
      dx: `${(fromGrid.col - toGrid.col) * 116}%`,
      dy: `${(fromGrid.row - toGrid.row) * 116}%`,
    };
  }, [animationsEnabled, lastMove, orientation]);

  const renderSvgArrow = (
    key: string,
    from: string,
    to: string,
    stroke: string,
    markerId: string,
    dashed = false,
    opacity = 0.86
  ) => {
    const p1 = squareToPercent(from, orientation);
    const p2 = squareToPercent(to, orientation);

    if (isKnightJump(from, to)) {
      const df = Math.abs(p2.x - p1.x);
      const dy = Math.abs(p2.y - p1.y);
      const corner = df > dy ? {x: p2.x, y: p1.y} : {x: p1.x, y: p2.y};
      const segDx = p2.x - corner.x;
      const segDy = p2.y - corner.y;
      const segLen = Math.hypot(segDx, segDy) || 1;
      const ex = p2.x - (segDx / segLen) * 3.1;
      const ey = p2.y - (segDy / segLen) * 3.1;
      return (
        <polyline
          key={key}
          points={`${p1.x},${p1.y} ${corner.x},${corner.y} ${ex},${ey}`}
          fill="none"
          stroke={stroke}
          strokeWidth="2.35"
          strokeOpacity={opacity}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={dashed ? '3.2 1.8' : undefined}
          markerEnd={`url(#${markerId})`}
        />
      );
    }

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const sx = p1.x + ux * 2.5;
    const sy = p1.y + uy * 2.5;
    const ex = p2.x - ux * 3.1;
    const ey = p2.y - uy * 3.1;

    return (
      <line
        key={key}
        x1={sx}
        y1={sy}
        x2={ex}
        y2={ey}
        stroke={stroke}
        strokeWidth={dashed ? '2.1' : '2.35'}
        strokeOpacity={opacity}
        strokeLinecap="round"
        strokeDasharray={dashed ? '3.2 1.8' : undefined}
        markerEnd={`url(#${markerId})`}
      />
    );
  };

  const uniqueUserColors = useMemo(
    () => Array.from(new Set(userArrows.map((a) => a.color))),
    [userArrows]
  );

  return (
    <div
      ref={boardRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handleBoardPointerDown}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      className="chess-board-surface relative aspect-square w-full touch-none select-none overflow-hidden rounded-xl border border-[var(--border-strong)] shadow-xl"
      role="grid"
      aria-label="Échiquier interactif"
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {rows.map((rank, rIdx) =>
          cols.map((file, cIdx) => {
            const sq = `${file}${rank}`;
            const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
            const piece = chess.get(sq as Square);
            const isSelected = selectedSq === sq || premoveSelectedSq === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isPremoveSq = premove && (premove.from === sq || premove.to === sq);
            const isCheckSq = checkedKingSquare === sq;
            const isHintSq = highlightSquare === sq;
            const isTarget = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isBeingDragged = dragVisual?.from === sq;
            const isDragHover = dragVisual?.hoveredSq === sq && sq !== dragVisual.from;
            const userHl = userHighlights[sq];
            const isArriving = Boolean(animationsEnabled && lastMove && lastMove.to === sq && slideDelta);
            const badgeOnSq =
              moveBadge && moveBadge.square === sq ? MOVE_BADGE_META[moveBadge.classification] : null;
            const sqFb = squareFeedback && squareFeedback.square === sq ? squareFeedback.kind : null;

            const bgStyle: React.CSSProperties = {
              backgroundColor: isLast
                ? isLight
                  ? 'var(--board-last-light)'
                  : 'var(--board-last-dark)'
                : isLight
                  ? 'var(--board-light)'
                  : 'var(--board-dark)',
            };

            return (
              <div
                key={sq}
                style={bgStyle}
                className={`relative flex items-center justify-center ${
                  interactive || premoveEnabled || onSquareClick ? 'cursor-pointer' : 'cursor-default'
                }`}
                role="gridcell"
                aria-label={`Case ${sq}${piece ? ` ${piece.color === 'w' ? 'Blanc' : 'Noir'} ${piece.type}` : ''}`}
              >
                {/* Premove Crimson Tint */}
                {isPremoveSq && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{backgroundColor: 'rgba(239, 68, 68, 0.48)'}}
                  />
                )}

                {/* User Right-Click Highlight */}
                {userHl && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{backgroundColor: `${userHl}77`}}
                  />
                )}

                {/* Vision / Coordinates Feedback Highlight */}
                {sqFb && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor:
                        sqFb === 'correct' ? 'rgba(129, 182, 76, 0.65)' : 'rgba(224, 82, 82, 0.65)',
                    }}
                  />
                )}

                {/* Selected square tint */}
                {isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{backgroundColor: 'var(--board-select)'}}
                  />
                )}

                {/* Crisp hover drop target ring during drag */}
                {isDragHover && (
                  <div
                    className="pointer-events-none absolute inset-0 z-15 border-[3px]"
                    style={{
                      borderColor: isTarget ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.45)',
                      backgroundColor: isTarget ? 'rgba(255, 255, 255, 0.16)' : undefined,
                    }}
                  />
                )}

                {/* Hint highlight ring */}
                {isHintSq && (
                  <div
                    className="pointer-events-none absolute inset-0.5 rounded-sm border-2"
                    style={{borderColor: 'var(--arrow-opportunity)'}}
                  />
                )}

                {/* King in check crimson radial glow */}
                {isCheckSq && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(239,68,68,0.28) 68%, transparent 100%)',
                    }}
                  />
                )}

                {/* Coordinates */}
                {showCoordinates && cIdx === 0 && (
                  <span
                    className="pointer-events-none absolute top-0.5 left-1 font-mono-num text-[9px] font-bold leading-none sm:text-[10px]"
                    style={{color: isLight ? 'var(--board-coord-light)' : 'var(--board-coord-dark)'}}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="pointer-events-none absolute right-1 bottom-0.5 font-mono-num text-[9px] font-bold leading-none sm:text-[10px]"
                    style={{color: isLight ? 'var(--board-coord-light)' : 'var(--board-coord-dark)'}}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move target affordance */}
                {isTarget && !isCaptureTarget && (
                  <div className="pointer-events-none h-[28%] w-[28%] rounded-full bg-black/28" />
                )}
                {isTarget && isCaptureTarget && (
                  <div className="pointer-events-none absolute inset-1 rounded-full border-[4px] border-black/32 sm:border-[5px]" />
                )}

                {/* Chess Piece */}
                {piece && !isBeingDragged && (
                  <div
                    key={isArriving ? `${fen}-${sq}` : sq}
                    className={`pointer-events-none relative z-10 h-[86%] w-[86%] ${isArriving ? 'piece-slide-anim' : ''}`}
                    style={
                      isArriving && slideDelta
                        ? ({
                            '--slide-dx': slideDelta.dx,
                            '--slide-dy': slideDelta.dy,
                          } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <ChessPieceSvg type={piece.type as PieceType} color={piece.color as PieceColor} />
                  </div>
                )}

                {/* Harmonized On-Board Corner Move Classification Badge */}
                {badgeOnSq && (
                  <div
                    className="pointer-events-none absolute -top-1 -right-1 z-25 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white font-display text-[9px] font-extrabold leading-none shadow-md sm:h-6 sm:w-6 sm:text-[10px]"
                    style={{backgroundColor: badgeOnSq.bg, color: badgeOnSq.fg}}
                    title={badgeOnSq.label}
                  >
                    {badgeOnSq.symbol}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Arrows Layer */}
      {(arrows.length > 0 || userArrows.length > 0) && (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            {(['opportunity', 'theory', 'risk', 'played'] as const).map((kind) => (
              <marker
                key={kind}
                id={`arrow-head-${kind}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.7"
                refY="2.1"
                orient="auto"
              >
                <polygon points="0 0, 4.2 2.1, 0 4.2" fill={arrowColor(kind)} />
              </marker>
            ))}
            {uniqueUserColors.map((col, idx) => (
              <marker
                key={col}
                id={`user-arrow-${idx}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.7"
                refY="2.1"
                orient="auto"
              >
                <polygon points="0 0, 4.2 2.1, 0 4.2" fill={col} />
              </marker>
            ))}
          </defs>

          {arrows.map((arrow, idx) =>
            renderSvgArrow(
              `coach-${arrow.from}-${arrow.to}-${arrow.kind}-${idx}`,
              arrow.from,
              arrow.to,
              arrowColor(arrow.kind),
              `arrow-head-${arrow.kind}`,
              arrow.kind === 'risk',
              arrow.kind === 'played' ? 0.68 : 0.88
            )
          )}

          {userArrows.map((ua, idx) => {
            const colorIdx = uniqueUserColors.indexOf(ua.color);
            return renderSvgArrow(
              `user-${ua.from}-${ua.to}-${idx}`,
              ua.from,
              ua.to,
              ua.color,
              `user-arrow-${colorIdx}`,
              false,
              0.82
            );
          })}
        </svg>
      )}

      {/* Dragging piece floating preview (lifted cleanly above thumb on touch devices!) */}
      {dragVisual && (
        <div
          className="pointer-events-none absolute z-30 h-[14.5%] w-[14.5%] -translate-x-1/2 -translate-y-1/2 scale-115 drop-shadow-xl"
          style={{
            left: dragVisual.x,
            top: dragVisual.isTouch ? dragVisual.y - 36 : dragVisual.y,
          }}
        >
          <ChessPieceSvg type={dragVisual.piece.type} color={dragVisual.piece.color} />
        </div>
      )}

      {/* Pawn Promotion Picker Overlay */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl">
            <p className="mb-3 text-center text-sm font-semibold text-[var(--text-primary)]">
              Choisir la promotion
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                    setPendingPromotion(null);
                    setSelectedSq(null);
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] transition-fast"
                  aria-label={`Promouvoir en ${promo}`}
                >
                  <ChessPieceSvg type={promo} color={pendingPromotion.color} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full rounded-lg py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
