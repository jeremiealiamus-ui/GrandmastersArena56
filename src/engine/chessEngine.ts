import {Chess, type Move, type PieceSymbol} from 'chess.js';
import type {
  BoardArrow,
  BotEngineConfig,
  GameAnalysis,
  KeyMoment,
  MoveClassification,
  PieceColor,
  RecordedMove,
  RepertoireLine,
  RiskOpportunityReport,
} from '../types/chess';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (index 0 = a8, index 63 = h1)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 12, 20, 32, 32, 20, 12, 12,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -22, -22, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 5, 16, 22, 22, 16, 5, -30,
  -30, 0, 16, 22, 22, 16, 0, -30,
  -30, 5, 12, 16, 16, 12, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 12, 12, 6, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  6, 12, 12, 12, 12, 12, 12, 6,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 6, 6, 0, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 10, 0, 0, 10, 32, 20,
];

const PST_KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const DEFAULT_CONFIG: BotEngineConfig = {
  depth: 3,
  randomnessCp: 0,
  blunderRate: 0,
  aggression: 1,
  positional: 1,
  endgameFocus: 1,
  mobilityWeight: 1,
};

// Compact opening book keyed by first 4 FEN fields (board turn castling ep)
const OPENING_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['d7d5', 'g8f6', 'e7e6'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'f1c4', 'f2f4'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['b8c6', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['f1c4', 'f1b5', 'd2d4'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['f8c5', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['a7a6', 'g8f6'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'b1c3', 'c2c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['d7d6', 'b8c6', 'e7e6'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c2c4', 'c1f4', 'g1f3'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['e7e6', 'c7c6', 'd5c4'],
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['d2d4', 'd2d3'],
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['d2d4', 'b1c3'],
};

function fenKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function mirrorIndex(idx: number): number {
  const row = Math.floor(idx / 8);
  const col = idx % 8;
  return (7 - row) * 8 + col;
}

export function evaluateBoard(chess: Chess, cfg: BotEngineConfig = DEFAULT_CONFIG): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let whiteMaterial = 0;
  let blackMaterial = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let score = 0;

  // First pass: material to estimate phase (0 = opening/middlegame, 1 = endgame)
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.type === 'k') continue;
      const val = PIECE_VALUES[sq.type];
      if (sq.color === 'w') {
        whiteMaterial += val;
        if (sq.type === 'b') whiteBishops++;
      } else {
        blackMaterial += val;
        if (sq.type === 'b') blackBishops++;
      }
    }
  }

  const totalNonKing = whiteMaterial + blackMaterial;
  const endgameRatio = Math.max(0, Math.min(1, 1 - (totalNonKing - 1600) / 5600));

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const idx = r * 8 + c;
      const pstIdx = sq.color === 'w' ? idx : mirrorIndex(idx);
      let pieceScore = PIECE_VALUES[sq.type];
      let pst = 0;

      switch (sq.type) {
        case 'p':
          pst = PST_PAWN[pstIdx];
          if (endgameRatio > 0.45) {
            const rankProgress = sq.color === 'w' ? 6 - r : r - 1;
            pst += rankProgress * 6 * cfg.endgameFocus;
          }
          break;
        case 'n':
          pst = PST_KNIGHT[pstIdx];
          break;
        case 'b':
          pst = PST_BISHOP[pstIdx];
          break;
        case 'r':
          pst = PST_ROOK[pstIdx];
          break;
        case 'q':
          pst = PST_QUEEN[pstIdx];
          break;
        case 'k':
          pst = PST_KING_MID[pstIdx] * (1 - endgameRatio) + PST_KING_END[pstIdx] * endgameRatio;
          break;
      }

      // Apply personality weights subtly
      const posScale = cfg.positional;
      let bonus = pst * posScale;

      // Aggression favors advancing pieces toward opponent's half
      if (cfg.aggression > 1.05 && sq.type !== 'k' && sq.type !== 'p') {
        const forward = sq.color === 'w' ? (7 - r) : r;
        bonus += forward * 2.5 * (cfg.aggression - 1);
      }

      pieceScore += bonus;
      score += sq.color === 'w' ? pieceScore : -pieceScore;
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 28 * cfg.positional;
  if (blackBishops >= 2) score -= 28 * cfg.positional;

  // Endgame simplification bias when ahead
  if (cfg.endgameFocus > 1.1 && Math.abs(whiteMaterial - blackMaterial) >= 150) {
    const tradeBonus = (1 - totalNonKing / 7800) * 30 * (cfg.endgameFocus - 1);
    score += whiteMaterial > blackMaterial ? tradeBonus : -tradeBonus;
  }

  return Math.round(score);
}

function scoreMoveOrdering(m: Move): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece] + 5000;
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion] + 4000;
  }
  if (m.san.includes('+')) s += 350;
  if (m.san === 'O-O' || m.san === 'O-O-O') s += 200;
  // Center squares bonus
  if (['d4', 'd5', 'e4', 'e5'].includes(m.to)) s += 80;
  return s;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  qDepth: number,
  cfg: BotEngineConfig
): number {
  const turnSign = chess.turn() === 'w' ? 1 : -1;
  const standPat = evaluateBoard(chess, cfg) * turnSign;

  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const captures = chess
    .moves({verbose: true})
    .filter((m) => Boolean(m.captured || m.promotion))
    .sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  for (const move of captures) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1, cfg);
    chess.undo();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

interface TTEntry {
  depth: number;
  score: number;
  flag: 'EXACT' | 'LOWER' | 'UPPER';
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  cfg: BotEngineConfig,
  tt: Map<string, TTEntry>,
  nodeCounter: {count: number; maxNodes: number}
): number {
  nodeCounter.count++;

  if (chess.isCheckmate()) {
    return -90000 - depth * 100;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }
  if (depth <= 0 || nodeCounter.count > nodeCounter.maxNodes) {
    return quiescence(chess, alpha, beta, 2, cfg);
  }

  const key = fenKey(chess.fen());
  const cached = tt.get(key);
  const origAlpha = alpha;
  if (cached && cached.depth >= depth) {
    if (cached.flag === 'EXACT') return cached.score;
    if (cached.flag === 'LOWER') alpha = Math.max(alpha, cached.score);
    else if (cached.flag === 'UPPER') beta = Math.min(beta, cached.score);
    if (alpha >= beta) return cached.score;
  }

  const moves = chess.moves({verbose: true}).sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
  let bestScore = -Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = -negamax(chess, depth - 1, -beta, -alpha, cfg, tt, nodeCounter);
    chess.undo();

    if (score > bestScore) bestScore = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  let flag: TTEntry['flag'] = 'EXACT';
  if (bestScore <= origAlpha) flag = 'UPPER';
  else if (bestScore >= beta) flag = 'LOWER';
  if (tt.size < 12000) {
    tt.set(key, {depth, score: bestScore, flag});
  }

  return bestScore;
}

export function moveToUci(m: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return `${m.from}${m.to}${m.promotion || ''}`;
}

export function searchBestMove(
  fen: string,
  cfg: BotEngineConfig = DEFAULT_CONFIG,
  useBook = true
): {uci: string; san: string; evalCp: number} | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({verbose: true});
  if (legalMoves.length === 0) return null;

  // Check opening book for stronger/medium bots
  if (useBook && cfg.blunderRate < 0.2) {
    const bookMoves = OPENING_BOOK[fenKey(fen)];
    if (bookMoves && bookMoves.length > 0) {
      const validBook = bookMoves
        .map((uci) => legalMoves.find((m) => moveToUci(m) === uci))
        .filter((m): m is Move => Boolean(m));
      if (validBook.length > 0) {
        const picked = validBook[Math.floor(Math.random() * validBook.length)];
        chess.move(picked);
        const evalCp = evaluateBoard(chess, cfg);
        return {uci: moveToUci(picked), san: picked.san, evalCp};
      }
    }
  }

  // Deliberate human-like blunder chance for beginner bots
  if (cfg.blunderRate > 0 && Math.random() < cfg.blunderRate && legalMoves.length > 2) {
    const picked = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    chess.move(picked);
    const evalCp = evaluateBoard(chess, cfg);
    return {uci: moveToUci(picked), san: picked.san, evalCp};
  }

  const tt = new Map<string, TTEntry>();
  const maxNodes = cfg.depth >= 4 ? 14000 : cfg.depth === 3 ? 7500 : 2800;
  const nodeCounter = {count: 0, maxNodes};
  const ordered = legalMoves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  const scored: Array<{move: Move; score: number}> = [];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const move of ordered) {
    chess.move(move);
    const score = -negamax(chess, Math.max(0, cfg.depth - 1), -beta, -alpha, cfg, tt, nodeCounter);
    chess.undo();
    scored.push({move, score});
    if (score > alpha) alpha = score;
  }

  scored.sort((a, b) => b.score - a.score);

  // Add controlled randomness for human-like play on non-GM bots
  let chosen = scored[0];
  if (cfg.randomnessCp > 0 && scored.length > 1) {
    const topScore = scored[0].score;
    const candidates = scored.filter((item) => topScore - item.score <= cfg.randomnessCp);
    chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? scored[0];
  }

  const turnSign = chess.turn() === 'w' ? 1 : -1;
  const whiteEvalCp = Math.max(-2500, Math.min(2500, chosen.score * turnSign));

  return {
    uci: moveToUci(chosen.move),
    san: chosen.move.san,
    evalCp: whiteEvalCp,
  };
}

// Swap side to move in FEN safely (when not in check) to detect opponent's direct threat!
function detectOpponentThreat(fen: string): {uci: string; san: string; gainCp: number} | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheck() || chess.isGameOver()) return null;

    const parts = fen.split(' ');
    const oppColor = parts[1] === 'w' ? 'b' : 'w';
    const swappedFen = `${parts[0]} ${oppColor} ${parts[2]} - ${parts[4]} ${parts[5]}`;
    const oppChess = new Chess(swappedFen);
    // Validate legality (opponent cannot already capture king)
    const oppMoves = oppChess.moves({verbose: true});
    if (oppMoves.length === 0) return null;

    const baseEval = evaluateBoard(oppChess) * (oppColor === 'w' ? 1 : -1);
    let bestThreat: {move: Move; gain: number} | null = null;

    // Look at captures, checks, and promotions first
    const forcing = oppMoves.filter((m) => m.captured || m.promotion || m.san.includes('+'));
    const pool = forcing.length > 0 ? forcing : oppMoves.slice(0, 12);

    for (const m of pool) {
      oppChess.move(m);
      const afterEval = evaluateBoard(oppChess) * (oppColor === 'w' ? 1 : -1);
      oppChess.undo();
      const gain = afterEval - baseEval;
      if (!bestThreat || gain > bestThreat.gain) {
        bestThreat = {move: m, gain};
      }
    }

    if (bestThreat && (bestThreat.gain >= 85 || bestThreat.move.san.includes('#'))) {
      return {
        uci: moveToUci(bestThreat.move),
        san: bestThreat.move.san,
        gainCp: bestThreat.gain,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function classifyMoveByLoss(
  cpLoss: number,
  isBestMove: boolean,
  inTheory: boolean,
  swingGain: number,
  missedWin = false,
  wasCriticalSave = false
): MoveClassification {
  if (inTheory && cpLoss <= 35) return 'theory';
  if (isBestMove && swingGain >= 150) return 'brilliant';
  if (isBestMove && (wasCriticalSave || swingGain >= 75)) return 'great';
  if (isBestMove) return 'best';
  if (cpLoss <= 20) return 'excellent';
  if (cpLoss <= 55) return 'good';
  if (cpLoss <= 115) return 'inaccuracy';
  if (missedWin && cpLoss >= 150 && cpLoss <= 280) return 'miss';
  if (cpLoss <= 230) return 'mistake';
  return 'blunder';
}

export function buildLocalMoveComment(
  san: string,
  classification: MoveClassification,
  cpLoss: number,
  bestMoveSan: string | null,
  threatMoveSan: string | null,
  repertoire?: RepertoireLine | null
): string {
  switch (classification) {
    case 'brilliant':
      return `${san} est un coup brillant (!!) ! Une ressource tactique décisive qui renverse la position en votre faveur.`;
    case 'great':
      return `${san} est un super coup (!) ! C’était le coup critique à trouver pour conserver ou prendre l’avantage.`;
    case 'best':
      return `${san} est le meilleur coup de la position (★) selon le moteur. Précision maximale !`;
    case 'theory':
      return `${san} suit fidèlement les principes théoriques${repertoire ? ` de ${repertoire.name}` : ''}. Développement harmonieux et contrôle du centre.`;
    case 'excellent':
      return `${san} est un excellent coup, presque aussi fort que la première ligne moteur.${bestMoveSan && bestMoveSan !== san ? ` (${bestMoveSan} était une nuance proche.)` : ''}`;
    case 'good':
      return `${san} est un coup solide et jouable.${bestMoveSan && bestMoveSan !== san ? ` Une suite un peu plus active était ${bestMoveSan}.` : ''}`;
    case 'inaccuracy':
      return `${san} est une légère imprécision (-${Math.round(cpLoss / 10) / 10} pion).${bestMoveSan ? ` L’opportunité ${bestMoveSan} offrait davantage d’activité.` : ''}`;
    case 'miss':
      return `Occasion manquée avec ${san} !${bestMoveSan ? ` Vous pouviez punir l’adversaire avec ${bestMoveSan} (-${Math.round(cpLoss / 10) / 10} pions laissés sur l’échiquier).` : ''}`;
    case 'mistake':
      return `${san} est une erreur qui cède un avantage notable.${bestMoveSan ? ` Préférez ${bestMoveSan} pour garder l’initiative.` : ''}${threatMoveSan ? ` Attention à la menace adverse ${threatMoveSan}.` : ''}`;
    case 'blunder':
      return `${san} est une gaffe coûteuse (-${Math.round(cpLoss / 10) / 10} pions) !${bestMoveSan ? ` Il fallait absolument jouer ${bestMoveSan}.` : ''}${threatMoveSan ? ` Cela expose votre position à ${threatMoveSan}.` : ''}`;
  }
}

export function computeBestLine(
  fen: string,
  maxPlies = 4
): {uci: string[]; san: string[]} {
  const uci: string[] = [];
  const san: string[] = [];
  const fastCfg: BotEngineConfig = {
    ...DEFAULT_CONFIG,
    depth: 2,
    randomnessCp: 0,
    blunderRate: 0,
  };
  try {
    const sim = new Chess(fen);
    for (let i = 0; i < maxPlies; i++) {
      if (sim.isGameOver()) break;
      const best = searchBestMove(sim.fen(), fastCfg, false);
      if (!best) break;
      const mv = sim.move({
        from: best.uci.slice(0, 2),
        to: best.uci.slice(2, 4),
        promotion: (best.uci.slice(4, 5) || undefined) as 'q' | 'r' | 'b' | 'n' | undefined,
      });
      if (!mv) break;
      uci.push(best.uci);
      san.push(mv.san);
    }
  } catch {
    // Return partial line safely
  }
  return {uci, san};
}

export function computeGameRating(
  accuracy: number,
  referenceElo: number,
  opponentElo: number,
  outcomeScore: number // 1 win, 0.5 draw, 0 loss
): number {
  const anchor = (referenceElo + opponentElo) / 2;
  const accuracyDelta = (accuracy - 72) * 18;
  const outcomeDelta = (outcomeScore - 0.5) * 180;
  const raw = anchor + accuracyDelta + outcomeDelta;
  const rounded = Math.round(raw / 50) * 50;
  return Math.max(400, Math.min(2850, rounded));
}

export function analyzePositionForCoach(
  fen: string,
  playerColor: PieceColor,
  playedMovesSan: string[],
  repertoire?: RepertoireLine | null
): RiskOpportunityReport {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const best = searchBestMove(
    fen,
    {...DEFAULT_CONFIG, depth: 3, randomnessCp: 0, blunderRate: 0},
    true
  );
  const threat = detectOpponentThreat(fen);

  const arrows: BoardArrow[] = [];
  let theoryMoveSan: string | null = null;
  let theoryMoveUci: string | null = null;

  // Check if position aligns with selected repertoire line
  if (repertoire && playedMovesSan.length < repertoire.movesSan.length) {
    const matchesSoFar = playedMovesSan.every((m, idx) => m === repertoire.movesSan[idx]);
    if (matchesSoFar) {
      const nextTheorySan = repertoire.movesSan[playedMovesSan.length];
      const legal = chess.moves({verbose: true}).find((m) => m.san === nextTheorySan);
      if (legal) {
        theoryMoveSan = legal.san;
        theoryMoveUci = moveToUci(legal);
        arrows.push({
          from: legal.from,
          to: legal.to,
          kind: 'theory',
          label: `Théorie : ${legal.san}`,
        });
      }
    }
  }

  if (best) {
    const from = best.uci.slice(0, 2);
    const to = best.uci.slice(2, 4);
    if (!theoryMoveUci || theoryMoveUci !== best.uci) {
      arrows.push({
        from,
        to,
        kind: 'opportunity',
        label: `Opportunité : ${best.san}`,
      });
    }
  }

  if (threat) {
    arrows.push({
      from: threat.uci.slice(0, 2),
      to: threat.uci.slice(2, 4),
      kind: 'risk',
      label: `Risque : ${threat.san}`,
    });
  }

  const evalCp = best ? best.evalCp : evaluateBoard(chess);
  const playerAdvantage = playerColor === 'w' ? evalCp : -evalCp;

  // Contextual French pedagogical feedback
  let headline = 'Position équilibrée — cherchez un plan actif';
  if (chess.isCheck()) {
    headline = 'Roi en échec : priorité à la sécurité';
  } else if (theoryMoveSan) {
    headline = `Ligne théorique : ${theoryMoveSan} recommandé`;
  } else if (threat) {
    headline = `Vigilance : menace adverse ${threat.san}`;
  } else if (playerAdvantage > 180) {
    headline = 'Avantage net : convertissez votre initiative';
  } else if (playerAdvantage < -180) {
    headline = 'Position sous pression : consolidez la défense';
  }

  const principle =
    repertoire && repertoire.principles.length > 0
      ? repertoire.principles[playedMovesSan.length % repertoire.principles.length]
      : playedMovesSan.length < 12
        ? 'Développez vos pièces mineures vers le centre et mettez votre roi à l’abri par le roque.'
        : playedMovesSan.length < 30
          ? 'Coordonnez vos tours sur les colonnes ouvertes et ciblez les cases faibles adverses.'
          : 'Activez votre roi et poussez vos pions passés avec précision.';

  const opportunityNote = theoryMoveSan
    ? `Coup théorique clé : ${theoryMoveSan} (flèche bleue) respecte le plan de ${repertoire?.name}.`
    : best
      ? `Meilleure opportunité : ${best.san} (flèche verte) optimise l’activité de vos pièces.`
      : 'Maintenez la pression sur les cases centrales.';

  const riskNote = threat
    ? `Risque détecté : l’adversaire menace ${threat.san} (flèche rouge). Parez-le ou contre-attaquez !`
    : 'Aucune menace tactique immédiate détectée ; vérifiez toutefois vos pièces non défendues.';

  const explanation =
    turn === playerColor
      ? `Évaluation : ${evalCp >= 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}. ${theoryMoveSan ? `Dans ${repertoire?.name}, ${theoryMoveSan} applique les bonnes manières théoriques.` : best ? `Le moteur recommande ${best.san} pour maximiser vos chances.` : ''}`
      : `C’est au tour de l’adversaire. Observez la flèche rouge s’il prépare une menace directe.`;

  return {
    evalCp,
    bestMoveUci: best?.uci ?? null,
    bestMoveSan: best?.san ?? null,
    threatMoveUci: threat?.uci ?? null,
    threatMoveSan: threat?.san ?? null,
    hangingSquares: [],
    arrows,
    localAdvice: {
      headline,
      explanation,
      principle,
      opportunityNote,
      riskNote,
      inTheory: Boolean(theoryMoveSan),
    },
  };
}

function accuracyFromAvgLoss(avgCpLoss: number): number {
  const acc = 103.1668 * Math.exp(-0.0048 * avgCpLoss) - 3.1669;
  return Math.max(5, Math.min(99.5, Math.round(acc * 10) / 10));
}

function createEmptyCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    theory: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

export interface GameRatingContext {
  whiteElo?: number;
  blackElo?: number;
  whiteOutcome?: number; // 1, 0.5, 0
}

export function analyzeFullGame(
  moves: RecordedMove[],
  repertoire?: RepertoireLine | null,
  onProgress?: (pct: number) => void,
  ratingCtx?: GameRatingContext
): {moves: RecordedMove[]; analysis: GameAnalysis} {
  const analyzedMoves: RecordedMove[] = [];
  const counts = {
    white: createEmptyCounts(),
    black: createEmptyCounts(),
  };

  let whiteLossSum = 0;
  let whiteMovesCount = 0;
  let blackLossSum = 0;
  let blackMovesCount = 0;
  const keyMoments: KeyMoment[] = [];

  const fastCfg: BotEngineConfig = {
    ...DEFAULT_CONFIG,
    depth: 2,
    randomnessCp: 0,
    blunderRate: 0,
  };

  let prevEvalCp = 15;
  let prevWasError = false;

  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    const bestBefore = searchBestMove(mv.fenBefore, fastCfg, i < 6);
    const chessAfter = new Chess(mv.fenAfter);
    const bestAfter = chessAfter.isGameOver()
      ? null
      : searchBestMove(mv.fenAfter, fastCfg, false);

    const evalBefore = bestBefore ? bestBefore.evalCp : prevEvalCp;
    const evalAfter = chessAfter.isCheckmate()
      ? mv.color === 'w'
        ? 2500
        : -2500
      : chessAfter.isDraw()
        ? 0
        : bestAfter
          ? bestAfter.evalCp
          : evaluateBoard(chessAfter);

    const sign = mv.color === 'w' ? 1 : -1;
    const bestScoreForMover = evalBefore * sign;
    const afterScoreForMover = evalAfter * sign;
    const cpLoss = Math.max(0, Math.round(bestScoreForMover - afterScoreForMover));
    const swingGain = Math.round(afterScoreForMover - prevEvalCp * sign);

    const isBest = Boolean(bestBefore && bestBefore.uci === mv.uci);
    const inBook =
      Boolean(OPENING_BOOK[fenKey(mv.fenBefore)]?.includes(mv.uci)) ||
      Boolean(repertoire && i < repertoire.movesSan.length && repertoire.movesSan[i] === mv.san);

    const missedWin = prevWasError && bestScoreForMover >= 150 && cpLoss >= 140;
    const wasCriticalSave = isBest && prevEvalCp * sign <= -120 && afterScoreForMover >= -40;

    const classification = classifyMoveByLoss(
      cpLoss,
      isBest,
      inBook,
      swingGain,
      missedWin,
      wasCriticalSave
    );
    const threatAfter = detectOpponentThreat(mv.fenAfter);

    // Precompute Show Moves continuation line for critical / suboptimal moves
    let bestLineUci: string[] | undefined;
    let bestLineSan: string[] | undefined;
    if (
      classification === 'brilliant' ||
      classification === 'great' ||
      classification === 'miss' ||
      classification === 'mistake' ||
      classification === 'blunder'
    ) {
      const line = computeBestLine(mv.fenBefore, 3);
      if (line.uci.length > 0) {
        bestLineUci = line.uci;
        bestLineSan = line.san;
      }
    }

    const localComment = buildLocalMoveComment(
      mv.san,
      classification,
      cpLoss,
      bestBefore?.san ?? null,
      threatAfter?.san ?? null,
      repertoire
    );

    if (mv.color === 'w') {
      counts.white[classification]++;
      whiteLossSum += Math.min(600, cpLoss);
      whiteMovesCount++;
    } else {
      counts.black[classification]++;
      blackLossSum += Math.min(600, cpLoss);
      blackMovesCount++;
    }

    const enriched: RecordedMove = {
      ...mv,
      evalCp: evalAfter,
      bestMoveUci: bestBefore?.uci,
      bestMoveSan: bestBefore?.san,
      bestLineUci,
      bestLineSan,
      threatMoveUci: threatAfter?.uci,
      threatMoveSan: threatAfter?.san,
      classification,
      cpLoss,
      localComment,
    };
    analyzedMoves.push(enriched);

    // Extract Key Moments automatically
    const evalSwing = Math.abs(evalAfter - evalBefore);
    if (classification === 'brilliant' || classification === 'great') {
      keyMoments.push({
        ply: mv.ply,
        san: mv.san,
        color: mv.color,
        type: 'brilliant',
        title: `${classification === 'brilliant' ? 'Coup brillant' : 'Super coup'} · ${mv.san}`,
        description: localComment,
        evalBefore,
        evalAfter,
        bestMoveSan: bestBefore?.san,
      });
    } else if (classification === 'blunder') {
      keyMoments.push({
        ply: mv.ply,
        san: mv.san,
        color: mv.color,
        type: 'blunder',
        title: `Gaffe décisive · ${mv.san}`,
        description: localComment,
        evalBefore,
        evalAfter,
        bestMoveSan: bestBefore?.san,
      });
    } else if ((classification === 'miss' || classification === 'mistake') && bestBefore && bestBefore.uci !== mv.uci) {
      keyMoments.push({
        ply: mv.ply,
        san: mv.san,
        color: mv.color,
        type: 'missed_opportunity',
        title: `${classification === 'miss' ? 'Occasion manquée' : 'Erreur'} · ${bestBefore.san} était meilleur`,
        description: `Au lieu de ${mv.san}, ${bestBefore.san} offrait un net avantage (${Math.round(cpLoss / 10) / 10} pions d’écart).`,
        evalBefore,
        evalAfter,
        bestMoveSan: bestBefore.san,
      });
    } else if (evalSwing >= 240 && Math.sign(evalAfter) !== Math.sign(evalBefore)) {
      keyMoments.push({
        ply: mv.ply,
        san: mv.san,
        color: mv.color,
        type: 'turning_point',
        title: `Point de bascule · ${mv.san}`,
        description: `L’avantage change de camp après ${mv.san} (${(evalBefore / 100).toFixed(1)} → ${(evalAfter / 100).toFixed(1)}).`,
        evalBefore,
        evalAfter,
        bestMoveSan: bestBefore?.san,
      });
    }

    prevWasError = classification === 'blunder' || classification === 'mistake' || classification === 'miss';
    prevEvalCp = evalAfter;
    if (onProgress) {
      onProgress(Math.round(((i + 1) / Math.max(1, moves.length)) * 100));
    }
  }

  const whiteAccuracy = whiteMovesCount > 0 ? accuracyFromAvgLoss(whiteLossSum / whiteMovesCount) : 100;
  const blackAccuracy = blackMovesCount > 0 ? accuracyFromAvgLoss(blackLossSum / blackMovesCount) : 100;

  const wElo = ratingCtx?.whiteElo ?? 1100;
  const bElo = ratingCtx?.blackElo ?? 1100;
  const wOutcome = ratingCtx?.whiteOutcome ?? 0.5;
  const whiteGameRating = computeGameRating(whiteAccuracy, wElo, bElo, wOutcome);
  const blackGameRating = computeGameRating(blackAccuracy, bElo, wElo, 1 - wOutcome);

  return {
    moves: analyzedMoves,
    analysis: {
      whiteAccuracy,
      blackAccuracy,
      whiteGameRating,
      blackGameRating,
      counts,
      keyMoments: keyMoments.slice(0, 14),
      analyzedAt: Date.now(),
    },
  };
}
