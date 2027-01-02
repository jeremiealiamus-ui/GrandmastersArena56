import React, {useEffect, useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  GraduationCap,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import type {
  AppSettings,
  BoardArrow,
  BoardMoveBadge,
  CoachChatMessage,
  MoveClassification,
  PieceType,
  PlayerProgressionSummary,
  SavedGame,
} from '../types/chess';
import {getRepertoireById} from '../data/repertoire';
import {engineClient} from '../engine/workerClient';
import {askCoachQuestion, fetchPostGameSummary, fetchReviewMoveCommentary} from '../services/coachApi';
import {useOnlineStatus} from '../hooks/usePWA';
import {CLASSIFICATION_ORDER, MOVE_BADGE_META} from '../utils/moveBadges';
import {classifyMovePhase} from '../utils/progression';
import {soundFX} from '../utils/sound';
import {CapturedPiecesBar} from './CapturedPiecesBar';
import {ChessBoard2D} from './ChessBoard2D';
import {CoachBubbleTop, type CoachBubbleTone} from './CoachBubbleTop';
import {EvalBar} from './EvalBar';

interface PostGameReviewProps {
  game: SavedGame;
  playerElo: number;
  settings: AppSettings;
  progression?: PlayerProgressionSummary;
  onUpdateGame: (updated: SavedGame) => void;
  onBack: () => void;
}

export const PostGameReview: React.FC<PostGameReviewProps> = ({
  game,
  playerElo,
  settings,
  progression,
  onUpdateGame,
  onBack,
}) => {
  const isOnline = useOnlineStatus();
  const [localGame, setLocalGame] = useState<SavedGame>(game);
  const [analyzing, setAnalyzing] = useState<boolean>(!game.analysis);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [ply, setPly] = useState<number>(Math.min(1, game.moves.length));
  const [tab, setTab] = useState<'moments' | 'moves' | 'chat' | 'summary'>('moments');
  const [loadingMoveAI, setLoadingMoveAI] = useState(false);
  const [loadingSummaryAI, setLoadingSummaryAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [showArrows, setShowArrows] = useState<boolean>(settings.showCoachArrows);
  // Lot 2 Interactive Coach Q&A Chat state (per position)
  const [chatMessages, setChatMessages] = useState<CoachChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatArrows, setChatArrows] = useState<BoardArrow[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Chess.com Interactive "Retry Mistake" state
  const [retryMode, setRetryMode] = useState<{
    active: boolean;
    status: 'prompt' | 'wrong' | 'success';
    triedSan?: string;
    showHint?: boolean;
  }>({active: false, status: 'prompt'});

  // Chess.com "Show Moves" animated continuation preview state
  const [showLineState, setShowLineState] = useState<{
    active: boolean;
    loading: boolean;
    fens: string[];
    movesSan: string[];
    lastMoves: Array<{from: string; to: string}>;
    stepIdx: number;
  } | null>(null);

  // Reset interactive submodes when ply changes
  useEffect(() => {
    setRetryMode({active: false, status: 'prompt'});
    setShowLineState(null);
    setAiError(null);
    setChatArrows([]);
  }, [ply]);

  // Auto-play main replay stepper
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (ply >= localGame.moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setPly((p) => Math.min(localGame.moves.length, p + 1));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isAutoPlaying, ply, localGame.moves.length]);

  // Auto-step Show Moves preview animation
  useEffect(() => {
    if (!showLineState || !showLineState.active || showLineState.loading) return;
    if (showLineState.stepIdx >= showLineState.fens.length - 1) return;
    const timer = window.setTimeout(() => {
      setShowLineState((prev) => {
        if (!prev || prev.stepIdx >= prev.fens.length - 1) return prev;
        soundFX.playMove();
        return {...prev, stepIdx: prev.stepIdx + 1};
      });
    }, 780);
    return () => window.clearTimeout(timer);
  }, [showLineState]);

  // Run Web Worker full-game analysis automatically if not already present (or missing Game Rating)
  useEffect(() => {
    const needsAnalysis = !localGame.analysis || typeof localGame.analysis.whiteGameRating !== 'number';
    if (!needsAnalysis || localGame.moves.length === 0) {
      setAnalyzing(false);
      return;
    }
    let cancelled = false;
    setAnalyzing(true);
    const rep = getRepertoireById(localGame.repertoireId);
    const whiteElo = localGame.playerColor === 'w' ? (localGame.eloBefore ?? playerElo) : localGame.opponentElo;
    const blackElo = localGame.playerColor === 'b' ? (localGame.eloBefore ?? playerElo) : localGame.opponentElo;
    const whiteOutcome =
      localGame.result === 'draw'
        ? 0.5
        : (localGame.result === 'win' && localGame.playerColor === 'w') ||
            (localGame.result === 'loss' && localGame.playerColor === 'b')
          ? 1
          : 0;

    engineClient
      .analyzeGame(
        localGame.moves,
        rep,
        (pct) => {
          if (!cancelled) setProgressPct(pct);
        },
        {whiteElo, blackElo, whiteOutcome}
      )
      .then(({moves, analysis}) => {
        if (cancelled) return;
        const updated: SavedGame = {...localGame, moves, analysis};
        setLocalGame(updated);
        onUpdateGame(updated);
        setAnalyzing(false);
      })
      .catch(() => {
        if (!cancelled) setAnalyzing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') {
        setIsAutoPlaying(false);
        setPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        setIsAutoPlaying(false);
        setPly((p) => Math.min(localGame.moves.length, p + 1));
      } else if (e.key === 'Home') {
        setIsAutoPlaying(false);
        setPly(0);
      } else if (e.key === 'End') {
        setIsAutoPlaying(false);
        setPly(localGame.moves.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [localGame.moves.length]);

  const currentMove = ply > 0 ? localGame.moves[ply - 1] : null;
  const currentEval = currentMove?.evalCp ?? 15;

  const isSuboptimalMove = Boolean(
    currentMove &&
      currentMove.bestMoveUci &&
      currentMove.bestMoveUci !== currentMove.uci &&
      (currentMove.classification === 'inaccuracy' ||
        currentMove.classification === 'mistake' ||
        currentMove.classification === 'miss' ||
        currentMove.classification === 'blunder')
  );

  // Determine active FEN, lastMove, arrows, and on-board badge depending on Retry / Show Moves / Normal Review
  const displayedFen = useMemo(() => {
    if (showLineState?.active && showLineState.fens[showLineState.stepIdx]) {
      return showLineState.fens[showLineState.stepIdx];
    }
    if (retryMode.active && currentMove) {
      if (retryMode.status === 'success' && currentMove.bestMoveUci) {
        const c = new Chess(currentMove.fenBefore);
        try {
          c.move({
            from: currentMove.bestMoveUci.slice(0, 2),
            to: currentMove.bestMoveUci.slice(2, 4),
            promotion: (currentMove.bestMoveUci.slice(4, 5) || undefined) as PieceType | undefined,
          });
          return c.fen();
        } catch {
          return currentMove.fenBefore;
        }
      }
      return currentMove.fenBefore;
    }
    return currentMove ? currentMove.fenAfter : (localGame.initialFen || new Chess().fen());
  }, [showLineState, retryMode, currentMove, localGame.initialFen]);

  const displayedLastMove = useMemo(() => {
    if (showLineState?.active) {
      return showLineState.lastMoves[showLineState.stepIdx - 1] ?? null;
    }
    if (retryMode.active && currentMove) {
      if (retryMode.status === 'success' && currentMove.bestMoveUci) {
        return {
          from: currentMove.bestMoveUci.slice(0, 2),
          to: currentMove.bestMoveUci.slice(2, 4),
        };
      }
      return null;
    }
    return currentMove ? {from: currentMove.from, to: currentMove.to} : null;
  }, [showLineState, retryMode, currentMove]);

  const displayedBadge = useMemo<BoardMoveBadge | null>(() => {
    if (showLineState?.active) return null;
    if (retryMode.active) {
      if (retryMode.status === 'success' && currentMove?.bestMoveUci) {
        return {square: currentMove.bestMoveUci.slice(2, 4), classification: 'best'};
      }
      return null;
    }
    if (currentMove && currentMove.classification) {
      return {square: currentMove.to, classification: currentMove.classification};
    }
    return null;
  }, [showLineState, retryMode, currentMove]);

  const reviewArrows = useMemo<BoardArrow[]>(() => {
    if (!currentMove || showLineState?.active) return [];
    if (retryMode.active) {
      if (retryMode.showHint && currentMove.bestMoveUci) {
        return [
          {
            from: currentMove.bestMoveUci.slice(0, 2),
            to: currentMove.bestMoveUci.slice(2, 4),
            kind: 'opportunity',
          },
        ];
      }
      return [];
    }
    if (!showArrows) return [];
    // If user asked a question in Coach Chat and Gemini returned position arrows, show them alongside Stockfish truth
    if (tab === 'chat' && chatArrows.length > 0) {
      return chatArrows;
    }
    const list: BoardArrow[] = [];
    // Show played move vs Stockfish best move when they differ
    if (currentMove.bestMoveUci && currentMove.bestMoveUci !== currentMove.uci) {
      list.push({
        from: currentMove.from,
        to: currentMove.to,
        kind: 'played',
        label: `Coup joué : ${currentMove.san}`,
      });
      list.push({
        from: currentMove.bestMoveUci.slice(0, 2),
        to: currentMove.bestMoveUci.slice(2, 4),
        kind: 'opportunity',
        label: `Meilleur coup : ${currentMove.bestMoveSan}`,
      });
    }
    if (currentMove.threatMoveUci) {
      list.push({
        from: currentMove.threatMoveUci.slice(0, 2),
        to: currentMove.threatMoveUci.slice(2, 4),
        kind: 'risk',
        label: `Risque : ${currentMove.threatMoveSan}`,
      });
    }
    // Append any additional validated Gemini coach arrows not already duplicated
    if (currentMove.aiComment?.arrows && currentMove.aiComment.arrows.length > 0) {
      for (const a of currentMove.aiComment.arrows) {
        if (!list.some((x) => x.from === a.from && x.to === a.to)) {
          list.push(a);
        }
      }
    }
    return list;
  }, [currentMove, showLineState, retryMode, showArrows, tab, chatArrows]);

  const handleStartRetry = () => {
    if (!currentMove) return;
    setIsAutoPlaying(false);
    setShowLineState(null);
    setRetryMode({active: true, status: 'prompt', showHint: false});
  };

  const handleRetryBoardMove = (from: string, to: string, promotion?: PieceType) => {
    if (!currentMove || !retryMode.active || retryMode.status === 'success') return false;
    const sim = new Chess(currentMove.fenBefore);
    const mv = sim.move({from, to, promotion});
    if (!mv) return false;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    const isMatch =
      uci === currentMove.bestMoveUci ||
      (currentMove.bestLineUci && currentMove.bestLineUci[0] === uci) ||
      sim.isCheckmate();

    if (isMatch) {
      soundFX.playSuccess();
      setRetryMode({active: true, status: 'success', triedSan: mv.san});
      return true;
    }

    soundFX.playError();
    setRetryMode({
      active: true,
      status: 'wrong',
      triedSan: mv.san,
      showHint: retryMode.showHint,
    });
    return false;
  };

  const handleShowMoves = async () => {
    if (!currentMove) return;
    setIsAutoPlaying(false);
    setRetryMode({active: false, status: 'prompt'});

    const startFen = isSuboptimalMove ? currentMove.fenBefore : currentMove.fenAfter;
    setShowLineState({
      active: true,
      loading: true,
      fens: [startFen],
      movesSan: [],
      lastMoves: [],
      stepIdx: 0,
    });

    let lineUci = isSuboptimalMove ? currentMove.bestLineUci : undefined;
    let lineSan = isSuboptimalMove ? currentMove.bestLineSan : undefined;

    if (!lineUci || lineUci.length === 0) {
      const computed = await engineClient.getContinuationLine(startFen, 4);
      lineUci = computed.uci;
      lineSan = computed.san;
    }

    const sim = new Chess(startFen);
    const fens: string[] = [startFen];
    const movesSan: string[] = [];
    const lastMoves: Array<{from: string; to: string}> = [];

    for (const uci of lineUci) {
      try {
        const mv = sim.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: (uci.slice(4, 5) || undefined) as PieceType | undefined,
        });
        if (!mv) break;
        fens.push(sim.fen());
        movesSan.push(mv.san);
        lastMoves.push({from: mv.from, to: mv.to});
      } catch {
        break;
      }
    }

    if (fens.length <= 1) {
      setShowLineState(null);
      return;
    }

    soundFX.playMove();
    setShowLineState({
      active: true,
      loading: false,
      fens,
      movesSan: movesSan.length > 0 ? movesSan : (lineSan ?? []),
      lastMoves,
      stepIdx: 1,
    });
  };

  const handleRequestMoveAI = async () => {
    if (!currentMove || loadingMoveAI) return;
    if (!isOnline) {
      setAiError('Mode hors-ligne : l’explication locale du Coach est déjà affichée.');
      return;
    }
    setLoadingMoveAI(true);
    setAiError(null);
    try {
      const prevEval =
        typeof currentMove.evalBeforeCp === 'number'
          ? currentMove.evalBeforeCp
          : ply >= 2
            ? localGame.moves[ply - 2]?.evalCp ?? 15
            : 15;
      const ai = await fetchReviewMoveCommentary({
        ply: currentMove.ply,
        san: currentMove.san,
        side: currentMove.color,
        playerElo,
        phase: classifyMovePhase(currentMove.ply, currentMove.fenBefore),
        fenBefore: currentMove.fenBefore,
        fenAfter: currentMove.fenAfter,
        evalBefore: prevEval,
        evalAfter: currentMove.evalCp ?? prevEval,
        mateBefore: currentMove.mateBefore ?? null,
        mateAfter: currentMove.mateAfter ?? null,
        cpLoss: currentMove.cpLoss ?? 0,
        classification: currentMove.classification ?? 'good',
        bestMoveSan: currentMove.bestMoveSan,
        pvSan: currentMove.bestLineSan,
        threatMoveSan: currentMove.threatMoveSan,
        recentMoves: localGame.moves.slice(Math.max(0, ply - 8), ply).map((m) => m.san),
      });
      const nextMoves = localGame.moves.map((m, idx) =>
        idx === ply - 1 ? {...m, aiComment: ai} : m
      );
      const updated = {...localGame, moves: nextMoves};
      setLocalGame(updated);
      onUpdateGame(updated);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur lors du commentaire IA.');
    } finally {
      setLoadingMoveAI(false);
    }
  };

  const handleSendCoachQuestion = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? chatInput).trim();
    if (!q || chatLoading) return;
    if (!isOnline) {
      setAiError('Mode hors-ligne : reconnectez-vous pour discuter avec le Coach Gemini.');
      return;
    }
    setAiError(null);
    setChatInput('');
    const userMsg: CoachChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      timestampMs: Date.now(),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatLoading(true);
    try {
      const reply = await askCoachQuestion({
        question: q,
        fen: displayedFen,
        fenBefore: currentMove?.fenBefore,
        moveSan: currentMove?.san,
        bestMoveSan: currentMove?.bestMoveSan,
        pvSan: currentMove?.bestLineSan,
        evalCp: currentMove?.evalCp ?? currentEval,
        mateAfter: currentMove?.mateAfter ?? null,
        classification: currentMove?.classification,
        playerColor: localGame.playerColor,
        playerElo,
        moveHistory: localGame.moves.slice(0, ply).map((m) => m.san),
        chatHistory: nextHistory.slice(-6).map((m) => ({role: m.role, text: m.text})),
      });
      const coachMsg: CoachChatMessage = {
        id: `c_${Date.now()}`,
        role: 'coach',
        text: reply.answer,
        concept: reply.concept,
        suggestedLine: reply.suggestedLine,
        arrows: reply.arrows,
        timestampMs: Date.now(),
      };
      setChatMessages((prev) => [...prev, coachMsg]);
      if (reply.arrows.length > 0) {
        setChatArrows(reply.arrows);
        setShowArrows(true);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur Coach IA.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleRequestSummaryAI = async () => {
    if (!localGame.analysis || loadingSummaryAI) return;
    if (!isOnline) {
      setAiError('Mode hors-ligne : reconnectez-vous pour générer le bilan rédigé par Gemini.');
      return;
    }
    setLoadingSummaryAI(true);
    setAiError(null);
    try {
      const summary = await fetchPostGameSummary({
        pgn: localGame.pgn,
        playerColor: localGame.playerColor,
        playerElo,
        result: `${localGame.result} (${localGame.termination})`,
        opponentName: `${localGame.opponentName} (${localGame.opponentElo} Elo)`,
        whiteAccuracy: localGame.analysis.whiteAccuracy,
        blackAccuracy: localGame.analysis.blackAccuracy,
        keyMoments: localGame.analysis.keyMoments,
        counts:
          localGame.playerColor === 'w'
            ? localGame.analysis.counts.white
            : localGame.analysis.counts.black,
        phaseStats: progression?.phaseAccuracy,
        recurringWeaknesses: [
          ...(progression?.weaknesses.map((w) => `${w.label} (${w.count})`) ?? []),
          ...(progression?.tacticalProfile.weakestThemes.map(
            (t) => `Puzzles ${t.theme} (${t.rate}% de réussite)`
          ) ?? []),
        ],
      });
      const updated: SavedGame = {
        ...localGame,
        analysis: {...localGame.analysis, aiSummary: summary},
      };
      setLocalGame(updated);
      onUpdateGame(updated);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur lors de la synthèse IA.');
    } finally {
      setLoadingSummaryAI(false);
    }
  };

  const handleCopyPgn = () => {
    navigator.clipboard?.writeText(localGame.pgn).catch(() => {});
    setCopiedPgn(true);
    window.setTimeout(() => setCopiedPgn(false), 1800);
  };

  const handleDownloadPgn = () => {
    const blob = new Blob([localGame.pgn], {type: 'application/x-chess-pgn'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grandmaster-arena-${localGame.date.slice(0, 10)}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const evalGraphPoints = useMemo(() => {
    if (localGame.moves.length === 0) return [];
    const total = localGame.moves.length;
    return localGame.moves.map((m, idx) => {
      const clamped = Math.max(-700, Math.min(700, m.evalCp ?? 0));
      const x = ((idx + 1) / total) * 100;
      const y = 50 - (clamped / 700) * 44;
      return {x, y, ply: idx + 1, classification: m.classification};
    });
  }, [localGame.moves]);

  const analysis = localGame.analysis;
  const currentBadgeMeta = currentMove?.classification
    ? MOVE_BADGE_META[currentMove.classification]
    : null;

  const coachBubbleTone: CoachBubbleTone = retryMode.active
    ? retryMode.status === 'success'
      ? 'success'
      : retryMode.status === 'wrong'
        ? 'error'
        : 'info'
    : showLineState?.active
      ? 'info'
      : currentMove?.classification === 'blunder' || currentMove?.classification === 'mistake'
        ? 'error'
        : currentMove?.classification === 'brilliant' || currentMove?.classification === 'best'
          ? 'success'
          : 'neutral';

  const coachBubbleHeadline = retryMode.active
    ? 'Mode Réessayer'
    : showLineState?.active
      ? 'Suite conseillée'
      : currentMove?.aiComment?.headline ||
        currentMove?.aiComment?.title ||
        (currentMove
          ? `${Math.ceil(currentMove.ply / 2)}.${currentMove.color === 'b' ? '..' : ''} ${currentMove.san}`
          : 'Position de départ');

  const coachBubbleMessage = retryMode.active
    ? retryMode.status === 'success'
      ? `Bravo ! ${currentMove?.bestMoveSan} était le coup optimal.`
      : retryMode.status === 'wrong'
        ? `${retryMode.triedSan} n’est pas optimal. Essayez un autre coup ou demandez un indice.`
        : `Trouvez un meilleur coup que ${currentMove?.san} sur l’échiquier.`
    : showLineState?.active
      ? showLineState.loading
        ? 'Calcul de la suite optimale…'
        : `Ligne Stockfish : ${showLineState.movesSan.join(' ')}`
      : currentMove?.aiComment
        ? `${currentMove.aiComment.explanation || currentMove.aiComment.comment} ${currentMove.aiComment.takeaway || ''}`.trim()
        : currentMove?.localComment ||
          (analyzing
            ? `Analyse Stockfish WASM en cours (${progressPct}%)…`
            : 'Utilisez < et > pour parcourir la partie coup par coup.');

  const playerAcc =
    analysis &&
    (localGame.playerColor === 'w' ? analysis.whiteAccuracy : analysis.blackAccuracy);

  return (
    <div className="flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] lg:h-screen">
      {/* Compact 1-Line Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Parties</span>
          </button>
          <div className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              vs {localGame.opponentName}
            </span>
            {analyzing ? (
              <span className="ml-1.5 font-mono-num text-[11px] font-bold text-[var(--accent)]">
                {progressPct}%
              </span>
            ) : typeof playerAcc === 'number' ? (
              <span className="ml-1.5 font-mono-num text-[11px] font-bold text-[var(--accent)]">
                {playerAcc}%
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Bilan / Q&R</span>
          </button>
        </div>
      </header>

      {/* Top Coach Bubble (3-4 lines max, never clips board) */}
      <CoachBubbleTop
        headline={coachBubbleHeadline}
        message={aiError || coachBubbleMessage}
        tone={aiError ? 'warning' : coachBubbleTone}
        classification={retryMode.active ? null : currentMove?.classification ?? null}
        stepLabel={`${ply}/${localGame.moves.length}`}
        loading={analyzing || loadingMoveAI}
        moreLabel="Détails"
        onOpenMore={() => setDrawerOpen(true)}
        rightAction={
          retryMode.active ? (
            <div className="flex items-center gap-1">
              {retryMode.status !== 'success' && (
                <button
                  type="button"
                  onClick={() => setRetryMode((r) => ({...r, showHint: true}))}
                  className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]"
                >
                  Indice
                </button>
              )}
              <button
                type="button"
                onClick={() => setRetryMode({active: false, status: 'prompt'})}
                aria-label="Quitter Réessayer"
                className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : showLineState?.active ? (
            <button
              type="button"
              onClick={() => setShowLineState(null)}
              className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-sky-400"
            >
              Retour
            </button>
          ) : undefined
        }
      />

      {/* Center Stage: Opponent Captured + Thin EvalBar + 100%-Visible Board + Player Captured */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
        <div className="flex w-[min(95vw,calc(100dvh-276px),540px)] flex-col gap-1.5">
          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {localGame.opponentName} ({localGame.opponentElo})
            </span>
            <CapturedPiecesBar
              fen={displayedFen}
              capturedBy={localGame.playerColor === 'w' ? 'b' : 'w'}
            />
          </div>

          <EvalBar evalCp={currentEval} orientation={localGame.playerColor} horizontal />

          <ChessBoard2D
            fen={displayedFen}
            orientation={localGame.playerColor}
            interactive={retryMode.active && retryMode.status !== 'success'}
            allowedColor={currentMove?.color ?? localGame.playerColor}
            lastMove={displayedLastMove}
            moveBadge={displayedBadge}
            arrows={reviewArrows}
            showCoordinates={settings.showCoordinates}
            animationsEnabled={settings.animationsEnabled}
            onMove={handleRetryBoardMove}
          />

          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Vous ({localGame.playerColor === 'w' ? 'Blancs' : 'Noirs'})
            </span>
            <CapturedPiecesBar fen={displayedFen} capturedBy={localGame.playerColor} />
          </div>
        </div>
      </main>

      {/* Fixed Bottom Action Bar (1 line, 1 tap) */}
      <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto grid w-full max-w-[640px] grid-cols-6 gap-1">
          <button
            type="button"
            onClick={() => setShowArrows((v) => !v)}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-fast ${
              showArrows
                ? 'border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>Flèches</span>
          </button>

          <button
            type="button"
            onClick={handleShowMoves}
            disabled={!currentMove}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-fast disabled:opacity-35 ${
              showLineState?.active
                ? 'bg-sky-500/15 text-sky-400'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Eye className="h-4 w-4 text-sky-400" />
            <span>Afficher</span>
          </button>

          <button
            type="button"
            onClick={handleRequestMoveAI}
            disabled={!currentMove || loadingMoveAI}
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            {loadingMoveAI ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>Meilleur</span>
          </button>

          <button
            type="button"
            onClick={handleStartRetry}
            disabled={!isSuboptimalMove}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold transition-fast disabled:opacity-35 ${
              retryMode.active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {retryMode.status === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
            ) : (
              <RotateCcw className="h-4 w-4 text-[var(--accent)]" />
            )}
            <span>Réessayer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              setPly((p) => Math.max(0, p - 1));
            }}
            disabled={ply <= 0}
            aria-label="Coup précédent"
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Préc.</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              setPly((p) => Math.min(localGame.moves.length, p + 1));
            }}
            disabled={ply >= localGame.moves.length}
            aria-label="Coup suivant"
            className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-fast disabled:opacity-35"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
          >
            <ChevronRight className="h-4 w-4" />
            <span>Suiv.</span>
          </button>
        </div>
      </footer>

      {/* Full Analysis / Eval Graph / Moments / Moves / Coach Q&R / Summary Modal Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
                <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Analyse & Coach IA
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (ply >= localGame.moves.length) setPly(0);
                    setIsAutoPlaying((v) => !v);
                    setDrawerOpen(false);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2 text-[11px] font-semibold text-[var(--text-primary)]"
                >
                  {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPgn}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2 text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  {copiedPgn ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                  PGN
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPgn}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  title="Exporter PGN"
                  aria-label="Exporter PGN"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Fermer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {analysis && (
              <div className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                    <div>
                      <p className="text-[10px] text-[var(--text-muted)]">Blancs</p>
                      <p className="font-mono-num text-base font-extrabold text-[var(--text-primary)]">
                        {analysis.whiteAccuracy}%
                      </p>
                    </div>
                    {typeof analysis.whiteGameRating === 'number' && (
                      <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                        ~{analysis.whiteGameRating}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                    <div>
                      <p className="text-[10px] text-[var(--text-muted)]">Noirs</p>
                      <p className="font-mono-num text-base font-extrabold text-[var(--text-primary)]">
                        {analysis.blackAccuracy}%
                      </p>
                    </div>
                    {typeof analysis.blackGameRating === 'number' && (
                      <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                        ~{analysis.blackGameRating}
                      </span>
                    )}
                  </div>
                </div>

                {evalGraphPoints.length > 1 && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="h-12 w-full cursor-pointer rounded-lg bg-[var(--bg-surface)]"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const targetPly = Math.max(1, Math.round(pct * localGame.moves.length));
                      setIsAutoPlaying(false);
                      setPly(targetPly);
                      setDrawerOpen(false);
                    }}
                  >
                    <line x1="0" y1="50" x2="100" y2="50" stroke="var(--border-strong)" strokeWidth="0.8" />
                    <polyline
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2"
                      points={`0,50 ${evalGraphPoints.map((p) => `${p.x},${p.y}`).join(' ')}`}
                    />
                    {ply > 0 && evalGraphPoints[ply - 1] && (
                      <line
                        x1={evalGraphPoints[ply - 1].x}
                        y1="0"
                        x2={evalGraphPoints[ply - 1].x}
                        y2="100"
                        stroke="var(--text-primary)"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                    )}
                  </svg>
                )}
              </div>
            )}

            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setPly(0);
                    setDrawerOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  aria-label="Début"
                >
                  <ChevronFirst className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setPly(localGame.moves.length);
                    setDrawerOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  aria-label="Fin"
                >
                  <ChevronLast className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                Coup {ply}/{localGame.moves.length}
                {currentBadgeMeta ? ` · ${currentBadgeMeta.label}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1 border-b border-[var(--border-subtle)] p-1.5">
              <button
                type="button"
                onClick={() => setTab('moments')}
                className={`min-h-[36px] rounded-lg px-1 text-[11px] font-semibold transition-fast ${
                  tab === 'moments'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Clés ({analysis?.keyMoments.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('moves')}
                className={`min-h-[36px] rounded-lg px-1 text-[11px] font-semibold transition-fast ${
                  tab === 'moves'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Coups
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-semibold transition-fast ${
                  tab === 'chat'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <MessageSquare className="h-3 w-3" />
                Q&R
              </button>
              <button
                type="button"
                onClick={() => setTab('summary')}
                className={`min-h-[36px] rounded-lg px-1 text-[11px] font-semibold transition-fast ${
                  tab === 'summary'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Bilan
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              {currentMove?.aiComment && tab !== 'chat' && (
                <div className="mb-3 space-y-1.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-3 text-xs">
                  <p className="font-bold text-[var(--text-primary)]">
                    {currentMove.aiComment.headline || currentMove.aiComment.title}
                  </p>
                  <p className="leading-relaxed text-[var(--text-secondary)]">
                    {currentMove.aiComment.explanation || currentMove.aiComment.comment}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Suite : </strong>
                    {currentMove.aiComment.whyBetter}
                  </p>
                  <p className="text-[var(--accent)]">
                    <strong>À retenir : </strong>
                    {currentMove.aiComment.takeaway}
                  </p>
                </div>
              )}

              {tab === 'moments' && (
                <div className="space-y-2">
                  {!analysis || analysis.keyMoments.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                      Aucun tournant majeur détecté — partie très équilibrée.
                    </p>
                  ) : (
                    analysis.keyMoments.map((km, i) => {
                      const isSelected = ply === km.ply;
                      const Icon =
                        km.type === 'brilliant'
                          ? Award
                          : km.type === 'blunder'
                            ? TrendingDown
                            : km.type === 'missed_opportunity'
                              ? Target
                              : Zap;
                      const color =
                        km.type === 'brilliant'
                          ? '#2DD4BF'
                          : km.type === 'blunder'
                            ? '#EF4444'
                            : km.type === 'missed_opportunity'
                              ? '#F59E0B'
                              : '#38BDF8';
                      return (
                        <button
                          key={`${km.ply}-${i}`}
                          type="button"
                          onClick={() => {
                            setPly(km.ply);
                            setDrawerOpen(false);
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-fast ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{color}} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                              <span>{km.title}</span>
                              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                                Coup {Math.ceil(km.ply / 2)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {km.description}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'moves' && (
                <div className="space-y-1 font-mono-num text-xs">
                  {localGame.moves.map((m) => {
                    const meta = m.classification ? MOVE_BADGE_META[m.classification] : null;
                    return (
                      <button
                        key={m.ply}
                        type="button"
                        onClick={() => {
                          setPly(m.ply);
                          setDrawerOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-fast ${
                          ply === m.ply
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-8 text-[var(--text-muted)]">
                            {Math.ceil(m.ply / 2)}.{m.color === 'b' ? '..' : ''}
                          </span>
                          <span className="font-semibold text-[var(--text-primary)]">{m.san}</span>
                          {m.aiComment && <Sparkles className="h-3 w-3 text-[var(--accent)]" />}
                        </span>
                        <span className="flex items-center gap-2">
                          {meta && (
                            <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold" style={{color: meta.textColor}}>
                              <span
                                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold"
                                style={{backgroundColor: meta.bg, color: meta.fg}}
                              >
                                {meta.symbol}
                              </span>
                              {meta.label}
                            </span>
                          )}
                          <span className="w-12 text-right text-[var(--text-muted)]">
                            {typeof m.mateAfter === 'number'
                              ? `${m.mateAfter > 0 ? 'M' : '-M'}${Math.abs(m.mateAfter)}`
                              : typeof m.evalCp === 'number'
                                ? `${m.evalCp >= 0 ? '+' : ''}${(m.evalCp / 100).toFixed(1)}`
                                : ''}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'chat' && (
                <div className="flex h-full flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3 text-xs text-[var(--text-secondary)]">
                      <p className="font-semibold text-[var(--text-primary)]">
                        Posez une question au Coach IA sur le coup #{ply} ({currentMove?.san ?? 'Départ'})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[
                          currentMove ? `Pourquoi ${currentMove.san} est-il classé ainsi ?` : 'Quel est le plan ici ?',
                          'Quel est mon meilleur plan dans cette position ?',
                          currentMove?.bestMoveSan
                            ? `Pourquoi ${currentMove.bestMoveSan} est-il meilleur ?`
                            : 'Quelle menace adverse dois-je surveiller ?',
                        ].map((promptTxt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={chatLoading}
                            onClick={() => handleSendCoachQuestion(promptTxt)}
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] transition-fast disabled:opacity-50"
                          >
                            {promptTxt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {chatMessages.length > 0 && (
                      <div className="space-y-2">
                        {chatMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-xl p-3 text-xs ${
                              msg.role === 'user'
                                ? 'ml-6 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                : 'mr-2 border border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                                {msg.role === 'user' ? 'Vous' : 'Coach Gemini'}
                              </span>
                              {msg.concept && (
                                <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                                  {msg.concept}
                                </span>
                              )}
                            </div>
                            <p className="leading-relaxed text-[var(--text-secondary)]">{msg.text}</p>
                            {msg.suggestedLine && (
                              <p className="mt-1.5 font-mono-num text-[11px] font-semibold text-[var(--accent)]">
                                Suite : {msg.suggestedLine}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {chatLoading && (
                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                        Le Coach prépare sa réponse…
                      </div>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendCoachQuestion();
                    }}
                    className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ex : Pourquoi pas Cf3 ici ?"
                      className="min-h-[42px] flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !chatInput.trim()}
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl disabled:opacity-45 transition-fast"
                      style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                      aria-label="Envoyer au Coach IA"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              )}

              {tab === 'summary' && analysis && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <div className="mb-2 grid grid-cols-[44px_1fr_44px] items-center text-[11px] font-semibold text-[var(--text-muted)]">
                      <span className="text-center">Blancs</span>
                      <span className="text-center">Classification</span>
                      <span className="text-center">Noirs</span>
                    </div>
                    <div className="space-y-1">
                      {CLASSIFICATION_ORDER.map((cls: MoveClassification) => {
                        const meta = MOVE_BADGE_META[cls];
                        const wVal = analysis.counts.white[cls] ?? 0;
                        const bVal = analysis.counts.black[cls] ?? 0;
                        return (
                          <div
                            key={cls}
                            className="grid grid-cols-[44px_1fr_44px] items-center rounded-lg px-1 py-1 odd:bg-[var(--bg-surface)]/50"
                          >
                            <span className="text-center font-mono-num font-bold text-[var(--text-primary)]">
                              {wVal}
                            </span>
                            <span className="flex items-center justify-center gap-1.5">
                              <span
                                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-extrabold"
                                style={{backgroundColor: meta.bg, color: meta.fg}}
                              >
                                {meta.symbol}
                              </span>
                              <span className="font-medium" style={{color: meta.textColor}}>
                                {meta.label}
                              </span>
                            </span>
                            <span className="text-center font-mono-num font-bold text-[var(--text-primary)]">
                              {bVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {analysis.aiSummary ? (
                    <div className="space-y-3 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-3.5">
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {analysis.aiSummary.headline}
                      </h3>
                      <p className="leading-relaxed text-[var(--text-secondary)]">
                        {analysis.aiSummary.overview}
                      </p>
                      <div>
                        <p className="font-semibold text-[var(--accent)]">Points forts</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                          {analysis.aiSummary.strengths.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold" style={{color: 'var(--sem-warning)'}}>
                          Axes d’amélioration
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                          {analysis.aiSummary.improvements.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold" style={{color: 'var(--sem-info)'}}>
                          Plan d’entraînement conseillé
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                          {analysis.aiSummary.trainingPlan.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRequestSummaryAI}
                      disabled={loadingSummaryAI}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-fast disabled:opacity-60"
                      style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                    >
                      {loadingSummaryAI ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      Générer le bilan complet du Coach Gemini
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
