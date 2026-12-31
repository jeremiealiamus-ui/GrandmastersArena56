import React, {useEffect, useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Heart,
  Lightbulb,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Timer,
  Trophy,
  XCircle,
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
}) => {
  const [subMode, setSubMode] = useState<TrainingSubMode>('rated');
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

  const [fen, setFen] = useState<string>(activePuzzle.fen);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [aiCoachHelp, setAiCoachHelp] = useState<CoachAskResponse | null>(null);
  const [aiCoachLoading, setAiCoachLoading] = useState<boolean>(false);
  const [aiCoachError, setAiCoachError] = useState<string | null>(null);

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
    setFen(activePuzzle.fen);
    setStepIdx(0);
    setStatus('playing');
    setHintTier(0);
    setAiCoachHelp(null);
    setAiCoachError(null);
    // Highlight opponent's triggering move on Lichess CC0 puzzles so the player sees what just happened
    if (activePuzzle.setupMoveUci && activePuzzle.setupMoveUci.length >= 4) {
      setLastMove({
        from: activePuzzle.setupMoveUci.slice(0, 2),
        to: activePuzzle.setupMoveUci.slice(2, 4),
      });
    } else {
      setLastMove(null);
    }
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
    if (aiCoachHelp?.arrows?.length && (status === 'solved' || status === 'wrong')) {
      merged.push(...aiCoachHelp.arrows);
    }
    if (hintTier >= 2 && status !== 'solved') {
      const expected = activePuzzle.solutionUci[stepIdx];
      if (expected) {
        merged.push({from: expected.slice(0, 2), to: expected.slice(2, 4), kind: 'opportunity'});
      }
    }
    return merged;
  }, [subMode, hintTier, status, activePuzzle, stepIdx, aiCoachHelp]);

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
    if (subMode !== 'rated' || hintTier !== 1 || status === 'solved') return null;
    const expected = activePuzzle.solutionUci[stepIdx];
    return expected ? expected.slice(0, 2) : null;
  }, [subMode, hintTier, status, activePuzzle, stepIdx]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (status === 'solved') return false;
    if ((subMode === 'rush-sprint' || subMode === 'rush-survival') && rushPhase !== 'playing') {
      return false;
    }

    const chess = new Chess(fen);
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

    soundFX.playMove();
    const afterPlayerFen = chess.fen();
    setFen(afterPlayerFen);
    setLastMove({from, to});
    setHintTier(0);

    const nextStep = stepIdx + 1;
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
          window.setTimeout(() => setRushIdx((idx) => idx + 1), 260);
        }
      }
      return true;
    }

    // Play forced opponent reply automatically after 300ms
    setStatus('playing');
    setStepIdx(nextStep);
    window.setTimeout(() => {
      const oppUci = activePuzzle.solutionUci[nextStep];
      if (!oppUci) return;
      const oppChess = new Chess(afterPlayerFen);
      const oppMv = oppChess.move({
        from: oppUci.slice(0, 2),
        to: oppUci.slice(2, 4),
        promotion: (oppUci.slice(4, 5) || undefined) as PieceType | undefined,
      });
      if (oppMv) {
        soundFX.playMove();
        setFen(oppChess.fen());
        setLastMove({from: oppMv.from, to: oppMv.to});
        setStepIdx(nextStep + 1);
      }
    }, 300);

    return true;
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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 py-4 pb-24 sm:px-6 lg:pb-8">
      {/* Mode Switcher Bar (Chess.com Puzzles Hub) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Puzzles, Rush & Vision
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Elo Tactique <strong className="font-mono-num text-[var(--accent)]">{puzzleElo}</strong> ·{' '}
            <strong className="font-mono-num text-[var(--text-primary)]">
              {solvedPuzzleIds.length}/{allPuzzles.length}
            </strong>{' '}
            résolus · Série{' '}
            <strong className="font-mono-num text-[var(--text-primary)]">{puzzleStreak}</strong>
            {reviewPuzzleIds.length > 0 && (
              <>
                {' '}·{' '}
                <strong className="font-mono-num text-amber-400">
                  {reviewPuzzleIds.length} à revoir
                </strong>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {(
            [
              {id: 'rated', label: `${allPuzzles.length} Puzzles`, icon: Target},
              {id: 'rush-sprint', label: 'Rush 3 min', icon: Flame},
              {id: 'rush-survival', label: 'Survie', icon: Shield},
              {id: 'vision', label: 'Vision 30s', icon: Compass},
            ] as const
          ).map(({id, label, icon: Icon}) => {
            const active = subMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSubMode(id);
                  if (id === 'rush-sprint' || id === 'rush-survival') {
                    setRushPhase('idle');
                  }
                  if (id === 'vision') {
                    setVisionPhase('idle');
                  }
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-fast ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* === SUBMODE 1: RATED PUZZLES + REVIEW QUEUE === */}
      {subMode === 'rated' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setReviewOnly((r) => !r);
                  setCatalogPage(0);
                }}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-fast ${
                  reviewOnly
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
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
                  className={`min-h-[36px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-fast ${
                    themeFilter === t
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
              {(
                [
                  {id: 'all', label: 'Tous'},
                  {id: 'novice', label: '400–700'},
                  {id: 'beginner', label: '700–1000'},
                  {id: 'inter', label: '1000–1300'},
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
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-fast ${
                    levelFilter === lvl.id
                      ? 'bg-[var(--bg-elevated)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,560px)_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="w-full max-w-[min(96vw,560px)]">
                <ChessBoard2D
                  fen={fen}
                  orientation={playerColor}
                  interactive={status !== 'solved'}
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
            </div>

            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-[var(--accent)]">
                      Puzzle #{ratedPuzzle.index} · {ratedPuzzle.theme}
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-[var(--text-primary)]">
                      {ratedPuzzle.title}
                    </h2>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-[var(--text-secondary)]">
                    {ratedPuzzle.elo} Elo
                  </span>
                </div>

                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Trait aux{' '}
                  <strong className="text-[var(--text-primary)]">
                    {playerColor === 'w' ? 'Blancs' : 'Noirs'}
                  </strong>{' '}
                  · Trouvez le meilleur coup tactique.
                </p>

                {status === 'wrong' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-400">
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>Ce n’est pas le coup optimal. Réessayez ou utilisez un indice !</span>
                  </div>
                )}

                {status === 'solved' && (
                  <div className="mt-3 space-y-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs">
                    <div className="flex items-center gap-2 font-bold text-[var(--accent)]">
                      <CheckCircle2 className="h-4 w-4" />
                      Puzzle résolu !
                    </div>
                    <p className="leading-relaxed text-[var(--text-primary)]">{ratedPuzzle.explanation}</p>
                  </div>
                )}

                {hintTier >= 1 && status !== 'solved' && (
                  <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-300">
                    <strong>Indice : </strong>
                    {ratedPuzzle.hint}
                  </div>
                )}

                {aiCoachHelp && (
                  <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--bg-elevated)]/80 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[var(--accent)]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Coach IA · {aiCoachHelp.concept || ratedPuzzle.theme}
                      </span>
                    </div>
                    <p className="leading-relaxed text-[var(--text-primary)]">{aiCoachHelp.answer}</p>
                    {aiCoachHelp.suggestedLine && status === 'solved' && (
                      <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                        Suite : {aiCoachHelp.suggestedLine}
                      </p>
                    )}
                  </div>
                )}

                {aiCoachError && (
                  <p className="mt-2 text-[11px] text-amber-400">{aiCoachError}</p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2">
                  {status !== 'solved' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setHintTier((t) => (t < 2 ? ((t + 1) as 1 | 2) : 2))}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
                      >
                        <Lightbulb className="h-4 w-4 text-[var(--accent)]" />
                        {hintTier === 0 ? 'Indice (pièce)' : 'Flèche solution'}
                      </button>
                      <button
                        type="button"
                        onClick={handleAskPuzzleCoach}
                        disabled={aiCoachLoading}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent)] hover:brightness-110 disabled:opacity-60 transition-fast"
                      >
                        {aiCoachLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        Indice Coach IA
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFen(ratedPuzzle.fen);
                          setStepIdx(0);
                          setStatus('playing');
                          setHintTier(0);
                          setAiCoachHelp(null);
                          setLastMove(
                            ratedPuzzle.setupMoveUci
                              ? {
                                  from: ratedPuzzle.setupMoveUci.slice(0, 2),
                                  to: ratedPuzzle.setupMoveUci.slice(2, 4),
                                }
                              : null
                          );
                        }}
                        className="col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Réinitialiser le problème
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleAskPuzzleCoach}
                        disabled={aiCoachLoading}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent)] hover:brightness-110 disabled:opacity-60 transition-fast"
                      >
                        {aiCoachLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        Expliquer (Coach IA)
                      </button>
                      <button
                        type="button"
                        onClick={goNextPuzzle}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition-fast"
                        style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                      >
                        Suivant
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Paginated Puzzles Grid */}
              {(() => {
                const pageSize = 48;
                const totalPages = Math.max(1, Math.ceil(filteredPuzzles.length / pageSize));
                const safePage = Math.min(catalogPage, totalPages - 1);
                const visibleSlice = filteredPuzzles.slice(
                  safePage * pageSize,
                  (safePage + 1) * pageSize
                );

                return (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <Target className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Catalogue ({filteredPuzzles.length} problèmes{packLoaded ? ' · CC0' : ''})
                      </span>
                      {totalPages > 1 ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={safePage === 0}
                            onClick={() => setCatalogPage((p) => Math.max(0, p - 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-40"
                            aria-label="Page précédente"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-1.5 font-mono-num text-[11px] text-[var(--text-muted)]">
                            {safePage + 1}/{totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages - 1}
                            onClick={() => setCatalogPage((p) => Math.min(totalPages - 1, p + 1))}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-40"
                            aria-label="Page suivante"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">Vert = résolu · Or = à revoir</span>
                      )}
                    </div>

                    {visibleSlice.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                        {reviewOnly
                          ? 'Aucun puzzle en attente dans votre file « À revoir ».'
                          : 'Aucun puzzle ne correspond à ce filtre.'}
                      </p>
                    ) : (
                      <div className="grid max-h-[250px] grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-8">
                        {visibleSlice.map((p) => {
                          const isSolved = solvedPuzzleIds.includes(p.id);
                          const isReview = reviewSet.has(p.id);
                          const isActive = p.id === ratedPuzzle.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setActiveId(p.id)}
                              className={`flex h-10 items-center justify-center rounded-lg border font-mono-num text-xs font-bold transition-fast ${
                                isActive
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                                  : isReview
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                    : isSolved
                                      ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
        </>
      )}

      {/* === SUBMODE 2 & 3: PUZZLE RUSH (SPRINT 3 MIN / SURVIVAL) === */}
      {(subMode === 'rush-sprint' || subMode === 'rush-survival') && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,560px)_1fr]">
          <div className="flex flex-col items-center gap-2">
            <div className="w-full max-w-[min(96vw,560px)]">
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
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {subMode === 'rush-sprint' ? (
                  <Flame className="h-5 w-5 text-amber-400" />
                ) : (
                  <Shield className="h-5 w-5 text-[var(--accent)]" />
                )}
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {subMode === 'rush-sprint' ? 'Puzzle Rush · Sprint 3 min' : 'Puzzle Rush · Survie'}
                </h2>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[var(--text-muted)]">
                Record :{' '}
                <strong className="text-[var(--accent)]">
                  {subMode === 'rush-sprint' ? puzzleRushSprintBest : puzzleRushSurvivalBest}
                </strong>
              </span>
            </div>

            {/* Score + Lives + Timer Row */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">Score</p>
                <p className="font-mono-num text-2xl font-extrabold text-[var(--accent)]">
                  {rushScore}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">Vies</p>
                <div className="mt-1.5 flex items-center justify-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <Heart
                      key={i}
                      className={`h-5 w-5 ${
                        i < 3 - rushStrikes ? 'fill-red-500 text-red-500' : 'text-[var(--border-strong)]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">
                  {subMode === 'rush-sprint' ? 'Chrono' : 'Niveau'}
                </p>
                <p
                  className={`font-mono-num text-xl font-extrabold ${
                    subMode === 'rush-sprint' && rushTimeSec <= 20
                      ? 'text-red-400'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {subMode === 'rush-sprint' ? formatTimer(rushTimeSec) : activePuzzle.elo}
                </p>
              </div>
            </div>

            {rushPhase === 'idle' && (
              <div className="space-y-4 py-4">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {subMode === 'rush-sprint'
                    ? 'Résolvez un maximum de problèmes tactiques de difficulté croissante en 3 minutes ! Trois erreurs mettent fin à la série.'
                    : 'Prenez votre temps et gravissez tous les niveaux de 600 à 2200 Elo sans limite de chrono. Trois erreurs mettent fin à la survie.'}
                </p>
                <button
                  type="button"
                  onClick={() => startRush(subMode)}
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-fast"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Lancer {subMode === 'rush-sprint' ? 'le Sprint 3 min' : 'la Survie'}
                </button>
              </div>
            )}

            {rushPhase === 'playing' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Trait aux {playerColor === 'w' ? 'Blancs' : 'Noirs'} · {activePuzzle.elo} Elo
                  </p>
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    Thème : {activePuzzle.theme} — jouez le meilleur coup !
                  </p>
                </div>

                {/* Chess.com Green/Red Rush History Strip */}
                {rushHistory.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rushHistory.map((item, idx) => (
                      <span
                        key={idx}
                        className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold ${
                          item === 'ok'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {item === 'ok' ? '✓' : '✕'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {rushPhase === 'over' && (
              <div className="space-y-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-4 text-center">
                <Trophy className="mx-auto h-7 w-7 text-[var(--accent)]" />
                <p className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Série terminée · {rushScore} résolu{rushScore > 1 ? 's' : ''} !
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Record personnel :{' '}
                  <strong className="font-mono-num text-[var(--text-primary)]">
                    {Math.max(
                      rushScore,
                      subMode === 'rush-sprint' ? puzzleRushSprintBest : puzzleRushSurvivalBest
                    )}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => startRush(subMode)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold transition-fast"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  <RotateCcw className="h-4 w-4" />
                  Rejouer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* === SUBMODE 4: VISION / COORDINATES TRAINER (30s) === */}
      {subMode === 'vision' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,560px)_1fr]">
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-full max-w-[min(96vw,560px)]">
              <ChessBoard2D
                fen="8/8/8/8/8/8/8/8 w - - 0 1"
                orientation={visionColor}
                interactive={false}
                showCoordinates={visionPhase !== 'playing'}
                onSquareClick={handleVisionClick}
                squareFeedback={visionFeedback}
              />

              {/* Centered Big Target Coordinate Overlay while playing (Chess.com Vision) */}
              {visionPhase === 'playing' && (
                <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
                  <span className="rounded-2xl bg-black/55 px-6 py-3 font-mono-num text-5xl font-extrabold text-white shadow-2xl backdrop-blur-xs">
                    {visionTarget}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Entraînement Vision (Coordonnées)
                </h2>
              </div>
              <span className="font-mono-num text-xs text-[var(--text-muted)]">
                Record : <strong className="text-[var(--accent)]">{visionBest}</strong>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">Trouvées</p>
                <p className="font-mono-num text-2xl font-extrabold text-[var(--accent)]">
                  {visionScore}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">Précision</p>
                <p className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                  {visionScore + visionMistakes > 0
                    ? `${Math.round((visionScore / (visionScore + visionMistakes)) * 100)}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-center">
                <p className="text-[11px] text-[var(--text-muted)]">Temps</p>
                <p className="inline-flex items-center gap-1 font-mono-num text-xl font-extrabold text-[var(--text-primary)]">
                  <Timer className="h-4 w-4 text-[var(--accent)]" />
                  {visionSec}s
                </p>
              </div>
            </div>

            {visionPhase !== 'playing' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  {(
                    [
                      {id: 'w', label: 'Vue Blancs'},
                      {id: 'b', label: 'Vue Noirs'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVisionColor(opt.id)}
                      className={`min-h-[42px] flex-1 rounded-xl border text-xs font-semibold transition-fast ${
                        visionColor === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {visionPhase === 'over' && (
                  <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3.5 text-center text-xs">
                    <p className="font-display text-base font-bold text-[var(--text-primary)]">
                      Temps écoulé ! {visionScore} cases trouvées
                    </p>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      {visionMistakes} erreur{visionMistakes > 1 ? 's' : ''} · Record :{' '}
                      <strong className="font-mono-num">{Math.max(visionBest, visionScore)}</strong>
                    </p>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Les coordonnées sont masquées pendant le défi : cliquez le plus vite possible sur la case affichée au centre de l’échiquier pendant 30 secondes.
                </p>

                <button
                  type="button"
                  onClick={startVision}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-fast"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  <Play className="h-4 w-4 fill-current" />
                  {visionPhase === 'over' ? 'Relancer 30 secondes' : 'Démarrer le défi Vision (30 s)'}
                </button>
              </div>
            )}

            {visionPhase === 'playing' && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-center">
                <p className="text-xs text-[var(--text-muted)]">Cliquez sur la case</p>
                <p className="mt-1 font-mono-num text-4xl font-extrabold text-[var(--accent)]">
                  {visionTarget}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
