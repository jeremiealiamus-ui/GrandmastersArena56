import {Chess} from 'chess.js';
import type {
  BotEngineConfig,
  GameAnalysis,
  KeyMoment,
  MoveClassification,
  PieceColor,
  PieceType,
  RecordedMove,
  RepertoireLine,
  RiskOpportunityReport,
} from '../types/chess';
import {
  analyzeFullGame,
  analyzePositionForCoach,
  computeBestLine,
  searchBestMove,
  type GameRatingContext,
} from './chessEngine';
import {selectHumanBotMove} from './humanBotSelector';
import {stockfishClient} from './stockfishClient';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (pct: number) => void;
}

const PIECE_VALUES: Record<string, number> = {p: 1, n: 3, b: 3, r: 5, q: 9, k: 0};

function uciLineToSan(startFen: string, uciLine: string[]): string[] {
  const sim = new Chess(startFen);
  const san: string[] = [];
  for (const uci of uciLine) {
    try {
      const mv = sim.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: (uci.slice(4, 5) || undefined) as PieceType | undefined,
      });
      if (!mv) break;
      san.push(mv.san);
    } catch {
      break;
    }
  }
  return san;
}

function uciToSanSingle(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  const list = uciLineToSan(fen, [uci]);
  return list[0] ?? null;
}

function materialBalanceForColor(fen: string, color: PieceColor): number {
  const c = new Chess(fen);
  let own = 0;
  let opp = 0;
  for (const row of c.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      if (cell.color === color) own += PIECE_VALUES[cell.type] ?? 0;
      else opp += PIECE_VALUES[cell.type] ?? 0;
    }
  }
  return own - opp;
}

function winChancePct(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function moveAccuracyFromWinDrop(winBefore: number, winAfter: number): number {
  const drop = Math.max(0, winBefore - winAfter);
  if (drop <= 0.5) return 100;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
}

function estimateGameRating(
  accuracy: number,
  ownElo: number,
  oppElo: number,
  outcome: 1 | 0.5 | 0
): number {
  const baseFromAcc = 220 + (accuracy / 100) * 2150;
  const perfElo = oppElo + (outcome === 1 ? 260 : outcome === 0 ? -240 : 0);
  const blended = Math.round((baseFromAcc * 0.65 + perfElo * 0.25 + ownElo * 0.1) / 25) * 25;
  return Math.max(200, Math.min(2850, blended));
}

/**
 * Harmonized classification thresholds shared identically by Live Move Badges
 * and Stockfish Post-Game Review.
 */
export function classifyMoveFromEval(params: {
  playedUci: string;
  bestMoveUci: string | null;
  evalBeforeForSide: number;
  evalAfterForSide: number;
  mateBeforeForSide: number | null;
  mateAfterForSide: number | null;
  cpLoss: number;
  inTheory: boolean;
  isSacrifice: boolean;
  ply: number;
  secondBestGapCp?: number;
}): MoveClassification {
  const {
    playedUci,
    bestMoveUci,
    evalBeforeForSide,
    evalAfterForSide,
    mateBeforeForSide,
    mateAfterForSide,
    cpLoss,
    inTheory,
    isSacrifice,
    ply,
    secondBestGapCp = 0,
  } = params;

  if (inTheory && cpLoss <= 35) return 'theory';

  // Missed forced mate or decisive winning opportunity -> Miss
  if (
    (mateBeforeForSide !== null && mateBeforeForSide > 0 && (mateAfterForSide === null || mateAfterForSide <= 0)) ||
    (evalBeforeForSide >= 280 && cpLoss >= 160 && evalAfterForSide >= -40)
  ) {
    return 'miss';
  }

  // Allowed forced mate when position wasn't lost -> Blunder
  if (mateAfterForSide !== null && mateAfterForSide < 0 && (mateBeforeForSide === null || mateBeforeForSide >= 0)) {
    return 'blunder';
  }

  const isBest = Boolean(bestMoveUci && playedUci === bestMoveUci);

  if (isBest && isSacrifice && evalAfterForSide >= -30 && ply >= 8) {
    return 'brilliant';
  }

  if (isBest && secondBestGapCp >= 165 && ply >= 6) {
    return 'great';
  }

  if (isBest || cpLoss <= 12) return 'best';
  if (cpLoss <= 32) return 'excellent';
  if (cpLoss <= 68) return 'good';
  if (cpLoss <= 125) return 'inaccuracy';
  if (cpLoss <= 235) return 'mistake';
  return 'blunder';
}

function buildLocalMoveComment(
  san: string,
  cls: MoveClassification,
  cpLoss: number,
  bestMoveSan: string | null,
  mateAfter: number | null
): string {
  if (mateAfter !== null) {
    const absM = Math.abs(mateAfter);
    if (cls === 'best' || cls === 'brilliant' || cls === 'great') {
      return `${san} mène à un mat forcé en ${absM} coup${absM > 1 ? 's' : ''} !`;
    }
    if (cls === 'blunder') {
      return `Gaffe critique : ${san} expose votre roi à un mat forcé en ${absM} coup${absM > 1 ? 's' : ''}.${bestMoveSan ? ` ${bestMoveSan} sauvait la position.` : ''}`;
    }
  }
  switch (cls) {
    case 'brilliant':
      return `Coup brillant ! ${san} sacrifie du matériel pour prendre un avantage décisif.`;
    case 'great':
      return `Super coup ! ${san} était le seul coup précis dans cette position critique.`;
    case 'theory':
      return `${san} suit la théorie principale de l’ouverture.`;
    case 'best':
      return `${san} est le meilleur coup recommandé par Stockfish.`;
    case 'excellent':
      return `${san} est un excellent coup très proche de la ligne optimale.`;
    case 'good':
      return `${san} est un coup solide${bestMoveSan && bestMoveSan !== san ? ` (${bestMoveSan} était légèrement plus précis)` : ''}.`;
    case 'inaccuracy':
      return `Imprécision (-${(cpLoss / 100).toFixed(1)}) : ${bestMoveSan ? `${bestMoveSan} gardait mieux l’initiative.` : 'un coup plus actif était disponible.'}`;
    case 'mistake':
      return `Erreur (-${(cpLoss / 100).toFixed(1)}) : ${san} cède un avantage important.${bestMoveSan ? ` Stockfish préférait ${bestMoveSan}.` : ''}`;
    case 'miss':
      return `Opportunité manquée : ${bestMoveSan ? `${bestMoveSan} permettait de prendre un avantage décisif.` : 'un gain tactique immédiat était disponible.'}`;
    case 'blunder':
      return `Gaffe (-${(cpLoss / 100).toFixed(1)}) : ${san} compromet fortement la position.${bestMoveSan ? ` Il fallait jouer ${bestMoveSan}.` : ''}`;
  }
}

class EngineWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingCall>();
  private seq = 0;

  private getWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./chessWorker.ts', import.meta.url), {type: 'module'});
        this.worker.onmessage = (
          event: MessageEvent<{id: string; type: string; payload?: unknown; pct?: number; error?: string}>
        ) => {
          const {id, type, payload, pct, error} = event.data;
          const entry = this.pending.get(id);
          if (!entry) return;
          if (type === 'progress' && typeof pct === 'number') {
            entry.onProgress?.(pct);
            return;
          }
          this.pending.delete(id);
          if (type === 'error') {
            entry.reject(new Error(error || 'Erreur moteur'));
          } else {
            entry.resolve(payload);
          }
        };
        this.worker.onerror = () => {
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
    return this.worker;
  }

  private call<T>(message: Record<string, unknown>, onProgress?: (pct: number) => void): Promise<T> {
    const worker = this.getWorker();
    if (!worker) {
      return Promise.reject(new Error('NO_WORKER'));
    }
    const id = `req_${++this.seq}_${Date.now()}`;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      worker.postMessage({id, ...message});
    });
  }

  public async getBestMove(
    fen: string,
    config: BotEngineConfig,
    useBook = true
  ): Promise<{uci: string; san: string; evalCp: number} | null> {
    // Prefer Stockfish WASM MultiPV + human cognitive error filtering in browser
    if (stockfishClient.isSupportedEnvironment()) {
      const sfDepth = config.stockfishDepth ?? Math.min(12, Math.max(5, config.depth * 3));
      const multiPv = config.multiPv ?? (config.randomnessCp > 120 ? 6 : config.randomnessCp > 30 ? 4 : 2);
      const movetimeMs = sfDepth >= 12 ? 320 : sfDepth >= 9 ? 200 : 110;
      const sf = await stockfishClient.analyzePosition(fen, {depth: sfDepth, multiPv, movetimeMs});
      if (sf && sf.lines.length > 0) {
        const picked = selectHumanBotMove(fen, config, sf.lines);
        if (picked) return picked;
      }
    }

    try {
      return await this.call({type: 'bestMove', fen, config, useBook});
    } catch {
      return searchBestMove(fen, config, useBook);
    }
  }

  public async getContinuationLine(
    fen: string,
    maxPlies = 5
  ): Promise<{uci: string[]; san: string[]}> {
    if (stockfishClient.isSupportedEnvironment()) {
      const sf = await stockfishClient.analyzePosition(fen, {depth: 11, multiPv: 1, movetimeMs: 220});
      if (sf && sf.pvUci.length > 0) {
        const uci = sf.pvUci.slice(0, maxPlies);
        const san = uciLineToSan(fen, uci);
        if (san.length > 0) return {uci: uci.slice(0, san.length), san};
      }
    }
    try {
      return await this.call({type: 'bestLine', fen, maxPlies});
    } catch {
      return computeBestLine(fen, maxPlies);
    }
  }

  public async analyzeCoachPosition(
    fen: string,
    playerColor: PieceColor,
    playedMovesSan: string[],
    repertoire?: RepertoireLine | null
  ): Promise<RiskOpportunityReport> {
    let report: RiskOpportunityReport;
    try {
      report = await this.call({
        type: 'coachPosition',
        fen,
        playerColor,
        playedMovesSan,
        repertoire,
      });
    } catch {
      report = analyzePositionForCoach(fen, playerColor, playedMovesSan, repertoire);
    }

    // Upgrade best move & eval with fast Stockfish WASM if available
    if (stockfishClient.isSupportedEnvironment()) {
      const sf = await stockfishClient.analyzePosition(fen, {depth: 9, multiPv: 1, movetimeMs: 120});
      if (sf && sf.bestMoveUci) {
        const bestSan = uciToSanSingle(fen, sf.bestMoveUci);
        report = {
          ...report,
          evalCp: sf.evalCp,
          bestMoveUci: sf.bestMoveUci,
          bestMoveSan: bestSan ?? report.bestMoveSan,
          arrows: report.arrows.map((a) =>
            a.kind === 'opportunity'
              ? {
                  ...a,
                  from: sf.bestMoveUci!.slice(0, 2),
                  to: sf.bestMoveUci!.slice(2, 4),
                  label: bestSan ? `Meilleur coup : ${bestSan}` : a.label,
                }
              : a
          ),
        };
      }
    }
    return report;
  }

  /**
   * Fast harmonized move classification for live on-board corner badges
   * (used ONLY in Bots, Computer, Coach & Repertoire modes — NEVER Competitive).
   */
  public async classifyLiveMove(params: {
    fenBefore: string;
    playedUci: string;
    fenAfter: string;
    color: PieceColor;
    ply: number;
    playedSanHistory: string[];
    repertoire?: RepertoireLine | null;
  }): Promise<MoveClassification | null> {
    const {fenBefore, playedUci, fenAfter, color, ply, playedSanHistory, repertoire} = params;
    const inTheory = Boolean(
      repertoire &&
        ply <= repertoire.movesSan.length &&
        playedSanHistory.every((s, idx) => s === repertoire.movesSan[idx])
    );

    if (inTheory) return 'theory';

    const sign = color === 'w' ? 1 : -1;

    if (stockfishClient.isSupportedEnvironment()) {
      const before = await stockfishClient.analyzePosition(fenBefore, {depth: 8, multiPv: 2, movetimeMs: 90});
      const after = await stockfishClient.analyzePosition(fenAfter, {depth: 8, multiPv: 1, movetimeMs: 85});
      if (before && after) {
        const evalBeforeSide = before.evalCp * sign;
        const evalAfterSide = after.evalCp * sign;
        const cpLoss = Math.max(0, Math.round(evalBeforeSide - evalAfterSide));
        const secondBestGapCp =
          before.lines.length >= 2
            ? Math.max(0, (before.lines[0].evalCp - before.lines[1].evalCp) * sign)
            : 0;
        const matBefore = materialBalanceForColor(fenBefore, color);
        const matAfter = materialBalanceForColor(fenAfter, color);
        const isSacrifice = matAfter < matBefore - 1;

        const cls = classifyMoveFromEval({
          playedUci,
          bestMoveUci: before.bestMoveUci,
          evalBeforeForSide: evalBeforeSide,
          evalAfterForSide: evalAfterSide,
          mateBeforeForSide: before.mate !== null ? before.mate * sign : null,
          mateAfterForSide: after.mate !== null ? after.mate * sign : null,
          cpLoss,
          inTheory: false,
          isSacrifice,
          ply,
          secondBestGapCp,
        });
        return cls;
      }
    }

    // Fallback to quick local TS evaluation
    try {
      const best = searchBestMove(fenBefore, {
        depth: 2,
        randomnessCp: 0,
        blunderRate: 0,
        aggression: 1,
        positional: 1,
        endgameFocus: 1,
        mobilityWeight: 1,
      }, false);
      const afterBest = searchBestMove(fenAfter, {
        depth: 2,
        randomnessCp: 0,
        blunderRate: 0,
        aggression: 1,
        positional: 1,
        endgameFocus: 1,
        mobilityWeight: 1,
      }, false);
      if (!best) return null;
      const beforeSide = best.evalCp * sign;
      const afterSide = (afterBest?.evalCp ?? best.evalCp) * sign;
      const cpLoss = Math.max(0, Math.round(beforeSide - afterSide));
      return classifyMoveFromEval({
        playedUci,
        bestMoveUci: best.uci,
        evalBeforeForSide: beforeSide,
        evalAfterForSide: afterSide,
        mateBeforeForSide: null,
        mateAfterForSide: null,
        cpLoss,
        inTheory: false,
        isSacrifice: false,
        ply,
      });
    } catch {
      return null;
    }
  }

  /**
   * Full objective post-game analysis powered by Stockfish 19 Lite WASM
   * (with automatic fallback to local TS engine if WASM is unavailable).
   */
  public async analyzeGame(
    moves: RecordedMove[],
    repertoire?: RepertoireLine | null,
    onProgress?: (pct: number) => void,
    ratingCtx?: GameRatingContext
  ): Promise<{moves: RecordedMove[]; analysis: GameAnalysis}> {
    if (moves.length > 0 && (await stockfishClient.ensureReady())) {
      try {
        return await this.analyzeGameWithStockfish(moves, repertoire, onProgress, ratingCtx);
      } catch {
        // Graceful fallback below
      }
    }

    try {
      const res = await this.call<{moves: RecordedMove[]; analysis: GameAnalysis}>(
        {type: 'analyzeGame', moves, repertoire, ratingCtx},
        onProgress
      );
      return {
        moves: res.moves,
        analysis: {...res.analysis, engineSource: 'local'},
      };
    } catch {
      const res = analyzeFullGame(moves, repertoire, onProgress, ratingCtx);
      return {
        moves: res.moves,
        analysis: {...res.analysis, engineSource: 'local'},
      };
    }
  }

  private async analyzeGameWithStockfish(
    moves: RecordedMove[],
    repertoire?: RepertoireLine | null,
    onProgress?: (pct: number) => void,
    ratingCtx?: GameRatingContext
  ): Promise<{moves: RecordedMove[]; analysis: GameAnalysis}> {
    const emptyCounts = (): Record<MoveClassification, number> => ({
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
    });

    const whiteCounts = emptyCounts();
    const blackCounts = emptyCounts();
    const whiteAccs: number[] = [];
    const blackAccs: number[] = [];
    const keyMoments: KeyMoment[] = [];
    const enrichedMoves: RecordedMove[] = [];

    // Analyze position before move 1 once, then reuse each fenAfter as next fenBefore!
    const depth = moves.length > 60 ? 9 : 10;
    const movetimeMs = moves.length > 60 ? 95 : 130;

    let prevEval = await stockfishClient.analyzePosition(moves[0].fenBefore, {
      depth,
      multiPv: 2,
      movetimeMs,
    });

    if (!prevEval) {
      throw new Error('Stockfish failed on initial position');
    }

    let inTheory = Boolean(repertoire);

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const sign = m.color === 'w' ? 1 : -1;

      const afterEval = await stockfishClient.analyzePosition(m.fenAfter, {
        depth,
        multiPv: i < moves.length - 1 ? 2 : 1,
        movetimeMs,
      });

      if (!afterEval) {
        throw new Error('Stockfish interrupted during analysis');
      }

      if (inTheory && repertoire) {
        if (i >= repertoire.movesSan.length || m.san !== repertoire.movesSan[i]) {
          inTheory = false;
        }
      }

      const evalBeforeCp = prevEval.evalCp;
      const evalAfterCp = afterEval.evalCp;
      const mateBefore = prevEval.mate;
      const mateAfter = afterEval.mate;

      const evalBeforeSide = evalBeforeCp * sign;
      const evalAfterSide = evalAfterCp * sign;
      const cpLoss = Math.max(0, Math.round(evalBeforeSide - evalAfterSide));
      const secondBestGapCp =
        prevEval.lines.length >= 2
          ? Math.max(0, (prevEval.lines[0].evalCp - prevEval.lines[1].evalCp) * sign)
          : 0;

      const matBefore = materialBalanceForColor(m.fenBefore, m.color);
      const matAfter = materialBalanceForColor(m.fenAfter, m.color);
      const isSacrifice = matAfter < matBefore - 1;

      const classification = classifyMoveFromEval({
        playedUci: m.uci,
        bestMoveUci: prevEval.bestMoveUci,
        evalBeforeForSide: evalBeforeSide,
        evalAfterForSide: evalAfterSide,
        mateBeforeForSide: mateBefore !== null ? mateBefore * sign : null,
        mateAfterForSide: mateAfter !== null ? mateAfter * sign : null,
        cpLoss,
        inTheory,
        isSacrifice,
        ply: m.ply,
        secondBestGapCp,
      });

      const bestMoveUci = prevEval.bestMoveUci ?? undefined;
      const bestLineUci = prevEval.pvUci.slice(0, 5);
      const bestLineSan = uciLineToSan(m.fenBefore, bestLineUci);
      const bestMoveSan = bestLineSan[0] ?? uciToSanSingle(m.fenBefore, bestMoveUci ?? null) ?? undefined;

      // Threat after the move (opponent's best reply from Stockfish)
      const threatMoveUci =
        cpLoss >= 90 && afterEval.bestMoveUci ? afterEval.bestMoveUci : undefined;
      const threatMoveSan = threatMoveUci
        ? (uciToSanSingle(m.fenAfter, threatMoveUci) ?? undefined)
        : undefined;

      const acc = moveAccuracyFromWinDrop(winChancePct(evalBeforeSide), winChancePct(evalAfterSide));
      if (m.color === 'w') {
        whiteCounts[classification]++;
        whiteAccs.push(acc);
      } else {
        blackCounts[classification]++;
        blackAccs.push(acc);
      }

      const localComment = buildLocalMoveComment(
        m.san,
        classification,
        cpLoss,
        bestMoveSan ?? null,
        mateAfter
      );

      enrichedMoves.push({
        ...m,
        evalBeforeCp,
        evalCp: evalAfterCp,
        mateBefore,
        mateAfter,
        bestMoveUci,
        bestMoveSan,
        bestLineUci: bestLineUci.length > 0 ? bestLineUci : undefined,
        bestLineSan: bestLineSan.length > 0 ? bestLineSan : undefined,
        threatMoveUci,
        threatMoveSan,
        classification,
        cpLoss,
        engineSource: 'stockfish',
        localComment,
      });

      // Extract high-impact key moments
      if (classification === 'brilliant' || classification === 'great') {
        keyMoments.push({
          ply: m.ply,
          san: m.san,
          color: m.color,
          type: 'brilliant',
          title: classification === 'brilliant' ? `Coup brillant (${m.san})` : `Super coup (${m.san})`,
          description: localComment,
          evalBefore: evalBeforeCp,
          evalAfter: evalAfterCp,
          bestMoveSan,
        });
      } else if (classification === 'blunder') {
        keyMoments.push({
          ply: m.ply,
          san: m.san,
          color: m.color,
          type: 'blunder',
          title: `Gaffe (${m.san})`,
          description: localComment,
          evalBefore: evalBeforeCp,
          evalAfter: evalAfterCp,
          bestMoveSan,
        });
      } else if (classification === 'miss') {
        keyMoments.push({
          ply: m.ply,
          san: m.san,
          color: m.color,
          type: 'missed_opportunity',
          title: `Opportunité manquée (${m.san})`,
          description: localComment,
          evalBefore: evalBeforeCp,
          evalAfter: evalAfterCp,
          bestMoveSan,
        });
      } else if (classification === 'mistake' && cpLoss >= 165) {
        keyMoments.push({
          ply: m.ply,
          san: m.san,
          color: m.color,
          type: 'turning_point',
          title: `Tournant (${m.san})`,
          description: localComment,
          evalBefore: evalBeforeCp,
          evalAfter: evalAfterCp,
          bestMoveSan,
        });
      }

      prevEval = afterEval;
      onProgress?.(Math.round(((i + 1) / moves.length) * 100));
    }

    const whiteAccuracy =
      whiteAccs.length > 0
        ? Math.round((whiteAccs.reduce((a, b) => a + b, 0) / whiteAccs.length) * 10) / 10
        : 0;
    const blackAccuracy =
      blackAccs.length > 0
        ? Math.round((blackAccs.reduce((a, b) => a + b, 0) / blackAccs.length) * 10) / 10
        : 0;

    const wElo = ratingCtx?.whiteElo ?? 800;
    const bElo = ratingCtx?.blackElo ?? 800;
    const wOut: 1 | 0.5 | 0 =
      ratingCtx?.whiteOutcome === 1 ? 1 : ratingCtx?.whiteOutcome === 0 ? 0 : 0.5;
    const bOut: 1 | 0.5 | 0 = wOut === 1 ? 0 : wOut === 0 ? 1 : 0.5;

    return {
      moves: enrichedMoves,
      analysis: {
        whiteAccuracy,
        blackAccuracy,
        whiteGameRating: estimateGameRating(whiteAccuracy, wElo, bElo, wOut),
        blackGameRating: estimateGameRating(blackAccuracy, bElo, wElo, bOut),
        engineSource: 'stockfish',
        counts: {white: whiteCounts, black: blackCounts},
        keyMoments: keyMoments.slice(0, 12),
        analyzedAt: Date.now(),
      },
    };
  }
}

export const engineClient = new EngineWorkerClient();
