import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  Lightbulb,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {REPERTOIRE_LINES} from '../data/repertoire';
import type {AppSettings, BoardArrow, PieceType, RepertoireLine} from '../types/chess';
import {soundFX} from '../utils/sound';
import {ChessBoard2D} from './ChessBoard2D';
import {CoachBubbleTop, type CoachBubbleTone} from './CoachBubbleTop';

interface RepertoireViewProps {
  mastery: Record<string, {drillsCompleted: number; coachGames: number}>;
  settings: AppSettings;
  onCompleteDrill: (repertoireId: string) => void;
  onTrainWithCoach: (line: RepertoireLine) => void;
}

export const RepertoireView: React.FC<RepertoireViewProps> = ({
  mastery,
  settings,
  onCompleteDrill,
  onTrainWithCoach,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | 'opening' | 'defense'>('all');
  const [colorFilter, setColorFilter] = useState<'all' | 'w' | 'b'>('all');
  // null = State 1 (Catalogue only, no board below); string = State 2 (Locked fullscreen lesson)
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const filteredLines = useMemo(() => {
    return REPERTOIRE_LINES.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (colorFilter !== 'all' && r.playerColor !== colorFilter) return false;
      return true;
    });
  }, [catFilter, colorFilter]);

  const activeLine = useMemo<RepertoireLine | null>(() => {
    if (!activeLessonId) return null;
    return REPERTOIRE_LINES.find((r) => r.id === activeLessonId) ?? null;
  }, [activeLessonId]);

  type LessonStepSnapshot = {
    fen: string;
    lastMove: {from: string; to: string} | null;
    stepIdx: number;
  };

  // Interactive Guided Drill State
  const [lessonHistory, setLessonHistory] = useState<LessonStepSnapshot[]>(() => [
    {fen: new Chess().fen(), lastMove: null, stepIdx: 0},
  ]);
  const [historyCursor, setHistoryCursor] = useState<number>(0);
  const [showGuideArrow, setShowGuideArrow] = useState<boolean>(true);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [forceHintArrow, setForceHintArrow] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>('');
  const [feedbackTone, setFeedbackTone] = useState<CoachBubbleTone>('neutral');
  const [completed, setCompleted] = useState<boolean>(false);
  const replyTimerRef = useRef<number | null>(null);

  const currentSnap = lessonHistory[historyCursor] ?? lessonHistory[0];
  const fen = currentSnap?.fen ?? new Chess().fen();
  const lastMove = currentSnap?.lastMove ?? null;
  const stepIdx = currentSnap?.stepIdx ?? 0;
  const isAtCompletedEnd = completed && historyCursor === lessonHistory.length - 1;
  const minHistoryCursor =
    activeLine?.playerColor === 'b' && lessonHistory.length > 1 ? 1 : 0;

  // Reset drill when entering a lesson
  useEffect(() => {
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    if (!activeLine) return;
    const startFen = new Chess().fen();
    setLessonHistory([{fen: startFen, lastMove: null, stepIdx: 0}]);
    setHistoryCursor(0);
    setCompleted(false);
    setHintSquare(null);
    setForceHintArrow(false);
    setSheetOpen(false);
    setFeedbackTone('info');
    setFeedback(
      activeLine.playerColor === 'w'
        ? `Objectif : jouez le premier coup théorique des Blancs (${activeLine.movesSan[0]}).`
        : 'Les Blancs ouvrent automatiquement — préparez votre réponse théorique.'
    );

    if (activeLine.playerColor === 'b' && activeLine.movesSan.length > 0) {
      replyTimerRef.current = window.setTimeout(() => {
        const c = new Chess();
        const mv = c.move(activeLine.movesSan[0]);
        if (mv) {
          soundFX.playMove();
          setLessonHistory([
            {fen: startFen, lastMove: null, stepIdx: 0},
            {fen: c.fen(), lastMove: {from: mv.from, to: mv.to}, stepIdx: 1},
          ]);
          setHistoryCursor(1);
          setFeedbackTone('info');
          setFeedback(`Les Blancs jouent ${mv.san}. Répondez selon ${activeLine.name}.`);
        }
      }, 360);
    }
    return () => {
      if (replyTimerRef.current) {
        window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = null;
      }
    };
  }, [activeLine]);

  const expectedMoveInfo = useMemo(() => {
    if (!activeLine || isAtCompletedEnd || stepIdx >= activeLine.movesSan.length) return null;
    const c = new Chess(fen);
    const san = activeLine.movesSan[stepIdx];
    const legal = c.moves({verbose: true}).find((m) => m.san === san);
    if (!legal) return null;
    return {san, from: legal.from, to: legal.to};
  }, [fen, stepIdx, activeLine, isAtCompletedEnd]);

  const drillArrows = useMemo<BoardArrow[]>(() => {
    if ((!showGuideArrow && !forceHintArrow) || !expectedMoveInfo) return [];
    return [
      {
        from: expectedMoveInfo.from,
        to: expectedMoveInfo.to,
        kind: 'theory',
        label: expectedMoveInfo.san,
      },
    ];
  }, [showGuideArrow, forceHintArrow, expectedMoveInfo]);

  const handleDrillMove = (from: string, to: string, promotion?: PieceType) => {
    if (!activeLine || isAtCompletedEnd || !expectedMoveInfo) return false;
    const chess = new Chess(fen);
    if (chess.turn() !== activeLine.playerColor) return false;
    const mv = chess.move({from, to, promotion});
    if (!mv) return false;

    if (mv.san !== expectedMoveInfo.san) {
      soundFX.playError();
      setFeedbackTone('error');
      setFeedback(
        `Déviation (${mv.san}). Ici, la ligne théorique joue ${expectedMoveInfo.san} (${expectedMoveInfo.from}→${expectedMoveInfo.to}).`
      );
      return false;
    }

    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }

    soundFX.playMove();
    const afterPlayerFen = chess.fen();
    const nextIdx = stepIdx + 1;
    const truncated = lessonHistory.slice(0, historyCursor + 1);
    const afterPlayerHistory: LessonStepSnapshot[] = [
      ...truncated,
      {fen: afterPlayerFen, lastMove: {from: mv.from, to: mv.to}, stepIdx: nextIdx},
    ];
    setLessonHistory(afterPlayerHistory);
    setHistoryCursor(afterPlayerHistory.length - 1);
    setHintSquare(null);
    setForceHintArrow(false);

    if (nextIdx >= activeLine.movesSan.length) {
      setCompleted(true);
      soundFX.playSuccess();
      setFeedbackTone('success');
      setFeedback(`Ligne maîtrisée ! Vous connaissez les coups clés de ${activeLine.name}.`);
      onCompleteDrill(activeLine.id);
      return true;
    }

    setCompleted(false);
    const principleTip =
      activeLine.principles[Math.floor(nextIdx / 2) % activeLine.principles.length];
    setFeedbackTone('success');
    setFeedback(`Bien joué (${mv.san}) ! ${principleTip}`);

    // Auto-play opponent's next theoretical reply
    const lineRef = activeLine;
    replyTimerRef.current = window.setTimeout(() => {
      const oppChess = new Chess(afterPlayerFen);
      const oppSan = lineRef.movesSan[nextIdx];
      if (!oppSan) return;
      const oppMv = oppChess.move(oppSan);
      if (oppMv) {
        soundFX.playMove();
        const afterOppIdx = nextIdx + 1;
        const afterOppSnap: LessonStepSnapshot = {
          fen: oppChess.fen(),
          lastMove: {from: oppMv.from, to: oppMv.to},
          stepIdx: afterOppIdx,
        };
        setLessonHistory((prev) => {
          const next = [...prev, afterOppSnap];
          setHistoryCursor(next.length - 1);
          return next;
        });
        if (afterOppIdx >= lineRef.movesSan.length) {
          setCompleted(true);
          soundFX.playSuccess();
          setFeedbackTone('success');
          setFeedback('Ligne complète ! Passez en partie réelle contre un bot avec « Pratiquer ».');
          onCompleteDrill(lineRef.id);
        }
      }
    }, 380);

    return true;
  };

  const handleLessonStepBack = () => {
    if (!activeLine || historyCursor <= minHistoryCursor) return;
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setHintSquare(null);
    setForceHintArrow(false);
    let turnAtCur = activeLine.playerColor;
    try {
      turnAtCur = new Chess(fen).turn();
    } catch {
      turnAtCur = activeLine.playerColor;
    }
    const step = turnAtCur === activeLine.playerColor && historyCursor - 2 >= minHistoryCursor ? 2 : 1;
    const nextCursor = Math.max(minHistoryCursor, historyCursor - step);
    setHistoryCursor(nextCursor);
    setFeedbackTone('info');
    setFeedback('Position précédente — rejouez le coup ou avancez avec Suiv.');
  };

  const handleLessonStepForward = () => {
    if (!activeLine || historyCursor >= lessonHistory.length - 1) return;
    setHintSquare(null);
    setForceHintArrow(false);
    let turnAtCur = activeLine.playerColor;
    try {
      turnAtCur = new Chess(fen).turn();
    } catch {
      turnAtCur = activeLine.playerColor;
    }
    const step =
      turnAtCur === activeLine.playerColor && historyCursor + 2 < lessonHistory.length ? 2 : 1;
    setHistoryCursor(Math.min(lessonHistory.length - 1, historyCursor + step));
  };

  const resetDrill = () => {
    if (!activeLine) return;
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    const startFen = new Chess().fen();
    setLessonHistory([{fen: startFen, lastMove: null, stepIdx: 0}]);
    setHistoryCursor(0);
    setCompleted(false);
    setHintSquare(null);
    setForceHintArrow(false);
    setFeedbackTone('info');
    setFeedback(
      activeLine.playerColor === 'w'
        ? `C'est reparti : jouez ${activeLine.movesSan[0]} avec les Blancs.`
        : 'Les Blancs ouvrent — préparez votre réponse.'
    );
    if (activeLine.playerColor === 'b' && activeLine.movesSan.length > 0) {
      const lineRef = activeLine;
      replyTimerRef.current = window.setTimeout(() => {
        const c = new Chess();
        const mv = c.move(lineRef.movesSan[0]);
        if (mv) {
          soundFX.playMove();
          setLessonHistory([
            {fen: startFen, lastMove: null, stepIdx: 0},
            {fen: c.fen(), lastMove: {from: mv.from, to: mv.to}, stepIdx: 1},
          ]);
          setHistoryCursor(1);
          setFeedback(`Les Blancs jouent ${mv.san}. Répondez selon ${lineRef.name}.`);
        }
      }, 260);
    }
  };

  const handleHint = () => {
    if (!expectedMoveInfo) return;
    setHintSquare(expectedMoveInfo.from);
    setForceHintArrow(true);
    setFeedbackTone('info');
    setFeedback(
      `Indice : déplacez la pièce en ${expectedMoveInfo.from} vers ${expectedMoveInfo.to} (${expectedMoveInfo.san}).`
    );
  };

  // ==================== ÉTAT 2 : LEÇON PLEIN ÉCRAN VERROUILLÉE (0 SCROLL) ====================
  if (activeLine) {
    const totalSteps = activeLine.movesSan.length;
    const currentStep = Math.min(stepIdx, totalSteps);
    const shortTitle = activeLine.name.replace(/\s*\([^)]*\)\s*/g, '').trim();

    return (
      <div className="fixed inset-0 z-40 flex h-[100dvh] flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] lg:static lg:z-auto lg:h-screen">
        {/* Top Bar (1 compact line) */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 sm:px-4">
          <button
            type="button"
            onClick={() => setActiveLessonId(null)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Cours</span>
          </button>

          <div className="flex min-w-0 items-center gap-1.5 text-center">
            <span className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
              {shortTitle}
            </span>
            <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--text-muted)]">
              {activeLine.eco}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-1 font-mono-num text-[11px] font-bold text-[var(--accent)]">
              {currentStep}/{totalSteps}
            </span>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
            >
              <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Fiche</span>
            </button>
          </div>
        </header>

        {/* Top Coach Bubble */}
        <CoachBubbleTop
          message={feedback}
          tone={feedbackTone}
          stepLabel={`Étape ${currentStep}/${totalSteps}`}
          classification={completed ? 'best' : feedbackTone === 'error' ? 'inaccuracy' : null}
          moreLabel="Fiche"
          onOpenMore={() => setSheetOpen(true)}
        />

        {/* Center Board — 100% visible, centered, touch-action: none */}
        <div className="flex min-h-0 flex-1 items-center justify-center px-2 py-1">
          <div className="w-[min(94vw,calc(100dvh-232px),560px)]">
            <ChessBoard2D
              fen={fen}
              orientation={activeLine.playerColor}
              interactive={!isAtCompletedEnd}
              allowedColor={activeLine.playerColor}
              lastMove={lastMove}
              arrows={drillArrows}
              highlightSquare={hintSquare}
              showCoordinates={settings.showCoordinates}
              autoPromoteQueen={settings.autoPromoteQueen}
              animationsEnabled={settings.animationsEnabled}
              onMove={handleDrillMove}
            />
          </div>
        </div>

        {/* Fixed Bottom Action Bar (6 tactile buttons: Flèche | Indice | < | > | Refaire | Pratiquer) */}
        <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto grid w-full max-w-[640px] grid-cols-6 gap-1">
            <button
              type="button"
              onClick={() => {
                setShowGuideArrow((v) => !v);
                setForceHintArrow(false);
              }}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold transition-fast ${
                showGuideArrow
                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>Flèche</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={isAtCompletedEnd}
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45 transition-fast"
            >
              <Lightbulb className="h-4 w-4 text-amber-400" />
              <span>Indice</span>
            </button>

            <button
              type="button"
              onClick={handleLessonStepBack}
              disabled={historyCursor <= minHistoryCursor}
              aria-label="Coup précédent"
              title="Revenir en arrière pour revoir ou rejouer le coup"
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Préc.</span>
            </button>

            <button
              type="button"
              onClick={handleLessonStepForward}
              disabled={historyCursor >= lessonHistory.length - 1}
              aria-label="Coup suivant"
              title="Avancer dans les coups de la leçon"
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
            >
              <ChevronRight className="h-4 w-4" />
              <span>Suiv.</span>
            </button>

            <button
              type="button"
              onClick={resetDrill}
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Refaire</span>
            </button>

            <button
              type="button"
              onClick={() => onTrainWithCoach(activeLine)}
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-fast"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              <Sparkles className="h-4 w-4" />
              <span className="truncate">Pratiquer</span>
            </button>
          </div>
        </footer>

        {/* Fiche Modal (Bonnes manières, Pièges à éviter, Ligne principale) */}
        {sheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4"
            onClick={() => setSheetOpen(false)}
          >
            <div
              className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <p className="text-[11px] font-semibold text-[var(--accent)]">
                    {activeLine.category === 'opening' ? 'Ouverture' : 'Défense'} ·{' '}
                    {activeLine.playerColor === 'w' ? 'Blancs' : 'Noirs'} · {activeLine.eco}
                  </p>
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {activeLine.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Fermer la fiche"
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <p className="leading-relaxed text-[var(--text-secondary)]">{activeLine.summary}</p>

                <div>
                  <p className="text-[11px] font-semibold text-[var(--text-muted)]">Ligne principale</p>
                  <p className="mt-1 rounded-xl bg-[var(--bg-elevated)] p-2.5 font-mono-num text-xs text-[var(--text-primary)]">
                    {activeLine.movesSan
                      .map((san, idx) => (idx % 2 === 0 ? `${idx / 2 + 1}.${san}` : san))
                      .join(' ')}
                  </p>
                </div>

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
                    Bonnes manières théoriques
                  </p>
                  <ul className="space-y-1.5 text-[var(--text-secondary)]">
                    {activeLine.principles.map((p, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-amber-400">
                    <AlertTriangle className="h-4 w-4" />
                    Pièges & risques à éviter
                  </p>
                  <ul className="space-y-1 text-[var(--text-secondary)]">
                    {activeLine.trapsToAvoid.map((t, i) => (
                      <li key={i}>· {t}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      onTrainWithCoach(activeLine);
                    }}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-fast"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                  >
                    <Sparkles className="h-4 w-4" />
                    Pratiquer vs Bot avec le Coach IA
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== ÉTAT 1 : CATALOGUE UNIQUEMENT (PAS D'ÉCHIQUIER EN DESSOUS) ====================
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 pb-24 sm:px-6 lg:pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Cours — Ouvertures & Défenses
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Choisissez une ligne pour lancer la leçon interactive plein écran avec votre Coach.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {(
              [
                {id: 'all', label: `Tout (${REPERTOIRE_LINES.length})`},
                {id: 'opening', label: 'Ouvertures'},
                {id: 'defense', label: 'Défenses'},
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatFilter(c.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-fast ${
                  catFilter === c.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {(
              [
                {id: 'all', label: 'Blancs & Noirs'},
                {id: 'w', label: 'Blancs'},
                {id: 'b', label: 'Noirs'},
              ] as const
            ).map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setColorFilter(col.id)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-fast ${
                  colorFilter === col.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {col.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalogue Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredLines.map((line) => {
          const stats = mastery[line.id];
          return (
            <button
              key={line.id}
              type="button"
              onClick={() => setActiveLessonId(line.id)}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left transition-fast hover:border-[var(--accent)] hover:bg-[var(--bg-elevated)]/70"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    {line.category === 'opening' ? (
                      <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    ) : (
                      <Shield className="h-4 w-4 shrink-0 text-sky-400" />
                    )}
                    <span className="truncate">{line.name}</span>
                  </span>
                  <span className="shrink-0 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--text-muted)]">
                    {line.eco}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {line.summary}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-secondary)]">
                <span>
                  {line.playerColor === 'w' ? 'Blancs' : 'Noirs'} · {line.difficulty} ·{' '}
                  {line.movesSan.length} coups
                </span>
                {stats && stats.drillsCompleted > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {stats.drillsCompleted}x
                  </span>
                ) : (
                  <span className="font-semibold text-[var(--accent)]">Démarrer →</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
