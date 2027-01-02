import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Chess, type Move} from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  GraduationCap,
  Handshake,
  Lightbulb,
  List,
  Loader2,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveGameSnapshot,
  AppSettings,
  BoardArrow,
  BoardMoveBadge,
  BotProfile,
  CoachMoveFeedback,
  GameMode,
  MoveClassification,
  PieceColor,
  PieceType,
  Premove,
  RecordedMove,
  RepertoireLine,
  SavedGame,
  TimeControl,
} from '../types/chess';
import {engineClient} from '../engine/workerClient';
import {fetchCoachMoveExplanation} from '../services/coachApi';
import {computeEloChange, previewEloStakes} from '../utils/elo';
import {soundFX} from '../utils/sound';
import {saveActiveGame} from '../utils/storage';
import {useOnlineStatus} from '../hooks/usePWA';
import {CapturedPiecesBar} from './CapturedPiecesBar';
import {ChessBoard2D} from './ChessBoard2D';
import {CoachBubbleTop} from './CoachBubbleTop';
import {EvalBar} from './EvalBar';

interface GameArenaProps {
  mode: GameMode;
  playerName: string;
  playerColor: PieceColor;
  bot: BotProfile;
  timeControl: TimeControl;
  repertoire?: RepertoireLine | null;
  initialFen?: string;
  playerElo: number;
  competitiveGames: number;
  settings: AppSettings;
  resumeSnapshot?: ActiveGameSnapshot | null;
  onToggleSound: () => void;
  onGameCompleted: (game: SavedGame) => void;
  onOpenReview: (game: SavedGame) => void;
  onRematch: () => void;
  onExit: () => void;
}

const NOTABLE_LIVE_BADGES = new Set<MoveClassification>([
  'brilliant',
  'great',
  'best',
  'excellent',
  'theory',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 20000) {
    const secs = Math.floor(clamped / 1000);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  const totalSec = Math.ceil(clamped / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Computes a realistic human-like thinking delay for bots/computer so their clock ticks down naturally.
 */
function computeBotThinkDelayMs(
  timeControl: TimeControl,
  ply: number,
  chess: Chess,
  botTimeMs: number
): number {
  const legal = chess.moves({verbose: true});
  if (legal.length <= 1) {
    return 450 + Math.floor(Math.random() * 350);
  }
  if (ply === 0) {
    return 650 + Math.floor(Math.random() * 450);
  }

  const isBullet = timeControl.initialSec > 0 && timeControl.initialSec <= 120;
  const isBlitz = timeControl.initialSec > 120 && timeControl.initialSec <= 300;
  const hasTacticalTension =
    chess.inCheck() || legal.some((m) => Boolean(m.captured));

  let minMs = 1500;
  let maxMs = 4600;

  if (isBullet) {
    minMs = 450;
    maxMs = 1450;
  } else if (isBlitz) {
    minMs = 950;
    maxMs = 3100;
  } else if (ply <= 8) {
    minMs = 850;
    maxMs = 2100;
  } else if (hasTacticalTension) {
    minMs = 2100;
    maxMs = 5600;
  } else {
    minMs = 1450;
    maxMs = 4100;
  }

  if (!isBullet && ply > 8 && Math.random() < 0.18) {
    maxMs += isBlitz ? 1100 : 1800;
  }

  let delay = minMs + Math.floor(Math.random() * Math.max(200, maxMs - minMs));

  if (timeControl.initialSec > 0) {
    if (botTimeMs < 15000) {
      delay = Math.min(delay, 320 + Math.floor(Math.random() * 320));
    } else if (botTimeMs < 45000) {
      delay = Math.min(delay, 600 + Math.floor(Math.random() * 750));
    } else if (botTimeMs < 90000) {
      delay = Math.min(delay, 2200);
    }
  }

  return delay;
}

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  playerName,
  playerColor,
  bot,
  timeControl,
  repertoire = null,
  initialFen,
  playerElo,
  competitiveGames,
  settings,
  resumeSnapshot = null,
  onToggleSound,
  onGameCompleted,
  onOpenReview,
  onRematch,
  onExit,
}) => {
  const isCompetitive = mode === 'competitive';
  const isCoachMode = mode === 'coach' || mode === 'repertoire-coach';
  const isOnline = useOnlineStatus();

  const resolvedInitialFen = resumeSnapshot?.initialFen || initialFen || new Chess().fen();
  const [fen, setFen] = useState<string>(() => resumeSnapshot?.fen || resolvedInitialFen);
  const [moves, setMoves] = useState<RecordedMove[]>(() => resumeSnapshot?.moves || []);
  const [viewPly, setViewPly] = useState<number | null>(null); // null = live board
  const [orientation, setOrientation] = useState<PieceColor>(playerColor);
  const [whiteTimeMs, setWhiteTimeMs] = useState<number>(() =>
    resumeSnapshot ? resumeSnapshot.whiteTimeMs : timeControl.initialSec * 1000
  );
  const [blackTimeMs, setBlackTimeMs] = useState<number>(() =>
    resumeSnapshot ? resumeSnapshot.blackTimeMs : timeControl.initialSec * 1000
  );
  const [botThinking, setBotThinking] = useState(false);
  const [botQuote, setBotQuote] = useState<string>(bot.quotes.start);
  const [evalCp, setEvalCp] = useState<number>(15);
  // Coach mode toggleable during Bot matches (always locked OFF in Competition)
  const [coachActive, setCoachActive] = useState<boolean>(isCoachMode && !isCompetitive);
  // Arrows default ON in Coach mode, OFF in Bot mode, and strictly forbidden in Competition
  const [showArrows, setShowArrows] = useState<boolean>(isCoachMode && settings.showCoachArrows);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [liveMoveBadge, setLiveMoveBadge] = useState<BoardMoveBadge | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<CoachMoveFeedback | null>(null);
  const [loadingGeminiCoach, setLoadingGeminiCoach] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [coachDetailsOpen, setCoachDetailsOpen] = useState(false);
  const [movesDrawerOpen, setMovesDrawerOpen] = useState(false);
  const [optionsSheetOpen, setOptionsSheetOpen] = useState(false);
  const [finishedGame, setFinishedGame] = useState<SavedGame | null>(null);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [confirmResignOpen, setConfirmResignOpen] = useState(false);

  const botMoveTimerRef = useRef<number | null>(null);
  const gameFinishedRef = useRef<boolean>(false);
  const badgeReqSeqRef = useRef<number>(0);
  const lowTimeAlertRef = useRef<{w30: boolean; w10: boolean; b30: boolean; b10: boolean}>({
    w30: false,
    w10: false,
    b30: false,
    b10: false,
  });

  const stakes = useMemo(
    () => previewEloStakes(playerElo, bot.elo, competitiveGames),
    [playerElo, bot.elo, competitiveGames]
  );

  const liveChess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const displayedFen = useMemo(() => {
    if (viewPly === null) return fen;
    if (viewPly === 0) return resolvedInitialFen;
    return moves[viewPly - 1]?.fenAfter ?? fen;
  }, [viewPly, fen, moves, resolvedInitialFen]);

  const displayedChess = useMemo(() => {
    try {
      return new Chess(displayedFen);
    } catch {
      return new Chess();
    }
  }, [displayedFen]);

  const canPlayOnDisplayedBoard = useMemo(() => {
    if (finishedGame) return false;
    if (viewPly === null) {
      return !botThinking && liveChess.turn() === playerColor;
    }
    // Non-Competition: user can replay directly from any historical position where it is their turn!
    return !isCompetitive && displayedChess.turn() === playerColor;
  }, [finishedGame, viewPly, botThinking, liveChess, playerColor, isCompetitive, displayedChess]);

  const displayedLastMove = useMemo(() => {
    const idx = viewPly === null ? moves.length - 1 : viewPly - 1;
    if (idx < 0 || !moves[idx]) return null;
    return {from: moves[idx].from, to: moves[idx].to};
  }, [viewPly, moves]);

  const displayedLiveBadge = useMemo<BoardMoveBadge | null>(() => {
    if (isCompetitive || !settings.showLiveMoveBadges) return null;
    if (viewPly !== null) {
      const m = viewPly > 0 ? moves[viewPly - 1] : null;
      if (m?.classification && NOTABLE_LIVE_BADGES.has(m.classification)) {
        return {square: m.to, classification: m.classification};
      }
      return null;
    }
    return liveMoveBadge;
  }, [isCompetitive, settings.showLiveMoveBadges, viewPly, moves, liveMoveBadge]);

  // Persist active game snapshot offline whenever state updates
  useEffect(() => {
    if (finishedGame) {
      saveActiveGame(null);
      return;
    }
    if (moves.length > 0) {
      saveActiveGame({
        mode,
        playerColor,
        botId: bot.id,
        botSnapshot: bot,
        timeControl,
        whiteTimeMs,
        blackTimeMs,
        moves,
        fen,
        initialFen: resolvedInitialFen,
        repertoireId: repertoire?.id,
        savedAt: Date.now(),
      });
    }
  }, [moves, fen, finishedGame, mode, playerColor, bot, timeControl, whiteTimeMs, blackTimeMs, repertoire?.id, resolvedInitialFen]);

  // Finalize game helper
  const finalizeGame = useCallback(
    (result: 'win' | 'loss' | 'draw', termination: string, finalMoves: RecordedMove[], finalFenStr: string) => {
      if (gameFinishedRef.current) return;
      gameFinishedRef.current = true;
      if (botMoveTimerRef.current) window.clearTimeout(botMoveTimerRef.current);
      setBotThinking(false);

      // Build PGN cleanly
      const pgnChess = new Chess();
      pgnChess.setHeader('Event', isCompetitive ? 'Grandmaster Arena Compétition' : 'Grandmaster Arena');
      pgnChess.setHeader('Date', new Date().toISOString().slice(0, 10));
      pgnChess.setHeader('White', playerColor === 'w' ? 'Vous' : `${bot.name} (${bot.elo})`);
      pgnChess.setHeader('Black', playerColor === 'b' ? 'Vous' : `${bot.name} (${bot.elo})`);
      for (const m of finalMoves) {
        try {
          pgnChess.move(m.san);
        } catch {
          // Ignore
        }
      }

      let eloBefore: number | undefined;
      let eloAfter: number | undefined;
      let eloDelta: number | undefined;

      if (isCompetitive) {
        const calc = computeEloChange(playerElo, bot.elo, result, competitiveGames);
        eloBefore = playerElo;
        eloAfter = calc.newElo;
        eloDelta = calc.delta;
      }

      if (result === 'win') {
        soundFX.playVictory();
        setBotQuote(bot.quotes.loss);
      } else if (result === 'loss') {
        soundFX.playDefeat();
        setBotQuote(bot.quotes.win);
      } else {
        soundFX.playMove();
      }

      const saved: SavedGame = {
        id: `game_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
        mode,
        playerColor,
        opponentId: bot.id,
        opponentName: bot.name,
        opponentElo: bot.elo,
        timeControlLabel: timeControl.label,
        result,
        termination,
        eloBefore,
        eloAfter,
        eloDelta,
        repertoireId: repertoire?.id,
        repertoireName: repertoire?.name,
        pgn: pgnChess.pgn(),
        initialFen: resolvedInitialFen,
        finalFen: finalFenStr,
        moves: finalMoves,
      };

      saveActiveGame(null);
      setFinishedGame(saved);
      onGameCompleted(saved);
    },
    [
      isCompetitive,
      playerColor,
      bot,
      playerElo,
      competitiveGames,
      mode,
      timeControl.label,
      repertoire,
      onGameCompleted,
    ]
  );

  // Clock tick effect (100ms precision for tenths under 20s + low-time audio alert)
  // Pauses cleanly when inspecting/replaying history in non-Competition modes
  useEffect(() => {
    if (timeControl.initialSec === 0 || finishedGame || moves.length === 0) return;
    if (!isCompetitive && viewPly !== null) return;
    const turn = liveChess.turn();
    const interval = window.setInterval(() => {
      if (gameFinishedRef.current) return;
      if (turn === 'w') {
        setWhiteTimeMs((prev) => {
          const next = Math.max(0, prev - 100);
          if (playerColor === 'w') {
            if (next <= 30000 && !lowTimeAlertRef.current.w30) {
              lowTimeAlertRef.current.w30 = true;
              soundFX.playLowTime();
            } else if (next <= 10000 && !lowTimeAlertRef.current.w10) {
              lowTimeAlertRef.current.w10 = true;
              soundFX.playLowTime();
            }
          }
          if (next === 0) {
            finalizeGame(playerColor === 'w' ? 'loss' : 'win', 'Temps écoulé', moves, fen);
          }
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          const next = Math.max(0, prev - 100);
          if (playerColor === 'b') {
            if (next <= 30000 && !lowTimeAlertRef.current.b30) {
              lowTimeAlertRef.current.b30 = true;
              soundFX.playLowTime();
            } else if (next <= 10000 && !lowTimeAlertRef.current.b10) {
              lowTimeAlertRef.current.b10 = true;
              soundFX.playLowTime();
            }
          }
          if (next === 0) {
            finalizeGame(playerColor === 'b' ? 'loss' : 'win', 'Temps écoulé', moves, fen);
          }
          return next;
        });
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [timeControl.initialSec, finishedGame, isCompetitive, viewPly, moves, fen, liveChess, playerColor, finalizeGame]);

  // Run reactive position analysis when Coach mode OR visual arrows are active (never in Competition)
  const refreshCoachAnalysis = useCallback(
    async (targetFen: string, currentMoves: RecordedMove[]) => {
      if (isCompetitive || (!coachActive && !showArrows)) {
        setArrows([]);
        return;
      }
      const report = await engineClient.analyzeCoachPosition(
        targetFen,
        playerColor,
        currentMoves.map((m) => m.san),
        repertoire
      );
      setEvalCp(report.evalCp);
      if (showArrows) {
        setArrows(report.arrows);
      } else {
        setArrows([]);
      }
      if (coachActive) {
        setCoachFeedback({
          ...report.localAdvice,
          source: 'local',
          arrows: report.arrows,
        });
      }
    },
    [isCompetitive, coachActive, playerColor, repertoire, showArrows]
  );

  // Trigger reactive analysis when Coach or Arrows are ON (never in Competition)
  useEffect(() => {
    if (!isCompetitive && (coachActive || showArrows) && !finishedGame) {
      refreshCoachAnalysis(fen, moves);
    } else {
      setArrows([]);
    }
  }, [fen, moves.length, isCompetitive, coachActive, showArrows, finishedGame, refreshCoachAnalysis]);

  // Apply a move (either player or bot, optionally branching from a historical move array)
  const commitMove = useCallback(
    (chessInst: Chess, moveObj: Move, prevFen: string, baseMovesOverride?: RecordedMove[]) => {
      const baseMoves = baseMovesOverride ?? moves;
      const nextFen = chessInst.fen();
      const recorded: RecordedMove = {
        ply: baseMoves.length + 1,
        san: moveObj.san,
        uci: `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`,
        from: moveObj.from,
        to: moveObj.to,
        color: moveObj.color as PieceColor,
        fenBefore: prevFen,
        fenAfter: nextFen,
        timestampMs: Date.now(),
      };

      const nextMoves = [...baseMoves, recorded];

      // Add increment to side that just moved
      if (timeControl.incrementSec > 0) {
        if (moveObj.color === 'w') setWhiteTimeMs((t) => t + timeControl.incrementSec * 1000);
        else setBlackTimeMs((t) => t + timeControl.incrementSec * 1000);
      }

      // Play tactile sound
      if (chessInst.inCheck()) soundFX.playCheck();
      else if (moveObj.san === 'O-O' || moveObj.san === 'O-O-O') soundFX.playCastle();
      else if (moveObj.captured) soundFX.playCapture();
      else soundFX.playMove();

      // Update bot contextual dialogue
      if (moveObj.color !== playerColor) {
        if (chessInst.inCheck()) setBotQuote(bot.quotes.check);
        else if (moveObj.captured) setBotQuote(bot.quotes.capture);
      }

      setMoves(nextMoves);
      setFen(nextFen);
      setViewPly(null);
      setHintSquare(null);
      setHintArrow(null);
      setGeminiError(null);
      setLiveMoveBadge(null);

      // Harmonized live on-board corner badge in Bots / Coach / Lessons — NEVER in Competition
      if (!isCompetitive && settings.showLiveMoveBadges && !chessInst.isGameOver()) {
        const reqId = ++badgeReqSeqRef.current;
        const targetPly = recorded.ply;
        const targetSquare = recorded.to;
        engineClient
          .classifyLiveMove({
            fenBefore: prevFen,
            playedUci: recorded.uci,
            fenAfter: nextFen,
            color: recorded.color,
            ply: targetPly,
            playedSanHistory: nextMoves.map((m) => m.san),
            repertoire,
          })
          .then((cls) => {
            if (badgeReqSeqRef.current !== reqId || !cls) return;
            setMoves((cur) =>
              cur.map((item) => (item.ply === targetPly ? {...item, classification: cls} : item))
            );
            if (NOTABLE_LIVE_BADGES.has(cls)) {
              setLiveMoveBadge({square: targetSquare, classification: cls});
            }
          })
          .catch(() => {});
      }

      // Check game over conditions
      if (chessInst.isCheckmate()) {
        const winnerColor = moveObj.color;
        finalizeGame(
          winnerColor === playerColor ? 'win' : 'loss',
          'Échec et mat',
          nextMoves,
          nextFen
        );
      } else if (chessInst.isStalemate()) {
        finalizeGame('draw', 'Pat (nulle)', nextMoves, nextFen);
      } else if (chessInst.isThreefoldRepetition()) {
        finalizeGame('draw', 'Nulle par triple répétition', nextMoves, nextFen);
      } else if (chessInst.isInsufficientMaterial()) {
        finalizeGame('draw', 'Nulle · Matériel insuffisant', nextMoves, nextFen);
      } else if (chessInst.isDraw()) {
        finalizeGame('draw', 'Partie nulle (règle des 50 coups)', nextMoves, nextFen);
      }
    },
    [
      moves,
      timeControl.incrementSec,
      playerColor,
      bot.quotes,
      finalizeGame,
      isCompetitive,
      settings.showLiveMoveBadges,
      repertoire,
    ]
  );

  // Trigger bot turn automatically (paused if player stepped back in history in non-Competition modes)
  useEffect(() => {
    if (finishedGame || gameFinishedRef.current) return;
    if (!isCompetitive && viewPly !== null) return;
    const chess = new Chess(fen);
    if (chess.isGameOver()) return;
    if (chess.turn() === playerColor) return;

    setBotThinking(true);
    let cancelled = false;
    const startedAt = performance.now();
    const botRemainingMs = playerColor === 'w' ? blackTimeMs : whiteTimeMs;
    const targetThinkMs = computeBotThinkDelayMs(timeControl, moves.length, chess, botRemainingMs);

    const runBot = async () => {
      // In repertoire-coach mode, follow the repertoire line automatically while still in theory!
      let chosenUci: string | null = null;
      if (
        mode === 'repertoire-coach' &&
        repertoire &&
        moves.length < repertoire.movesSan.length
      ) {
        const allMatched = moves.every((m, idx) => m.san === repertoire.movesSan[idx]);
        if (allMatched) {
          const targetSan = repertoire.movesSan[moves.length];
          const legal = chess.moves({verbose: true}).find((m) => m.san === targetSan);
          if (legal) {
            chosenUci = `${legal.from}${legal.to}${legal.promotion || ''}`;
          }
        }
      }

      if (!chosenUci) {
        const res = await engineClient.getBestMove(fen, bot.config, true);
        if (res) {
          chosenUci = res.uci;
          if (!isCompetitive) setEvalCp(res.evalCp);
        }
      }

      if (cancelled || !chosenUci || gameFinishedRef.current) return;

      const elapsedMs = performance.now() - startedAt;
      const remainingDelay = Math.max(180, Math.round(targetThinkMs - elapsedMs));

      botMoveTimerRef.current = window.setTimeout(() => {
        if (cancelled || gameFinishedRef.current) return;
        const fresh = new Chess(fen);
        const mv = fresh.move({
          from: chosenUci!.slice(0, 2),
          to: chosenUci!.slice(2, 4),
          promotion: (chosenUci!.slice(4, 5) || undefined) as PieceType | undefined,
        });
        setBotThinking(false);
        if (mv) {
          commitMove(fresh, mv, fen);
        }
      }, remainingDelay);
    };

    runBot();
    return () => {
      cancelled = true;
      if (botMoveTimerRef.current) window.clearTimeout(botMoveTimerRef.current);
    };
  }, [fen, playerColor, finishedGame, viewPly, bot.config, mode, repertoire, moves, isCompetitive, timeControl, commitMove]);

  const handlePlayerMove = useCallback(
    (from: string, to: string, promotion?: PieceType) => {
      if (finishedGame) return false;
      if (viewPly !== null && isCompetitive) return false;
      if (viewPly === null && botThinking) return false;

      const baseFen = viewPly !== null ? displayedFen : fen;
      const baseMoves = viewPly !== null ? moves.slice(0, viewPly) : moves;

      const chess = new Chess(baseFen);
      if (chess.turn() !== playerColor) return false;
      const mv = chess.move({from, to, promotion});
      if (!mv) return false;

      if (botMoveTimerRef.current) {
        window.clearTimeout(botMoveTimerRef.current);
        botMoveTimerRef.current = null;
      }
      setBotThinking(false);
      setPremove(null);
      commitMove(chess, mv, baseFen, baseMoves);
      return true;
    },
    [finishedGame, viewPly, isCompetitive, botThinking, displayedFen, fen, moves, playerColor, commitMove]
  );

  // Auto-execute queued Premove the millisecond it becomes the player's turn!
  useEffect(() => {
    if (!premove || finishedGame || botThinking || viewPly !== null) return;
    const chess = new Chess(fen);
    if (chess.turn() !== playerColor) return;

    const timer = window.setTimeout(() => {
      const fresh = new Chess(fen);
      const legal = fresh
        .moves({verbose: true})
        .find((m) => m.from === premove.from && m.to === premove.to);
      setPremove(null);
      if (legal) {
        const promo = legal.promotion ? ('q' as PieceType) : undefined;
        const mv = fresh.move({from: premove.from, to: premove.to, promotion: promo});
        if (mv) {
          soundFX.playPremove();
          commitMove(fresh, mv, fen);
        }
      }
    }, 45);

    return () => window.clearTimeout(timer);
  }, [fen, premove, finishedGame, botThinking, viewPly, playerColor, commitMove]);

  // Unified Back / Forward navigation (replaces separate "Annuler" button!)
  // In non-Competition modes: stepping back lands cleanly on player's previous turn ready to replay,
  // while preserving forward history so ">" steps forward again unless the player plays a new move.
  const handleStepBack = useCallback(() => {
    if (moves.length === 0) return;
    const curPly = viewPly ?? moves.length;
    if (curPly <= 0) return;

    if (!isCompetitive && !finishedGame) {
      if (botMoveTimerRef.current) {
        window.clearTimeout(botMoveTimerRef.current);
        botMoveTimerRef.current = null;
      }
      setBotThinking(false);
      setPremove(null);
      setHintSquare(null);
      // Determine target ply: land on player's previous turn so they can immediately replay
      const fenAtCur = curPly === 0 ? resolvedInitialFen : (moves[curPly - 1]?.fenAfter ?? fen);
      let turnAtCur: PieceColor = playerColor;
      try {
        turnAtCur = new Chess(fenAtCur).turn() as PieceColor;
      } catch {
        turnAtCur = playerColor;
      }
      const step = turnAtCur === playerColor && curPly >= 2 ? 2 : 1;
      const nextPly = Math.max(0, curPly - step);
      setViewPly(nextPly);
    } else {
      // Competitive or finished game: read-only 1-ply inspection
      setViewPly(Math.max(0, curPly - 1));
    }
  }, [moves, viewPly, isCompetitive, finishedGame, resolvedInitialFen, fen, playerColor]);

  const handleStepForward = useCallback(() => {
    if (viewPly === null) return;
    if (!isCompetitive && !finishedGame) {
      const fenAtCur = viewPly === 0 ? resolvedInitialFen : (moves[viewPly - 1]?.fenAfter ?? fen);
      let turnAtCur: PieceColor = playerColor;
      try {
        turnAtCur = new Chess(fenAtCur).turn() as PieceColor;
      } catch {
        turnAtCur = playerColor;
      }
      const step = turnAtCur === playerColor && viewPly + 2 <= moves.length ? 2 : 1;
      const nextPly = viewPly + step;
      setViewPly(nextPly >= moves.length ? null : nextPly);
    } else {
      const nextPly = viewPly + 1;
      setViewPly(nextPly >= moves.length ? null : nextPly);
    }
  }, [viewPly, isCompetitive, finishedGame, resolvedInitialFen, moves, fen, playerColor]);

  const handleResumeFromViewedPosition = useCallback(() => {
    if (isCompetitive || finishedGame || viewPly === null) return;
    const trimmed = moves.slice(0, viewPly);
    const targetFen = viewPly === 0 ? resolvedInitialFen : (moves[viewPly - 1]?.fenAfter ?? resolvedInitialFen);
    setMoves(trimmed);
    setFen(targetFen);
    setViewPly(null);
    setHintSquare(null);
    setLiveMoveBadge(null);
  }, [isCompetitive, finishedGame, viewPly, moves, resolvedInitialFen]);

  const handleHint = async () => {
    if (isCompetitive || finishedGame) return;
    const targetFen = viewPly !== null ? displayedFen : fen;
    const targetMoves = viewPly !== null ? moves.slice(0, viewPly) : moves;
    const report = await engineClient.analyzeCoachPosition(
      targetFen,
      playerColor,
      targetMoves.map((m) => m.san),
      repertoire
    );
    if (showArrows) {
      setArrows(report.arrows);
    }
    if (report.bestMoveUci) {
      setHintSquare(report.bestMoveUci.slice(0, 2));
      setHintArrow({
        from: report.bestMoveUci.slice(0, 2),
        to: report.bestMoveUci.slice(2, 4),
        kind: 'opportunity',
        label: report.bestMoveSan ?? undefined,
      });
    }
    setCoachFeedback({
      ...report.localAdvice,
      source: 'local',
      arrows: report.arrows,
    });
  };

  const handleAskGeminiCoach = async () => {
    if (isCompetitive || loadingGeminiCoach) return;
    if (!isOnline) {
      setGeminiError('Mode hors-ligne : les conseils locaux instantanés restent actifs.');
      return;
    }
    setLoadingGeminiCoach(true);
    setGeminiError(null);
    try {
      const report = await engineClient.analyzeCoachPosition(
        fen,
        playerColor,
        moves.map((m) => m.san),
        repertoire
      );
      const lastMove = moves[moves.length - 1];
      const aiData = await fetchCoachMoveExplanation({
        fen,
        playerColor,
        playerElo,
        lastMoveSan: lastMove?.san,
        bestMoveSan: report.bestMoveSan,
        threatMoveSan: report.threatMoveSan,
        evalCp: report.evalCp,
        repertoireName: repertoire?.name,
        repertoirePrinciples: repertoire?.principles,
        moveHistory: moves.map((m) => m.san),
        classification: lastMove?.classification,
      });
      setCoachFeedback({
        ...aiData,
        source: 'gemini',
        arrows: report.arrows,
        inTheory: report.localAdvice.inTheory,
      });
      if (showArrows) {
        setArrows(report.arrows);
      }
    } catch (err) {
      setGeminiError(
        err instanceof Error
          ? err.message
          : 'Impossible de contacter le Coach Gemini. Les conseils locaux restent disponibles.'
      );
    } finally {
      setLoadingGeminiCoach(false);
    }
  };

  // Keyboard shortcuts on PC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      } else if (e.key === 'ArrowLeft') {
        handleStepBack();
      } else if (e.key === 'ArrowRight') {
        handleStepForward();
      } else if ((e.key === 'h' || e.key === 'H') && !isCompetitive) {
        handleHint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStepBack, handleStepForward, isCompetitive]);

  const topIsOpponent = orientation === playerColor;
  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const movePairs = useMemo(() => {
    const pairs: Array<{num: number; white?: RecordedMove; black?: RecordedMove}> = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push({num: i / 2 + 1, white: moves[i], black: moves[i + 1]});
    }
    return pairs;
  }, [moves]);

  const activeBoardArrows = useMemo<BoardArrow[]>(() => {
    if (isCompetitive || viewPly !== null) return [];
    if (showArrows && arrows.length > 0) return arrows;
    if (hintArrow) return [hintArrow];
    return [];
  }, [isCompetitive, viewPly, showArrows, arrows, hintArrow]);

  const coachBubbleText = useMemo(() => {
    if (coachFeedback) {
      const parts = [coachFeedback.explanation, coachFeedback.opportunityNote].filter(Boolean);
      return parts.join(' ');
    }
    return repertoire
      ? `${repertoire.name} : ${repertoire.keyIdea}`
      : 'Jouez un coup ou appuyez sur Indice pour obtenir l’idée clé en direct.';
  }, [coachFeedback, repertoire]);

  const showEvalStrip = !isCompetitive && (coachActive || showArrows);
  const boardSizeClass =
    coachActive && !isCompetitive
      ? 'w-[min(95vw,calc(100dvh-286px),540px)]'
      : showEvalStrip
        ? 'w-[min(95vw,calc(100dvh-222px),580px)]'
        : 'w-[min(95vw,calc(100dvh-208px),600px)]';

  const renderPlayerBanner = (isOpponent: boolean, color: PieceColor) => {
    const clockMs = color === 'w' ? whiteTimeMs : blackTimeMs;
    const isTurn = !finishedGame && liveChess.turn() === color;
    const isLowTime = timeControl.initialSec > 0 && clockMs <= 30000;

    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition-fast ${
          isTurn
            ? 'border-[var(--accent)] bg-[var(--bg-surface)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/85'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-bold"
            style={{
              backgroundColor: isOpponent ? `${bot.accentColor}22` : 'var(--accent-soft)',
              color: isOpponent ? bot.accentColor : 'var(--accent)',
              border: `1px solid ${isOpponent ? `${bot.accentColor}55` : 'var(--accent)'}`,
            }}
          >
            {isOpponent ? bot.monogram : 'VOUS'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
              <span className="truncate">{isOpponent ? bot.name : playerName || 'Vous'}</span>
              <span className="font-mono-num text-[11px] font-normal text-[var(--text-secondary)]">
                ({isOpponent ? bot.elo : playerElo})
              </span>
              {isOpponent && botThinking && (
                <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
              )}
            </div>
            <div className="mt-0.5">
              <CapturedPiecesBar fen={displayedFen} capturedBy={color} />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isOpponent && viewPly !== null && !finishedGame && (
            <button
              type="button"
              onClick={() => {
                if (!isCompetitive && displayedChess.turn() !== playerColor) {
                  handleResumeFromViewedPosition();
                } else {
                  setViewPly(null);
                }
              }}
              className="rounded-md px-2 py-1 text-[10px] font-bold"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              {!isCompetitive && displayedChess.turn() !== playerColor ? 'Reprendre ici' : 'Direct'}
            </button>
          )}
          {timeControl.initialSec > 0 ? (
            <div
              className={`shrink-0 rounded-lg border px-2 py-1 font-mono-num text-xs font-bold sm:text-sm transition-fast ${
                isLowTime && isTurn
                  ? 'border-red-500 bg-red-600 text-white'
                  : isLowTime
                    ? 'border-red-500/40 bg-red-500/15 text-red-400'
                    : isTurn
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'border-transparent bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {formatClock(clockMs)}
            </div>
          ) : (
            <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
              {color === 'w' ? 'Blancs' : 'Noirs'}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] lg:h-screen">
      {/* Compact 1-Line Arena Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden xs:inline sm:inline">Menu</span>
          </button>
          <div className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {isCompetitive
                ? 'Compétition'
                : repertoire
                  ? repertoire.name
                  : coachActive
                    ? 'Coach'
                    : bot.name}
            </span>
            <span className="mx-1 opacity-50">·</span>
            <span className="font-mono-num">{timeControl.label}</span>
            {isCompetitive && (
              <span className="ml-1.5 hidden font-mono-num text-[11px] text-[var(--accent)] md:inline">
                V+{stakes.win} / D{stakes.loss}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isCompetitive && (
            <button
              type="button"
              onClick={() => setCoachActive((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-fast ${
                coachActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
              title="Activer ou masquer le Coach en haut"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Coach</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
            title="Retourner l’échiquier (F)"
            aria-label="Retourner l’échiquier"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
            title={settings.soundEnabled ? 'Couper le son' : 'Activer le son'}
            aria-label="Son"
          >
            {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Top Coach Bubble — ONLY visible when Coach Mode is active (NEVER in Bot mode or Competition) */}
      {coachActive && !isCompetitive && (
        <CoachBubbleTop
          headline={coachFeedback?.headline || (repertoire ? repertoire.name : 'Coach en direct')}
          message={coachBubbleText}
          classification={displayedLiveBadge?.classification ?? null}
          tone={coachFeedback?.source === 'gemini' ? 'info' : 'neutral'}
          loading={loadingGeminiCoach}
          moreLabel="Détails"
          onOpenMore={() => setCoachDetailsOpen(true)}
        />
      )}

      {/* Center Stage: Opponent Bar + Optional Eval Bar + 100%-Visible Board + Player Bar */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
        <div className={`flex flex-col gap-1.5 ${boardSizeClass}`}>
          {renderPlayerBanner(topIsOpponent, topColor)}

          {showEvalStrip && (
            <EvalBar evalCp={evalCp} orientation={orientation} horizontal />
          )}

          <ChessBoard2D
            fen={displayedFen}
            orientation={orientation}
            interactive={canPlayOnDisplayedBoard}
            allowedColor={playerColor}
            lastMove={displayedLastMove}
            moveBadge={displayedLiveBadge}
            arrows={activeBoardArrows}
            showCoordinates={settings.showCoordinates}
            autoPromoteQueen={settings.autoPromoteQueen}
            animationsEnabled={settings.animationsEnabled}
            highlightSquare={hintSquare}
            premoveEnabled={settings.premoveEnabled && !finishedGame && viewPly === null}
            premove={premove}
            onSetPremove={(pm) => {
              if (pm) soundFX.playPremove();
              setPremove(pm);
            }}
            onMove={handlePlayerMove}
          />

          {renderPlayerBanner(!topIsOpponent, bottomColor)}
        </div>
      </main>

      {/* Fixed Bottom Action Bar (1 tap, zero scroll) */}
      <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto grid w-full max-w-[640px] grid-cols-6 gap-1">
          {/* 1. Abandonner / Options */}
          <button
            type="button"
            onClick={() => {
              setConfirmResignOpen(false);
              setOptionsSheetOpen(true);
            }}
            disabled={Boolean(finishedGame)}
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-red-400 hover:bg-red-500/15 disabled:opacity-35 transition-fast"
          >
            <Flag className="h-4 w-4" />
            <span>Abandon</span>
          </button>

          {/* 2. Flèches (uniquement hors Compétition) */}
          <button
            type="button"
            onClick={() => {
              if (isCompetitive) return;
              setShowArrows((prev) => {
                const next = !prev;
                if (!next) {
                  setArrows([]);
                  setHintArrow(null);
                }
                return next;
              });
            }}
            disabled={isCompetitive || Boolean(finishedGame)}
            title={
              isCompetitive
                ? 'Désactivé en Compétition'
                : 'Afficher ou masquer les flèches sur l’échiquier'
            }
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-fast disabled:opacity-35 ${
              !isCompetitive && showArrows
                ? 'border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>Flèches</span>
          </button>

          {/* 3. Indice */}
          <button
            type="button"
            onClick={handleHint}
            disabled={isCompetitive || Boolean(finishedGame)}
            title={isCompetitive ? 'Désactivé en Compétition' : 'Afficher le meilleur coup (H)'}
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <Lightbulb className="h-4 w-4 text-amber-400" />
            <span>Indice</span>
          </button>

          {/* 4. Coups (Drawer) */}
          <button
            type="button"
            onClick={() => setMovesDrawerOpen(true)}
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
          >
            <List className="h-4 w-4 text-[var(--accent)]" />
            <span>Coups ({moves.length})</span>
          </button>

          {/* 5. < Précédent */}
          <button
            type="button"
            onClick={handleStepBack}
            disabled={moves.length === 0 || (viewPly ?? moves.length) === 0}
            aria-label="Coup précédent"
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Préc.</span>
          </button>

          {/* 6. > Suivant */}
          <button
            type="button"
            onClick={handleStepForward}
            disabled={viewPly === null}
            aria-label="Coup suivant"
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <ChevronRight className="h-4 w-4" />
            <span>Suiv.</span>
          </button>
        </div>
      </footer>

      {/* Coach Details Modal (3 Full Cards + Expliquer IA) */}
      {coachDetailsOpen && !isCompetitive && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
          onClick={() => setCoachDetailsOpen(false)}
        >
          <div
            className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-[var(--accent)]" />
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {coachFeedback?.headline || 'Analyse du Coach'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {coachFeedback?.source === 'gemini' ? 'Coach Gemini' : 'Moteur Stockfish local'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCoachDetailsOpen(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {repertoire && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                      {repertoire.name}
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">{repertoire.eco}</span>
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)]">{repertoire.keyIdea}</p>
                </div>
              )}

              {coachFeedback ? (
                <>
                  <p className="leading-relaxed text-[var(--text-secondary)]">
                    {coachFeedback.explanation}
                  </p>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Opportunité conseillée
                    </div>
                    <p className="text-[var(--text-secondary)]">{coachFeedback.opportunityNote}</p>
                  </div>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{color: 'var(--sem-danger)'}}>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Risque & menace adverse
                    </div>
                    <p className="text-[var(--text-secondary)]">{coachFeedback.riskNote}</p>
                  </div>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{color: 'var(--sem-info)'}}>
                      <GraduationCap className="h-3.5 w-3.5" />
                      Bonne manière théorique
                    </div>
                    <p className="text-[var(--text-secondary)]">{coachFeedback.principle}</p>
                  </div>
                </>
              ) : (
                <p className="text-[var(--text-secondary)]">
                  Jouez un coup ou cliquez sur « Expliquer (IA) » pour obtenir l’analyse détaillée.
                </p>
              )}

              {geminiError && (
                <div
                  className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5"
                  style={{color: 'var(--sem-warning)'}}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{geminiError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    handleHint();
                    setCoachDetailsOpen(false);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-semibold text-[var(--text-primary)]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                  Indice flèche
                </button>
                <button
                  type="button"
                  onClick={handleAskGeminiCoach}
                  disabled={loadingGeminiCoach}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 font-semibold disabled:opacity-60"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  {loadingGeminiCoach ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Expliquer (IA)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Moves History Bottom Drawer */}
      {movesDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
          onClick={() => setMovesDrawerOpen(false)}
        >
          <div
            className="flex max-h-[75dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Feuille de partie ({moves.length} demi-coups)
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {bot.name} : « {botQuote} »
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMovesDrawerOpen(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {moves.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  Aucun coup joué pour le moment.
                </div>
              ) : (
                <div className="space-y-1 font-mono-num text-xs">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[36px_1fr_1fr] items-center rounded-lg px-2 py-1 odd:bg-[var(--bg-elevated)]/45"
                    >
                      <span className="text-[var(--text-muted)]">{pair.num}.</span>
                      {pair.white && (
                        <button
                          type="button"
                          onClick={() => {
                            setViewPly(pair.white!.ply === moves.length ? null : pair.white!.ply);
                            setMovesDrawerOpen(false);
                          }}
                          className={`rounded px-2 py-1 text-left transition-fast ${
                            (viewPly ?? moves.length) === pair.white.ply
                              ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {pair.white.san}
                        </button>
                      )}
                      {pair.black ? (
                        <button
                          type="button"
                          onClick={() => {
                            setViewPly(pair.black!.ply === moves.length ? null : pair.black!.ply);
                            setMovesDrawerOpen(false);
                          }}
                          className={`rounded px-2 py-1 text-left transition-fast ${
                            (viewPly ?? moves.length) === pair.black.ply
                              ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {pair.black.san}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {viewPly !== null && (
              <div className="border-t border-[var(--border-subtle)] p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setViewPly(null);
                    setMovesDrawerOpen(false);
                  }}
                  className="min-h-[40px] w-full rounded-xl text-xs font-bold"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  Revenir au direct
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Game Options / Resign / Draw Sheet */}
      {optionsSheetOpen && !finishedGame && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
          onClick={() => setOptionsSheetOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Options de la partie
              </h3>
              <button
                type="button"
                onClick={() => setOptionsSheetOpen(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {isCompetitive && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                    <Swords className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Compétition Elo
                  </span>{' '}
                  · V +{stakes.win} / N {stakes.draw >= 0 ? `+${stakes.draw}` : stakes.draw} / D {stakes.loss}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (moves.length >= 10 && Math.abs(evalCp) <= 120) {
                    setOptionsSheetOpen(false);
                    finalizeGame('draw', 'Nulle par accord mutuel', moves, fen);
                  } else {
                    setBotQuote('Je pense qu’il reste encore du jeu sur l’échiquier !');
                    setOptionsSheetOpen(false);
                  }
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
              >
                <Handshake className="h-4 w-4" />
                Proposer la nulle
              </button>

              {confirmResignOpen || !settings.confirmResign ? (
                <button
                  type="button"
                  onClick={() => {
                    setOptionsSheetOpen(false);
                    setConfirmResignOpen(false);
                    finalizeGame('loss', 'Abandon', moves, fen);
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white transition-fast"
                >
                  <Flag className="h-4 w-4" />
                  {confirmResignOpen ? 'Confirmer l’abandon' : 'Abandonner la partie'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResignOpen(true)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-400 hover:bg-red-500/20 transition-fast"
                >
                  <Flag className="h-4 w-4" />
                  Abandonner la partie
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setOptionsSheetOpen(false);
                  onRematch();
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
              >
                <RotateCcw className="h-4 w-4" />
                Nouvelle partie
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {finishedGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl"
                style={{
                  backgroundColor:
                    finishedGame.result === 'win'
                      ? 'var(--accent-soft)'
                      : finishedGame.result === 'loss'
                        ? 'rgba(239,68,68,0.14)'
                        : 'rgba(148,163,184,0.14)',
                }}
              >
                <Trophy
                  className="h-6 w-6"
                  style={{
                    color:
                      finishedGame.result === 'win'
                        ? 'var(--accent)'
                        : finishedGame.result === 'loss'
                          ? '#F87171'
                          : '#94A3B8',
                  }}
                />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {finishedGame.result === 'win'
                    ? 'Victoire !'
                    : finishedGame.result === 'loss'
                      ? 'Défaite'
                      : 'Partie nulle'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {finishedGame.termination} · contre {bot.name} ({bot.elo} Elo)
                </p>
              </div>
            </div>

            {typeof finishedGame.eloAfter === 'number' && typeof finishedGame.eloDelta === 'number' && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Nouveau score Elo Compétition
                </span>
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="text-xl font-bold text-[var(--text-primary)]">
                    {finishedGame.eloAfter}
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      finishedGame.eloDelta >= 0 ? 'text-[var(--accent)]' : 'text-red-400'
                    }`}
                  >
                    {finishedGame.eloDelta >= 0 ? `+${finishedGame.eloDelta}` : finishedGame.eloDelta}
                  </span>
                </div>
              </div>
            )}

            <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              {settings.testMode
                ? `Mode Test actif (${finishedGame.moves.length} demi-coups) : cette partie n’altère pas votre Elo ni vos archives officielles. Vous pouvez tout de même lancer son bilan Stockfish + Coach IA.`
                : `La partie a été automatiquement sauvegardée hors-ligne (${finishedGame.moves.length} demi-coups). Lancez l’analyse post-partie pour revoir chaque coup, les points importants et obtenir les commentaires du Coach IA.`}
            </p>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onOpenReview(finishedGame)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-fast"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
              >
                <Sparkles className="h-4 w-4" />
                Analyser la partie coup par coup
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRematch}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revanche
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
                >
                  Retour au Hub
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
