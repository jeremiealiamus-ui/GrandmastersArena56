import React, {useEffect, useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
} from 'lucide-react';
import {REPERTOIRE_LINES} from '../data/repertoire';
import type {AppSettings, BoardArrow, PieceType, RepertoireLine} from '../types/chess';
import {soundFX} from '../utils/sound';
import {ChessBoard2D} from './ChessBoard2D';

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
  const [selectedId, setSelectedId] = useState<string>(REPERTOIRE_LINES[0].id);

  const filteredLines = useMemo(() => {
    return REPERTOIRE_LINES.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (colorFilter !== 'all' && r.playerColor !== colorFilter) return false;
      return true;
    });
  }, [catFilter, colorFilter]);

  const activeLine = useMemo(() => {
    return (
      filteredLines.find((r) => r.id === selectedId) ??
      filteredLines[0] ??
      REPERTOIRE_LINES[0]
    );
  }, [filteredLines, selectedId]);

  // Interactive Guided Drill State
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [showGuideArrow, setShowGuideArrow] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<string>('');
  const [completed, setCompleted] = useState<boolean>(false);

  // Reset drill when switching opening/defense
  useEffect(() => {
    const start = new Chess();
    setFen(start.fen());
    setStepIdx(0);
    setCompleted(false);
    setFeedback(
      activeLine.playerColor === 'w'
        ? 'Jouez le premier coup théorique des Blancs (flèche bleue).'
        : 'Les Blancs ouvrent automatiquement — préparez votre réponse théorique !'
    );

    // If player plays Black, auto-play White's 1st move
    if (activeLine.playerColor === 'b' && activeLine.movesSan.length > 0) {
      const timer = window.setTimeout(() => {
        const c = new Chess();
        const mv = c.move(activeLine.movesSan[0]);
        if (mv) {
          soundFX.playMove();
          setFen(c.fen());
          setStepIdx(1);
          setFeedback(`Les Blancs jouent ${mv.san}. Répondez selon ${activeLine.name}.`);
        }
      }, 360);
      return () => window.clearTimeout(timer);
    }
  }, [activeLine]);

  const expectedMoveInfo = useMemo(() => {
    if (completed || stepIdx >= activeLine.movesSan.length) return null;
    const c = new Chess(fen);
    const san = activeLine.movesSan[stepIdx];
    const legal = c.moves({verbose: true}).find((m) => m.san === san);
    if (!legal) return null;
    return {san, from: legal.from, to: legal.to};
  }, [fen, stepIdx, activeLine, completed]);

  const drillArrows = useMemo<BoardArrow[]>(() => {
    if (!showGuideArrow || !expectedMoveInfo) return [];
    return [
      {
        from: expectedMoveInfo.from,
        to: expectedMoveInfo.to,
        kind: 'theory',
        label: expectedMoveInfo.san,
      },
    ];
  }, [showGuideArrow, expectedMoveInfo]);

  const handleDrillMove = (from: string, to: string, promotion?: PieceType) => {
    if (completed || !expectedMoveInfo) return false;
    const chess = new Chess(fen);
    if (chess.turn() !== activeLine.playerColor) return false;
    const mv = chess.move({from, to, promotion});
    if (!mv) return false;

    if (mv.san !== expectedMoveInfo.san) {
      soundFX.playError();
      setFeedback(
        `Déviation : ${mv.san} sort de la ligne. La bonne manière théorique ici est ${expectedMoveInfo.san}.`
      );
      return false;
    }

    soundFX.playMove();
    const afterPlayerFen = chess.fen();
    setFen(afterPlayerFen);

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activeLine.movesSan.length) {
      setCompleted(true);
      setStepIdx(nextIdx);
      soundFX.playSuccess();
      setFeedback(`Ligne maîtrisée ! Vous connaissez les coups clés de ${activeLine.name}.`);
      onCompleteDrill(activeLine.id);
      return true;
    }

    setStepIdx(nextIdx);
    const principleTip = activeLine.principles[Math.floor(nextIdx / 2) % activeLine.principles.length];
    setFeedback(`Excellent (${mv.san}) ! Principe : ${principleTip}`);

    // Auto-play opponent's next theoretical reply
    window.setTimeout(() => {
      const oppChess = new Chess(afterPlayerFen);
      const oppSan = activeLine.movesSan[nextIdx];
      if (!oppSan) return;
      const oppMv = oppChess.move(oppSan);
      if (oppMv) {
        soundFX.playMove();
        setFen(oppChess.fen());
        const afterOppIdx = nextIdx + 1;
        setStepIdx(afterOppIdx);
        if (afterOppIdx >= activeLine.movesSan.length) {
          setCompleted(true);
          soundFX.playSuccess();
          setFeedback(`Ligne complète ! Lancez maintenant une partie accompagnée par le Coach IA.`);
          onCompleteDrill(activeLine.id);
        }
      }
    }, 380);

    return true;
  };

  const resetDrill = () => {
    const start = new Chess();
    setFen(start.fen());
    setStepIdx(0);
    setCompleted(false);
    if (activeLine.playerColor === 'b' && activeLine.movesSan.length > 0) {
      window.setTimeout(() => {
        const c = new Chess();
        c.move(activeLine.movesSan[0]);
        setFen(c.fen());
        setStepIdx(1);
      }, 260);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 py-4 pb-24 sm:px-6 lg:pb-8">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Ouvertures & Défenses (Blancs / Noirs)
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Répétition guidée pas à pas + entraînement en partie réelle avec le Coach IA et flèches risques/opportunités.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {(
              [
                {id: 'all', label: 'Tout (16)'},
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

      {/* Main 3-Part Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
        {/* Catalog List */}
        <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[700px]">
          {filteredLines.map((line) => {
            const isSelected = line.id === activeLine.id;
            const stats = mastery[line.id];
            return (
              <button
                key={line.id}
                type="button"
                onClick={() => setSelectedId(line.id)}
                className={`rounded-xl border p-3 text-left transition-fast ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    {line.category === 'opening' ? (
                      <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                    ) : (
                      <Shield className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    <span className="truncate">{line.name}</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {line.eco}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>
                    {line.playerColor === 'w' ? 'Blancs' : 'Noirs'} · {line.difficulty}
                  </span>
                  {stats && stats.drillsCompleted > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
                      <CheckCircle2 className="h-3 w-3" />
                      {stats.drillsCompleted}x
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Drill & Theory Card */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,480px)_1fr]">
          {/* Left: Guided Drill Board */}
          <div className="flex flex-col gap-2.5">
            <ChessBoard2D
              fen={fen}
              orientation={activeLine.playerColor}
              interactive={!completed}
              allowedColor={activeLine.playerColor}
              arrows={drillArrows}
              showCoordinates={settings.showCoordinates}
              onMove={handleDrillMove}
            />

            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showGuideArrow}
                  onChange={(e) => setShowGuideArrow(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Flèche théorique guidée
              </label>
              <button
                type="button"
                onClick={resetDrill}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Recommencer
              </button>
            </div>
          </div>

          {/* Right: Theory Principles + Launch AI Coach Match */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-[var(--accent)]">
                  {activeLine.category === 'opening' ? 'Ouverture' : 'Défense'} ·{' '}
                  {activeLine.playerColor === 'w' ? 'Vous jouez les Blancs' : 'Vous jouez les Noirs'} · {activeLine.eco}
                </p>
                <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--text-primary)]">
                  {activeLine.name}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {activeLine.summary}
                </p>
              </div>

              {/* Live Drill Feedback Box */}
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  completed
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <p className="font-mono-num text-[11px] font-bold text-[var(--accent)]">
                  Progression : {Math.min(stepIdx, activeLine.movesSan.length)} / {activeLine.movesSan.length} coups
                </p>
                <p className="mt-1">{feedback}</p>
              </div>

              {/* Sequence Preview */}
              <div>
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">Ligne principale</p>
                <p className="mt-1 rounded-lg bg-[var(--bg-elevated)]/70 p-2 font-mono-num text-xs text-[var(--text-primary)]">
                  {activeLine.movesSan
                    .map((san, idx) => (idx % 2 === 0 ? `${idx / 2 + 1}.${san}` : san))
                    .join(' ')}
                </p>
              </div>

              {/* Good Theoretical Manners */}
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
                  Bonnes manières théoriques
                </p>
                <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {activeLine.principles.map((p, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Traps to Avoid */}
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  Pièges & risques à éviter
                </p>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {activeLine.trapsToAvoid.map((t, i) => (
                    <li key={i}>· {t}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Primary CTA: Launch Reactive AI Coach Match on this Opening/Defense */}
            <div className="border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => onTrainWithCoach(activeLine)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-fast"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
              >
                <Sparkles className="h-4 w-4" />
                S’entraîner avec le Coach IA (Rapide 10 min)
              </button>
              <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
                Match complet accompagné : flèches théorie, opportunités, risques et conseils IA en direct.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
