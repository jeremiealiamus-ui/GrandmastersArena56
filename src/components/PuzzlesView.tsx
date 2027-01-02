import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Chess} from 'chess.js';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Flame,
  GraduationCap,
  Heart,
  Lightbulb,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  X,
} from 'lucide-react';
import {TACTICAL_PUZZLES} from '../data/puzzles';
import {askCoachQuestion} from '../services/coachApi';
import type {
  AppSettings,
  BoardArrow,
  CoachAskResponse,
  PieceColor,
  PieceType,
  TacticalProfileSummary,
  TacticalPuzzle,
} from '../types/chess';
import {loadAllTacticalPuzzles} from '../utils/puzzlePackLoader';
import {soundFX} from '../utils/sound';
import {ChessBoard2D} from './ChessBoard2D';
import {CoachBubbleTop, type CoachBubbleTone} from './CoachBubbleTop';

interface PuzzlesViewProps {
  playerElo: number;
  puzzleElo: number;
  solvedPuzzleIds: string[];
  reviewPuzzleIds: string[];
  puzzleStreak: number;
  puzzleRushSprintBest: number;
  puzzleRushSurvivalBest: number;
  visionBest: number;
  tacticalProfile?: TacticalProfileSummary;
  initialThemeFilter?: string | null;
  onClearInitialTheme?: () => void;
  settings: AppSettings;
  onSolvePuzzle: (puzzleId: string, puzzleEloValue: number, theme: string, usedHint: boolean) => void;
  onFailPuzzle: (puzzleId: string, puzzleEloValue: number, theme: string) => void;
  onRecordTrainingBest: (kind: 'sprint' | 'survival' | 'vision', score: number) => void;
  onBack?: () => void;
}

type TrainingSubMode = 'rated' | 'rush-sprint' | 'rush-survival' | 'vision';

const THEMES_FILTER = [
  'Tous',
  'Mat en 1',
  'Mat du couloir',
  'Pièce en prise',
  'Mat en 2',
  'Fourchette',
  'Clouage',
  'Enfilade',
  'Découverte',
  'Déviation',
  'Sacrifice',
  'Finale',
  'Tactique',
] as const;

const ALL_SQUARES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].flatMap((f) =>
  ['1', '2', '3', '4', '5', '6', '7', '8'].map((r) => `${f}${r}`)
);

function randomSquare(exclude?: string): string {
  const pool = exclude ? ALL_SQUARES.filter((s) => s !== exclude) : ALL_SQUARES;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  playerElo,
  puzzleElo,
  solvedPuzzleIds,
  reviewPuzzleIds,
  puzzleStreak,
  puzzleRushSprintBest,
  puzzleRushSurvivalBest,
  visionBest,
  tacticalProfile,
  initialThemeFilter,
  onClearInitialTheme,
  settings,
  onSolvePuzzle,
  onFailPuzzle,
  onRecordTrainingBest,
  onBack,
}) => {
  const [subMode, setSubMode] = useState<TrainingSubMode>('rated');
  const [showCoachBubble, setShowCoachBubble] = useState<boolean>(true);
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState<boolean>(false);
  const [allPuzzles, setAllPuzzles] = useState<TacticalPuzzle[]>(TACTICAL_PUZZLES);
  const [packLoaded, setPackLoaded] = useState(false);

  // Load 500 curated Lichess CC0 puzzles from /data/puzzles-pack.json
  useEffect(() => {
    let active = true;
    loadAllTacticalPuzzles().then((list) => {
      if (!active) return;
      setAllPuzzles(list);
      setPackLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // === RATED PUZZLES STATE ===
  const [themeFilter, setThemeFilter] = useState<string>('Tous');
  const [reviewOnly, setReviewOnly] = useState<boolean>(false);
  const [levelFilter, setLevelFilter] = useState<'all' | 'novice' | 'beginner' | 'inter' | 'club'>('all');
  const [catalogPage, setCatalogPage] = useState<number>(0);

  // Honor deep-link filter from Unified Learning Dashboard (e.g. weakest tactical theme or review queue)
  useEffect(() => {
    if (!initialThemeFilter) return;
    setSubMode('rated');
    if (initialThemeFilter === '__review__') {
      setReviewOnly(true);
      setThemeFilter('Tous');
    } else {
      setReviewOnly(false);
      setThemeFilter(initialThemeFilter);
    }
    setLevelFilter('all');
    setCatalogPage(0);
    onClearInitialTheme?.();
  }, [initialThemeFilter, onClearInitialTheme]);

  const reviewSet = useMemo(() => new Set(reviewPuzzleIds), [reviewPuzzleIds]);

  const filteredPuzzles = useMemo(() => {
    return allPuzzles.filter((p) => {
      if (reviewOnly && !reviewSet.has(p.id)) return false;
      if (themeFilter !== 'Tous' && p.theme !== themeFilter) return false;
      if (levelFilter === 'novice' && p.elo > 700) return false;
      if (levelFilter === 'beginner' && (p.elo <= 700 || p.elo > 1000)) return false;
      if (levelFilter === 'inter' && (p.elo <= 1000 || p.elo > 1300)) return false;
      if (levelFilter === 'club' && p.elo <= 1300) return false;
      return true;
    });
  }, [allPuzzles, reviewOnly, reviewSet, themeFilter, levelFilter]);

  const [activeId, setActiveId] = useState<string>(() => {
    const firstUnsolved = TACTICAL_PUZZLES.find((p) => !solvedPuzzleIds.includes(p.id));
    return firstUnsolved?.id ?? TACTICAL_PUZZLES[0].id;
  });

  const ratedPuzzle: TacticalPuzzle = useMemo(() => {
    return (
      filteredPuzzles.find((p) => p.id === activeId) ??
      filteredPuzzles[0] ??
      allPuzzles[0]
    );
  }, [filteredPuzzles, activeId, allPuzzles]);

  // === PUZZLE RUSH (SPRINT 3 MIN / SURVIVAL) STATE ===
  const sortedByElo = useMemo(
    () => [...allPuzzles].sort((a, b) => a.elo - b.elo),
    [allPuzzles]
  );
  const [rushPhase, setRushPhase] = useState<'idle' | 'playing' | 'over'>('idle');
  const [rushIdx, setRushIdx] = useState<number>(0);
  const [rushScore, setRushScore] = useState<number>(0);
  const [rushStrikes, setRushStrikes] = useState<number>(0);
  const [rushTimeSec, setRushTimeSec] = useState<number>(180);
  const [rushHistory, setRushHistory] = useState<Array<'ok' | 'fail'>>([]);

  // === SHARED BOARD PUZZLE RUNNER STATE ===
  const activePuzzle =
    subMode === 'rated'
      ? ratedPuzzle
      : sortedByElo[rushIdx % sortedByElo.length];

  type PuzzleStepSnapshot = {
    fen: string;
    lastMove: {from: string; to: string} | null;
    stepIdx: number;
  };

  const makeInitialSnapshot = (puzzle: TacticalPuzzle): PuzzleStepSnapshot => ({
    fen: puzzle.fen,
    lastMove:
      puzzle.setupMoveUci && puzzle.setupMoveUci.length >= 4
        ? {from: puzzle.setupMoveUci.slice(0, 2), to: puzzle.setupMoveUci.slice(2, 4)}
        : null,
    stepIdx: 0,
  });

  const [puzzleHistory, setPuzzleHistory] = useState<PuzzleStepSnapshot[]>(() => [
    makeInitialSnapshot(activePuzzle),
  ]);
  const [historyCursor, setHistoryCursor] = useState<number>(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [aiCoachHelp, setAiCoachHelp] = useState<CoachAskResponse | null>(null);
  const [aiCoachLoading, setAiCoachLoading] = useState<boolean>(false);
  const [aiCoachError, setAiCoachError] = useState<string | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  const currentSnapshot = puzzleHistory[historyCursor] ?? puzzleHistory[0];
  const fen = currentSnapshot?.fen ?? activePuzzle.fen;
  const lastMove = currentSnapshot?.lastMove ?? null;
  const stepIdx = currentSnapshot?.stepIdx ?? 0;
  const isAtSolvedEnd = status === 'solved' && historyCursor === puzzleHistory.length - 1;

  // === VISION / COORDINATES 30s TRAINER STATE ===
  const [visionPhase, setVisionPhase] = useState<'idle' | 'playing' | 'over'>('idle');
  const [visionColor, setVisionColor] = useState<PieceColor>('w');
  const [visionTarget, setVisionTarget] = useState<string>('e4');
  const [visionScore, setVisionScore] = useState<number>(0);
  const [visionMistakes, setVisionMistakes] = useState<number>(0);
  const [visionSec, setVisionSec] = useState<number>(30);
  const [visionFeedback, setVisionFeedback] = useState<{square: string; kind: 'correct' | 'wrong'} | null>(null);

  const playerColor: PieceColor = useMemo(() => {
    return new Chess(activePuzzle.fen).turn();
  }, [activePuzzle.fen]);

  useEffect(() => {
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setPuzzleHistory([makeInitialSnapshot(activePuzzle)]);
    setHistoryCursor(0);
    setStatus('playing');
    setHintTier(0);
    setAiCoachHelp(null);
    setAiCoachError(null);
    return () => {
      if (replyTimerRef.current) {
        window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = null;
      }
    };
  }, [activePuzzle, subMode, rushIdx]);

  // Puzzle Rush 3 min countdown
  useEffect(() => {
    if (subMode !== 'rush-sprint' || rushPhase !== 'playing') return;
    const interval = window.setInterval(() => {
      setRushTimeSec((prev) => {
        if (prev <= 1) {
          setRushPhase('over');
          soundFX.playDefeat();
          return 0;
        }
        if (prev === 11) soundFX.playLowTime();
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [subMode, rushPhase]);

  // Persist Rush Best on Game Over
  useEffect(() => {
    if (rushPhase === 'over' && rushScore > 0) {
      onRecordTrainingBest(subMode === 'rush-sprint' ? 'sprint' : 'survival', rushScore);
    }
  }, [rushPhase, rushScore, subMode]);

  // Vision 30s countdown
  useEffect(() => {
    if (subMode !== 'vision' || visionPhase !== 'playing') return;
    const interval = window.setInterval(() => {
      setVisionSec((prev) => {
        if (prev <= 1) {
          setVisionPhase('over');
          soundFX.playSuccess();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [subMode, visionPhase]);

  useEffect(() => {
    if (visionPhase === 'over' && visionScore > 0) {
      onRecordTrainingBest('vision', visionScore);
    }
  }, [visionPhase, visionScore]);

  const startRush = (mode: 'rush-sprint' | 'rush-survival') => {
    setSubMode(mode);
    setRushPhase('playing');
    setRushIdx(0);
    setRushScore(0);
    setRushStrikes(0);
    setRushTimeSec(180);
    setRushHistory([]);
    soundFX.playGameStart();
  };

  const startVision = () => {
    setVisionPhase('playing');
    setVisionScore(0);
    setVisionMistakes(0);
    setVisionSec(30);
    setVisionTarget(randomSquare());
    setVisionFeedback(null);
    soundFX.playGameStart();
  };

  const handleVisionClick = (sq: string) => {
    if (visionPhase !== 'playing') return;
    if (sq === visionTarget) {
      soundFX.playMove();
      setVisionScore((s) => s + 1);
      setVisionFeedback({square: sq, kind: 'correct'});
      setVisionTarget(randomSquare(sq));
    } else {
      soundFX.playError();
      setVisionMistakes((m) => m + 1);
      setVisionFeedback({square: sq, kind: 'wrong'});
    }
    window.setTimeout(() => setVisionFeedback(null), 240);
  };

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (subMode !== 'rated') return [];
    const merged: BoardArrow[] = [];
    if (aiCoachHelp?.arrows?.length && (isAtSolvedEnd || status === 'wrong')) {
      merged.push(...aiCoachHelp.arrows);
    }
    if (hintTier >= 2 && !isAtSolvedEnd) {
      const expected = activePuzzle.solutionUci[stepIdx];
      if (expected) {
        merged.push({from: expected.slice(0, 2), to: expected.slice(2, 4), kind: 'opportunity'});
      }
    }
    return merged;
  }, [subMode, hintTier, isAtSolvedEnd, status, activePuzzle, stepIdx, aiCoachHelp]);

  const handleAskPuzzleCoach = async () => {
    if (aiCoachLoading) return;
    setAiCoachLoading(true);
    setAiCoachError(null);
    try {
      const isHintMode = status !== 'solved';
      const chess = new Chess(fen);
      const pvSan: string[] = [];
      let bestMoveSan: string | undefined;
      for (const uci of activePuzzle.solutionUci.slice(stepIdx)) {
        const mv = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: (uci.slice(4, 5) || undefined) as PieceType | undefined,
        });
        if (!mv) break;
        if (!bestMoveSan) bestMoveSan = mv.san;
        pvSan.push(mv.san);
      }

      const weakThemesText = tacticalProfile?.weakestThemes.length
        ? `Mes thèmes tactiques faibles récents : ${tacticalProfile.weakestThemes.map((t) => `${t.theme} (${t.rate}%)`).join(', ')}.`
        : '';

      const question = isHintMode
        ? `Donne-moi un indice pédagogique progressif pour ce puzzle de thème "${activePuzzle.theme}" (${activePuzzle.elo} Elo) sans dévoiler le coup exact. ${weakThemesText}`
        : `Explique-moi clairement pourquoi cette combinaison de thème "${activePuzzle.theme}" fonctionne et quel réflexe retenir pour mes parties. ${weakThemesText}`;

      const resp = await askCoachQuestion({
        question,
        fen: isHintMode ? fen : activePuzzle.fen,
        bestMoveSan,
        pvSan,
        playerColor,
        playerElo,
        hintOnly: isHintMode,
      });
      setAiCoachHelp(resp);
    } catch (err) {
      setAiCoachError(err instanceof Error ? err.message : 'Coach IA indisponible hors-ligne.');
    } finally {
      setAiCoachLoading(false);
    }
  };

  const hintSquare = useMemo(() => {
    if (subMode !== 'rated' || hintTier !== 1 || isAtSolvedEnd) return null;
    const expected = activePuzzle.solutionUci[stepIdx];
    return expected ? expected.slice(0, 2) : null;
  }, [subMode, hintTier, isAtSolvedEnd, activePuzzle, stepIdx]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (isAtSolvedEnd) return false;
    if ((subMode === 'rush-sprint' || subMode === 'rush-survival') && rushPhase !== 'playing') {
      return false;
    }

    const chess = new Chess(fen);
    if (chess.turn() !== playerColor) return false;
    const mv = chess.move({from, to, promotion});
    if (!mv) return false;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    const expected = activePuzzle.solutionUci[stepIdx];
    const isExactMatch =
      uci === expected || (stepIdx === activePuzzle.solutionUci.length - 1 && chess.isCheckmate());

    if (!isExactMatch) {
      soundFX.playError();
      if (subMode === 'rated') {
        setStatus('wrong');
        onFailPuzzle(activePuzzle.id, activePuzzle.elo, activePuzzle.theme);
      } else {
        // Rush mode: record strike and advance immediately (or end on 3rd strike)
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        setRushHistory((h) => [...h, 'fail']);
        if (nextStrikes >= 3) {
          setRushPhase('over');
          soundFX.playDefeat();
        } else {
          setRushIdx((idx) => idx + 1);
        }
      }
      return false;
    }

    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }

    soundFX.playMove();
    const afterPlayerFen = chess.fen();
    const nextStep = stepIdx + 1;
    const truncated = puzzleHistory.slice(0, historyCursor + 1);
    const afterPlayerHistory: PuzzleStepSnapshot[] = [
      ...truncated,
      {fen: afterPlayerFen, lastMove: {from, to}, stepIdx: nextStep},
    ];
    setPuzzleHistory(afterPlayerHistory);
    setHistoryCursor(afterPlayerHistory.length - 1);
    setHintTier(0);

    if (nextStep >= activePuzzle.solutionUci.length) {
      soundFX.playSuccess();
      if (subMode === 'rated') {
        setStatus('solved');
        onSolvePuzzle(activePuzzle.id, activePuzzle.elo, activePuzzle.theme, hintTier > 0);
      } else {
        setRushScore((s) => s + 1);
        setRushHistory((h) => [...h, 'ok']);
        if (rushIdx + 1 >= sortedByElo.length) {
          setRushPhase('over');
        } else {
          replyTimerRef.current = window.setTimeout(() => setRushIdx((idx) => idx + 1), 260);
        }
      }
      return true;
    }

    // Play forced opponent reply automatically after 300ms
    setStatus('playing');
    const puzzleRef = activePuzzle;
    replyTimerRef.current = window.setTimeout(() => {
      const oppUci = puzzleRef.solutionUci[nextStep];
      if (!oppUci) return;
      const oppChess = new Chess(afterPlayerFen);
      const oppMv = oppChess.move({
        from: oppUci.slice(0, 2),
        to: oppUci.slice(2, 4),
        promotion: (oppUci.slice(4, 5) || undefined) as PieceType | undefined,
      });
      if (oppMv) {
        soundFX.playMove();
        const afterOppSnap: PuzzleStepSnapshot = {
          fen: oppChess.fen(),
          lastMove: {from: oppMv.from, to: oppMv.to},
          stepIdx: nextStep + 1,
        };
        setPuzzleHistory((prev) => {
          const next = [...prev, afterOppSnap];
          setHistoryCursor(next.length - 1);
          return next;
        });
      }
    }, 300);

    return true;
  };

  const handlePuzzleStepBack = () => {
    if (historyCursor <= 0) return;
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setHintTier(0);
    if (status === 'wrong') setStatus('playing');
    let turnAtCur: PieceColor = playerColor;
    try {
      turnAtCur = new Chess(fen).turn() as PieceColor;
    } catch {
      turnAtCur = playerColor;
    }
    const step = turnAtCur === playerColor && historyCursor >= 2 ? 2 : 1;
    setHistoryCursor(Math.max(0, historyCursor - step));
  };

  const handlePuzzleStepForward = () => {
    if (historyCursor >= puzzleHistory.length - 1) return;
    setHintTier(0);
    let turnAtCur: PieceColor = playerColor;
    try {
      turnAtCur = new Chess(fen).turn() as PieceColor;
    } catch {
      turnAtCur = playerColor;
    }
    const step = turnAtCur === playerColor && historyCursor + 2 < puzzleHistory.length ? 2 : 1;
    setHistoryCursor(Math.min(puzzleHistory.length - 1, historyCursor + step));
  };

  const goNextPuzzle = () => {
    const idx = filteredPuzzles.findIndex((p) => p.id === ratedPuzzle.id);
    const next = filteredPuzzles[(idx + 1) % filteredPuzzles.length];
    if (next) setActiveId(next.id);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const puzzleBubbleTone: CoachBubbleTone =
    status === 'solved'
      ? 'success'
      : status === 'wrong'
        ? 'error'
        : aiCoachHelp || hintTier >= 1
          ? 'info'
          : 'neutral';

  const puzzleBubbleMessage =
    status === 'solved'
      ? aiCoachHelp
        ? aiCoachHelp.answer
        : ratedPuzzle.explanation || 'Excellent coup tactique ! Passez au puzzle suivant.'
      : status === 'wrong'
        ? 'Ce n’est pas le coup optimal. Réessayez ou demandez un indice !'
        : aiCoachHelp
          ? aiCoachHelp.answer
          : hintTier >= 1
            ? `Indice : ${ratedPuzzle.hint}`
            : `Trait aux ${playerColor === 'w' ? 'Blancs' : 'Noirs'} · ${ratedPuzzle.title}. Trouvez le meilleur coup tactique.`;

  const activeFilterCount =
    (reviewOnly ? 1 : 0) + (themeFilter !== 'Tous' ? 1 : 0) + (levelFilter !== 'all' ? 1 : 0);

  return (
    <div className="flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] lg:h-screen">
      {/* Compact 1-Line Top Bar (Back + Mode Tabs + Filters / Coach toggle) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour à l’accueil"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          <div className="flex items-center gap-0.5 rounded-lg bg-[var(--bg-elevated)] p-0.5">
            {(
              [
                {id: 'rated', label: 'Puzzles', icon: Target},
                {id: 'rush-sprint', label: 'Rush', icon: Flame},
                {id: 'rush-survival', label: 'Survie', icon: Shield},
                {id: 'vision', label: 'Vision', icon: Compass},
              ] as const
            ).map(({id, label, icon: Icon}) => {
              const active = subMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSubMode(id);
                    if (id === 'rush-sprint' || id === 'rush-survival') setRushPhase('idle');
                    if (id === 'vision') setVisionPhase('idle');
                  }}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-fast ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {subMode === 'rated' && !showCoachBubble && (
            <button
              type="button"
              onClick={() => setShowCoachBubble(true)}
              title="Afficher le Coach"
              aria-label="Afficher le Coach"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]"
            >
              <GraduationCap className="h-4 w-4" />
            </button>
          )}
          {subMode === 'rated' && (
            <button
              type="button"
              onClick={() => setFiltersDrawerOpen(true)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-fast ${
                activeFilterCount > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Filtres</span>
              {activeFilterCount > 0 && (
                <span className="font-mono-num text-[10px]">({activeFilterCount})</span>
              )}
            </button>
          )}
        </div>
      </header>

      {/* === SUBMODE 1: RATED PUZZLES === */}
      {subMode === 'rated' && (
        <>
          {showCoachBubble && (
            <CoachBubbleTop
              headline={ratedPuzzle.theme}
              stepLabel={`#${ratedPuzzle.index} · ${ratedPuzzle.elo}`}
              message={aiCoachError ? `${puzzleBubbleMessage} (${aiCoachError})` : puzzleBubbleMessage}
              tone={puzzleBubbleTone}
              classification={status === 'solved' ? 'best' : status === 'wrong' ? 'mistake' : null}
              loading={aiCoachLoading}
              onDismiss={() => setShowCoachBubble(false)}
              rightAction={
                <button
                  type="button"
                  onClick={handleAskPuzzleCoach}
                  disabled={aiCoachLoading}
                  className="inline-flex min-h-[24px] items-center gap-1 rounded-md bg-[var(--accent-soft)] px-1.5 text-[10px] font-bold text-[var(--accent)] disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>IA</span>
                </button>
              }
            />
          )}

          {/* Center Board — 100% visible, zero clipping */}
          <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
            <div
              className={
                showCoachBubble
                  ? 'w-[min(94vw,calc(100dvh-230px),560px)]'
                  : 'w-[min(94vw,calc(100dvh-156px),600px)]'
              }
            >
              <ChessBoard2D
                fen={fen}
                orientation={playerColor}
                interactive={!isAtSolvedEnd}
                allowedColor={playerColor}
                lastMove={lastMove}
                arrows={hintArrows}
                highlightSquare={hintSquare}
                showCoordinates={settings.showCoordinates}
                animationsEnabled={settings.animationsEnabled}
                autoPromoteQueen={false}
                onMove={handleMove}
              />
            </div>
          </main>

          {/* Fixed Bottom Action Bar (5 tactile buttons: Indice | Solution | < | > | Problème suiv.) */}
          <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto grid w-full max-w-[640px] grid-cols-5 gap-1">
              <button
                type="button"
                onClick={() => setHintTier((t) => (t < 1 ? 1 : t))}
                disabled={isAtSolvedEnd}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
              >
                <Lightbulb className="h-4 w-4 text-amber-400" />
                <span>Indice</span>
              </button>

              <button
                type="button"
                onClick={() => setHintTier(2)}
                disabled={isAtSolvedEnd}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
              >
                <Eye className="h-4 w-4 text-sky-400" />
                <span>Solution</span>
              </button>

              <button
                type="button"
                onClick={handlePuzzleStepBack}
                disabled={historyCursor <= 0}
                aria-label="Coup précédent"
                title="Revenir en arrière pour revoir ou rejouer le coup"
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Préc.</span>
              </button>

              <button
                type="button"
                onClick={handlePuzzleStepForward}
                disabled={historyCursor >= puzzleHistory.length - 1}
                aria-label="Coup suivant"
                title="Avancer dans les coups joués"
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
              >
                <ChevronRight className="h-4 w-4" />
                <span>Suiv.</span>
              </button>

              <button
                type="button"
                onClick={goNextPuzzle}
                title="Passer au problème suivant"
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-fast"
                style={{
                  backgroundColor: isAtSolvedEnd ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: isAtSolvedEnd ? 'var(--accent-contrast)' : 'var(--text-primary)',
                }}
              >
                <SkipForward className="h-4 w-4" />
                <span className="truncate">Problème suiv.</span>
              </button>
            </div>
          </footer>
        </>
      )}

      {/* === SUBMODE 2 & 3: PUZZLE RUSH (SPRINT 3 MIN / SURVIVAL) === */}
      {(subMode === 'rush-sprint' || subMode === 'rush-survival') && (
        <>
          {/* Compact Top Rush HUD */}
          <div className="mx-auto flex w-full max-w-[640px] shrink-0 items-center justify-between gap-2 px-3 py-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1 font-mono-num font-extrabold text-[var(--accent)]">
                Score {rushScore}
              </span>
              <span className="flex items-center gap-0.5">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${
                      i < 3 - rushStrikes
                        ? 'fill-red-500 text-red-500'
                        : 'text-[var(--border-strong)]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono-num text-xs">
              <span
                className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-bold ${
                  subMode === 'rush-sprint' && rushTimeSec <= 20
                    ? 'text-red-400'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {subMode === 'rush-sprint' ? formatTimer(rushTimeSec) : `${activePuzzle.elo} Elo`}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Rec. {subMode === 'rush-sprint' ? puzzleRushSprintBest : puzzleRushSurvivalBest}
              </span>
            </div>
          </div>

          <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
            <div className="w-[min(94vw,calc(100dvh-204px),560px)]">
              <ChessBoard2D
                fen={fen}
                orientation={playerColor}
                interactive={rushPhase === 'playing'}
                allowedColor={playerColor}
                lastMove={lastMove}
                showCoordinates={settings.showCoordinates}
                animationsEnabled={settings.animationsEnabled}
                onMove={handleMove}
              />
            </div>
          </main>

          <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex w-full max-w-[640px] items-center justify-between gap-2">
              {rushPhase === 'playing' ? (
                <>
                  <div className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">
                      {playerColor === 'w' ? 'Blancs' : 'Noirs'}
                    </strong>{' '}
                    · {activePuzzle.theme} ({activePuzzle.elo})
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {rushHistory.slice(-6).map((item, idx) => (
                      <span
                        key={idx}
                        className={`flex h-6 w-6 items-center justify-center rounded text-[11px] font-bold ${
                          item === 'ok'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {item === 'ok' ? '✓' : '✕'}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => startRush(subMode)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-fast"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  {rushPhase === 'over' ? (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      Rejouer ({rushScore} résolu{rushScore > 1 ? 's' : ''})
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Lancer {subMode === 'rush-sprint' ? 'le Sprint 3 min' : 'la Survie'}
                    </>
                  )}
                </button>
              )}
            </div>
          </footer>
        </>
      )}

      {/* === SUBMODE 4: VISION / COORDINATES TRAINER (30s) === */}
      {subMode === 'vision' && (
        <>
          <div className="mx-auto flex w-full max-w-[640px] shrink-0 items-center justify-between gap-2 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2 font-mono-num">
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-extrabold text-[var(--accent)]">
                {visionScore} cases
              </span>
              <span className="text-[var(--text-secondary)]">
                {visionScore + visionMistakes > 0
                  ? `${Math.round((visionScore / (visionScore + visionMistakes)) * 100)}%`
                  : '—'}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono-num">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-bold text-[var(--text-primary)]">
                <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
                {visionSec}s
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Rec. {visionBest}</span>
            </div>
          </div>

          <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
            <div className="relative w-[min(94vw,calc(100dvh-204px),560px)]">
              <ChessBoard2D
                fen="8/8/8/8/8/8/8/8 w - - 0 1"
                orientation={visionColor}
                interactive={false}
                showCoordinates={visionPhase !== 'playing'}
                onSquareClick={handleVisionClick}
                squareFeedback={visionFeedback}
              />
              {visionPhase === 'playing' && (
                <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
                  <span className="rounded-2xl bg-black/55 px-6 py-3 font-mono-num text-5xl font-extrabold text-white shadow-2xl backdrop-blur-xs">
                    {visionTarget}
                  </span>
                </div>
              )}
            </div>
          </main>

          <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex w-full max-w-[640px] items-center gap-2">
              {visionPhase === 'playing' ? (
                <div className="flex w-full items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Cliquez sur la case :</span>
                  <span className="font-mono-num text-xl font-extrabold text-[var(--accent)]">
                    {visionTarget}
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setVisionColor((c) => (c === 'w' ? 'b' : 'w'))}
                    className="min-h-[46px] shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {visionColor === 'w' ? 'Blancs' : 'Noirs'}
                  </button>
                  <button
                    type="button"
                    onClick={startVision}
                    className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-fast"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {visionPhase === 'over'
                      ? `Relancer (${visionScore} trouvées)`
                      : 'Démarrer Vision (30s)'}
                  </button>
                </>
              )}
            </div>
          </footer>
        </>
      )}

      {/* Filters & 548-Puzzle Catalogue Modal Drawer */}
      {filtersDrawerOpen && subMode === 'rated' && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
          onClick={() => setFiltersDrawerOpen(false)}
        >
          <div
            className="flex max-h-[84dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Filtres & Catalogue ({filteredPuzzles.length}/{allPuzzles.length}
                  {packLoaded ? ' · CC0' : ''})
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Elo Tactique <strong className="font-mono-num text-[var(--accent)]">{puzzleElo}</strong> ·{' '}
                  {solvedPuzzleIds.length} résolus · Série {puzzleStreak}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFiltersDrawerOpen(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
              {/* Elo Levels */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">Niveau Elo</p>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      {id: 'all', label: 'Tous'},
                      {id: 'novice', label: '400-700'},
                      {id: 'beginner', label: '700-1k'},
                      {id: 'inter', label: '1k-1.3k'},
                      {id: 'club', label: '1300+'},
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => {
                        setLevelFilter(lvl.id);
                        setCatalogPage(0);
                      }}
                      className={`min-h-[34px] rounded-lg border text-[11px] font-semibold transition-fast ${
                        levelFilter === lvl.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Themes + Review Queue */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  Thèmes & File de révision
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewOnly((r) => !r);
                      setCatalogPage(0);
                    }}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-fast ${
                      reviewOnly
                        ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <RefreshCw className="h-3 w-3" />
                    À revoir ({reviewPuzzleIds.length})
                  </button>
                  {THEMES_FILTER.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setThemeFilter(t);
                        setCatalogPage(0);
                      }}
                      className={`min-h-[32px] rounded-lg border px-2.5 text-[11px] font-semibold transition-fast ${
                        themeFilter === t
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paginated Catalogue Grid */}
              {(() => {
                const pageSize = 48;
                const totalPages = Math.max(1, Math.ceil(filteredPuzzles.length / pageSize));
                const safePage = Math.min(catalogPage, totalPages - 1);
                const visibleSlice = filteredPuzzles.slice(
                  safePage * pageSize,
                  (safePage + 1) * pageSize
                );

                return (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Problèmes ({filteredPuzzles.length})
                      </span>
                      {totalPages > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={safePage === 0}
                            onClick={() => setCatalogPage((p) => Math.max(0, p - 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] disabled:opacity-40"
                            aria-label="Page précédente"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-1 font-mono-num text-[11px] text-[var(--text-muted)]">
                            {safePage + 1}/{totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages - 1}
                            onClick={() => setCatalogPage((p) => Math.min(totalPages - 1, p + 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] disabled:opacity-40"
                            aria-label="Page suivante"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {visibleSlice.length === 0 ? (
                      <p className="py-6 text-center text-[var(--text-muted)]">
                        Aucun puzzle ne correspond à ce filtre.
                      </p>
                    ) : (
                      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                        {visibleSlice.map((p) => {
                          const isSolved = solvedPuzzleIds.includes(p.id);
                          const isReview = reviewSet.has(p.id);
                          const isActive = p.id === ratedPuzzle.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setActiveId(p.id);
                                setFiltersDrawerOpen(false);
                              }}
                              className={`flex h-9 items-center justify-center rounded-lg border font-mono-num text-xs font-bold transition-fast ${
                                isActive
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                                  : isReview
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                    : isSolved
                                      ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                              }`}
                              title={`#${p.index} ${p.title} (${p.elo} Elo)`}
                            >
                              {p.index}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
