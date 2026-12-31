import {Chess, type Move, type PieceSymbol} from 'chess.js';
import type {BotEngineConfig} from '../types/chess';
import type {StockfishLine} from './stockfishClient';

const PIECE_VALUE: Record<PieceSymbol, number> = {p: 100, n: 320, b: 330, r: 500, q: 900, k: 0};

function isQueenEarlyRaid(mv: Move, fullMoveNumber: number): boolean {
  if (mv.piece !== 'q' || fullMoveNumber > 10) return false;
  return mv.to === 'h5' || mv.to === 'f3' || mv.to === 'h4' || mv.to === 'f6' || mv.to === 'g4' || mv.to === 'g5' || mv.to === 'c4' || mv.to === 'c5';
}

function isKingShieldPawnPush(mv: Move): boolean {
  if (mv.piece !== 'p') return false;
  const f = mv.from[0];
  return f === 'f' || f === 'g' || f === 'h';
}

function isEdgePawnPush(mv: Move): boolean {
  if (mv.piece !== 'p') return false;
  return mv.from[0] === 'a' || mv.from[0] === 'h';
}

function countNonKingMaterial(chess: Chess): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type !== 'k') {
        total += PIECE_VALUE[cell.type];
      }
    }
  }
  return total;
}

/**
 * Selects a realistic human-like move from Stockfish MultiPV lines + legal moves
 * based on the bot's fine cognitive error profile (250–2400 Elo).
 */
export function selectHumanBotMove(
  fen: string,
  config: BotEngineConfig,
  sfLines: StockfishLine[]
): {uci: string; san: string; evalCp: number} | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({verbose: true});
  if (legalMoves.length === 0) return null;

  const side = chess.turn();
  const sign = side === 'w' ? 1 : -1;
  const fullMoveNumber = Number(fen.split(/\s+/)[5] || '1');
  const isEndgame = countNonKingMaterial(chess) <= 2400;

  // Map legal moves by UCI
  const moveByUci = new Map<string, Move>();
  for (const mv of legalMoves) {
    moveByUci.set(`${mv.from}${mv.to}${mv.promotion || ''}`, mv);
  }

  // Build scored candidates from Stockfish MultiPV lines
  interface Candidate {
    mv: Move;
    uci: string;
    sfScoreForSide: number;
    evalCpWhite: number;
    adjustedScore: number;
  }

  const candidates: Candidate[] = [];
  for (const line of sfLines) {
    const uci = line.pvUci[0];
    if (!uci) continue;
    const mv = moveByUci.get(uci);
    if (!mv) continue;
    const sfScoreForSide = line.evalCp * sign;
    candidates.push({
      mv,
      uci,
      sfScoreForSide,
      evalCpWhite: line.evalCp,
      adjustedScore: sfScoreForSide,
    });
  }

  if (candidates.length === 0) return null;

  // High Elo (Kronos GM / Viktor): always pick top Stockfish line cleanly
  if (config.randomnessCp === 0 && config.blunderRate === 0) {
    const top = candidates[0];
    return {uci: top.uci, san: top.mv.san, evalCp: top.evalCpWhite};
  }

  // Check for immediate checkmate in 1: even 450+ bots usually see mate in 1, 250–350 may miss sometimes
  const mateInOne = candidates.find((c) => c.mv.san.includes('#'));
  if (mateInOne && Math.random() > (config.hangPieceProb ?? 0) * 0.6) {
    return {uci: mateInOne.uci, san: mateInOne.mv.san, evalCp: mateInOne.evalCpWhite};
  }

  // Beginner / Low-Elo human cognitive blunder simulation (250–850 Elo):
  // Instead of pure random chaos, pick a plausible human-looking mistake (edge pawn,
  // impulsive move into attack, or tunnel-vision non-best move).
  const hangProb = config.hangPieceProb ?? 0;
  const tunnelProb = config.tunnelVisionProb ?? 0;

  if (hangProb > 0 && Math.random() < hangProb && legalMoves.length > 3) {
    const topUcis = new Set(candidates.slice(0, 2).map((c) => c.uci));
    // Prefer human-like mistakes: developing/pawn/queen moves that aren't the top 2 Stockfish moves
    const humanFlawed = legalMoves.filter((mv) => {
      const u = `${mv.from}${mv.to}${mv.promotion || ''}`;
      if (topUcis.has(u)) return false;
      if (mv.piece === 'k' && fullMoveNumber < 16 && mv.san !== 'O-O' && mv.san !== 'O-O-O') return false;
      return true;
    });

    if (humanFlawed.length > 0) {
      // Weight slightly toward edge pawns or aggressive forward moves for 250-450 bots
      const scored = humanFlawed.map((mv) => {
        let w = 1;
        if (isEdgePawnPush(mv) && hangProb > 0.25) w += 1.6;
        if (mv.captured && (config.greedyCaptureBias ?? 0) > 0.25) w += 1.8;
        if (isQueenEarlyRaid(mv, fullMoveNumber) && (config.earlyQueenBias ?? 0) > 0.2) w += 2.2;
        return {mv, w};
      });
      const totalW = scored.reduce((acc, s) => acc + s.w, 0);
      let roll = Math.random() * totalW;
      for (const item of scored) {
        roll -= item.w;
        if (roll <= 0) {
          const uci = `${item.mv.from}${item.mv.to}${item.mv.promotion || ''}`;
          return {uci, san: item.mv.san, evalCp: candidates[0].evalCpWhite};
        }
      }
    }
  }

  // Apply realistic stylistic & cognitive biases on Stockfish MultiPV candidates
  const baseNoise = config.randomnessCp + (isEndgame ? (config.endgameImprecision ?? 0) * 0.6 : 0);

  for (const c of candidates) {
    let bias = 0;

    // 1. Greedy capture bias (Enzo 750)
    if (c.mv.captured && (config.greedyCaptureBias ?? 0) > 0) {
      const capVal = PIECE_VALUE[c.mv.captured as PieceSymbol] || 100;
      bias += (config.greedyCaptureBias ?? 0) * Math.min(180, capVal * 0.45);
    }

    // 2. Early Queen raid bias (Inès 850 — Nelson-like)
    if (isQueenEarlyRaid(c.mv, fullMoveNumber) && (config.earlyQueenBias ?? 0) > 0) {
      bias += (config.earlyQueenBias ?? 0) * 210;
    }

    // 3. King safety neglect / impulsive wing pushes (Sam 650)
    if ((config.kingSafetyNeglect ?? 0) > 0) {
      if (isKingShieldPawnPush(c.mv) && fullMoveNumber <= 16) {
        bias += (config.kingSafetyNeglect ?? 0) * 95;
      }
      if (c.mv.san === 'O-O' || c.mv.san === 'O-O-O') {
        bias -= (config.kingSafetyNeglect ?? 0) * 80;
      }
    }

    // 4. Aggression / checks / forward pressure (Maya 950, Nadia 1700)
    if (config.aggression > 1.1 && (c.mv.san.includes('+') || c.mv.captured)) {
      bias += (config.aggression - 1) * 42;
    }

    // 5. Positional / castling preference (Sophie 1400, Thomas 1850)
    if (config.positional > 1.15 && (c.mv.san === 'O-O' || c.mv.san === 'O-O-O')) {
      bias += 24;
    }

    // 6. Tunnel vision: penalize quiet defensive retreating moves slightly when tunnelProb is high
    if (tunnelProb > 0.15 && !c.mv.captured && !c.mv.san.includes('+')) {
      bias += (Math.random() - 0.5) * tunnelProb * 160;
    }

    // 7. Calibrated Gaussian-like noise
    const jitter = ((Math.random() + Math.random()) / 2 - 0.5) * 2 * baseNoise;
    c.adjustedScore = c.sfScoreForSide + bias + jitter;
  }

  candidates.sort((a, b) => b.adjustedScore - a.adjustedScore);

  // Occasionally slip down to 2nd–4th candidate according to blunderRate
  let chosen = candidates[0];
  if (config.blunderRate > 0 && candidates.length > 1 && Math.random() < config.blunderRate * 0.65) {
    const idx = Math.min(candidates.length - 1, 1 + Math.floor(Math.random() * Math.min(3, candidates.length - 1)));
    chosen = candidates[idx];
  }

  return {
    uci: chosen.uci,
    san: chosen.mv.san,
    evalCp: chosen.evalCpWhite,
  };
}
