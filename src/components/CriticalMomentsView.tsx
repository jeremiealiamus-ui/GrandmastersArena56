import React, {useEffect, useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  GraduationCap,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  AppSettings,
  AppView,
  BoardArrow,
  BoardMoveBadge,
  CriticalMomentItem,
  PieceType,
} from '../types/chess';
import {askCoachQuestion} from '../services/coachApi';
import {useOnlineStatus} from '../hooks/usePWA';
import {MOVE_BADGE_META} from '../utils/moveBadges';
import {soundFX} from '../utils/sound';
import {CapturedPiecesBar} from './CapturedPiecesBar';
import {ChessBoard2D} from './ChessBoard2D';

interface CriticalMomentsViewProps {
  moments: CriticalMomentItem[];
  masteredMomentIds: string[];
  playerElo: number;
  settings: AppSettings;
  onMasterMoment: (momentId: string) => void;
  onNavigate: (view: AppView) => void;
}

const PHASE_LABEL: Record<string, string> = {
  opening: 'Ouverture',
  middlegame: 'Milieu de jeu',
  endgame: 'Finale',
};

export const CriticalMomentsView: React.FC<CriticalMomentsViewProps> = ({
  moments,
  masteredMomentIds,
  playerElo,
  settings,
  onMasterMoment,
  onNavigate,
}) => {
  const isOnline = useOnlineStatus();
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<'prompt' | 'wrong' | 'solved' | 'revealed'>('prompt');
  const [triedSan, setTriedSan] = useState<string | null>(null);
  const [showPieceHint, setShowPieceHint] = useState(false);
  const [coachHint, setCoachHint] = useState<string | null>(null);
  const [loadingHint, setLoadingHint] = useState(false);
  const [hintError, setHintError] = useState<string | null>(null);
  const [boardFen, setBoardFen] = useState<string>(() => moments[0]?.fenBefore || new Chess().fen());

  const current = moments[index] ?? null;
  const masteredSet = useMemo(() => new Set(masteredMomentIds), [masteredMomentIds]);
  const masteredCount = useMemo(
    () => moments.filter((m) => masteredSet.has(m.id)).length,
    [moments, masteredSet]
  );

  useEffect(() => {
    if (!current) return;
    setBoardFen(current.fenBefore);
    setStatus('prompt');
    setTriedSan(null);
    setShowPieceHint(false);
    setCoachHint(null);
    setHintError(null);
  }, [current?.id]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (!current || status === 'solved' || status === 'revealed') return false;
    const sim = new Chess(current.fenBefore);
    const mv = sim.move({from, to, promotion});
    if (!mv) return false;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    const isBest =
      uci === current.bestMoveUci ||
      (current.bestLineUci && current.bestLineUci[0] === uci) ||
      sim.isCheckmate();

    if (isBest) {
      soundFX.playSuccess();
      setBoardFen(sim.fen());
      setTriedSan(mv.san);
      setStatus('solved');
      onMasterMoment(current.id);
      return true;
    }

    soundFX.playError();
    setTriedSan(mv.san);
    setStatus('wrong');
    return false;
  };

  const handleRevealSolution = () => {
    if (!current) return;
    const sim = new Chess(current.fenBefore);
    try {
      sim.move({
        from: current.bestMoveUci.slice(0, 2),
        to: current.bestMoveUci.slice(2, 4),
        promotion: (current.bestMoveUci.slice(4, 5) || undefined) as PieceType | undefined,
      });
      setBoardFen(sim.fen());
      setStatus('revealed');
    } catch {
      setStatus('revealed');
    }
  };

  const handleAskCoachHint = async () => {
    if (!current || loadingHint) return;
    setShowPieceHint(true);
    if (!isOnline) {
      setCoachHint(current.localHint);
      return;
    }
    setLoadingHint(true);
    setHintError(null);
    try {
      const reply = await askCoachQuestion({
        question: `J'avais joué ${current.playedSan} ici et c'était une erreur. Donne-moi un indice pédagogique pour trouver la meilleure idée sans me révéler le coup exact.`,
        fen: current.fenBefore,
        moveSan: current.playedSan,
        bestMoveSan: current.bestMoveSan,
        pvSan: current.bestLineSan,
        evalCp: current.evalBeforeCp,
        classification: current.classification,
        playerColor: current.playerColor,
        playerElo,
        hintOnly: true,
      });
      setCoachHint(reply.answer);
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Indice local affiché.');
      setCoachHint(current.localHint);
    } finally {
      setLoadingHint(false);
    }
  };

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!current) return [];
    if (status === 'solved' || status === 'revealed') {
      return [
        {
          from: current.bestMoveUci.slice(0, 2),
          to: current.bestMoveUci.slice(2, 4),
          kind: 'opportunity',
        },
      ];
    }
    return [];
  }, [current, status]);

  const moveBadge = useMemo<BoardMoveBadge | null>(() => {
    if (!current) return null;
    if (status === 'solved' || status === 'revealed') {
      return {square: current.bestMoveUci.slice(2, 4), classification: 'best'};
    }
    return null;
  }, [current, status]);

  if (moments.length === 0 || !current) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-5 px-3 py-6 pb-24 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
            aria-label="Retour"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              Rejouer mes moments critiques
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Entraînement ciblé généré depuis vos propres erreurs et opportunités manquées
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <Target className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h2 className="mt-3 font-display text-lg font-bold text-[var(--text-primary)]">
            Aucun moment critique analysé pour l’instant
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            Jouez une partie puis ouvrez son <strong>Bilan Stockfish</strong> (dans <em>Parties & Bilan</em>) : toutes vos gaffes, erreurs et opportunités manquées seront automatiquement transformées en exercices personnalisés ici.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('archives')}
              className="min-h-[44px] rounded-xl px-5 text-xs font-bold"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              Analyser mes parties
            </button>
            <button
              type="button"
              onClick={() => onNavigate('new-game')}
              className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-xs font-bold text-[var(--text-primary)]"
            >
              Jouer une partie
            </button>
          </div>
        </div>
      </div>
    );
  }

  const meta = MOVE_BADGE_META[current.classification];
  const isMastered = masteredSet.has(current.id);
  const opponentColor = current.playerColor === 'w' ? 'b' : 'w';

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-3 py-4 pb-24 sm:px-6 lg:pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Retour au tableau de bord"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
              Rejouer mes moments critiques
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Position {index + 1}/{moments.length} ·{' '}
              <span className="font-mono-num text-[var(--accent)] font-semibold">
                {masteredCount}/{moments.length} maîtrisé{masteredCount > 1 ? 's' : ''}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index <= 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Précédent
          </button>
          <button
            type="button"
            disabled={index >= moments.length - 1}
            onClick={() => setIndex((i) => Math.min(moments.length - 1, i + 1))}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-35"
          >
            Suivant
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_390px]">
        {/* Board Column */}
        <div className="flex flex-col items-center gap-2">
          <div className="w-full max-w-[min(96vw,600px)] space-y-2">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                {current.opponentName} ({current.opponentElo})
              </span>
              <CapturedPiecesBar fen={boardFen} capturedBy={opponentColor} />
            </div>

            <ChessBoard2D
              fen={boardFen}
              orientation={current.playerColor}
              interactive={status === 'prompt' || status === 'wrong'}
              allowedColor={current.playerColor}
              arrows={arrows}
              moveBadge={moveBadge}
              highlightSquare={showPieceHint && status !== 'solved' ? current.bestMoveUci.slice(0, 2) : null}
              showCoordinates={settings.showCoordinates}
              autoPromoteQueen={settings.autoPromoteQueen}
              animationsEnabled={settings.animationsEnabled}
              onMove={handleMove}
            />

            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Vous ({current.playerColor === 'w' ? 'Blancs' : 'Noirs'}) · Trait à vous
              </span>
              <CapturedPiecesBar fen={boardFen} capturedBy={current.playerColor} />
            </div>
          </div>
        </div>

        {/* Coaching & Context Side Panel */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="space-y-4">
            {/* Moment Context */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold" style={{color: meta.textColor}}>
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold"
                    style={{backgroundColor: meta.bg, color: meta.fg}}
                  >
                    {meta.symbol}
                  </span>
                  {meta.label} · {PHASE_LABEL[current.phase]}
                </span>
                {isMastered && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Maîtrisé
                  </span>
                )}
              </div>

              <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                Contre {current.opponentName} · Coup {Math.ceil(current.ply / 2)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Dans la partie, vous aviez joué{' '}
                <strong className="font-mono-num text-red-400">{current.playedSan}</strong>{' '}
                (perte de <span className="font-mono-num">{(current.cpLoss / 100).toFixed(1)}</span> pion).
                Trouvez maintenant le meilleur coup recommandé par Stockfish !
              </p>
            </div>

            {/* Interactive Status Feedback */}
            {status === 'wrong' && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
                <strong>{triedSan}</strong> n’est pas le coup optimal ici. Essayez encore ou demandez un indice au Coach !
              </div>
            )}

            {status === 'solved' && (
              <div className="rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] p-3.5 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-[var(--accent)]">
                  <CheckCircle2 className="h-4 w-4" />
                  Bravo ! {triedSan} était le meilleur coup Stockfish !
                </p>
                {current.bestLineSan && current.bestLineSan.length > 0 && (
                  <p className="mt-1.5 font-mono-num text-[11px] text-[var(--text-secondary)]">
                    Variante : {current.bestLineSan.join(' ')}
                  </p>
                )}
              </div>
            )}

            {status === 'revealed' && (
              <div className="rounded-xl border border-sky-400/40 bg-sky-500/10 p-3.5 text-xs">
                <p className="font-bold text-sky-400">
                  Solution Stockfish : <span className="font-mono-num">{current.bestMoveSan}</span>
                </p>
                {current.bestLineSan && current.bestLineSan.length > 0 && (
                  <p className="mt-1.5 font-mono-num text-[11px] text-[var(--text-secondary)]">
                    Suite principale : {current.bestLineSan.join(' ')}
                  </p>
                )}
              </div>
            )}

            {/* Coach Hint Box */}
            {coachHint && (
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                  <GraduationCap className="h-4 w-4" />
                  Indice du Coach
                </div>
                <p className="leading-relaxed text-[var(--text-secondary)]">{coachHint}</p>
              </div>
            )}

            {hintError && (
              <p className="flex items-center gap-1.5 text-[11px] text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {hintError}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {status === 'prompt' || status === 'wrong' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPieceHint(true)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                    Pièce à jouer
                  </button>
                  <button
                    type="button"
                    onClick={handleAskCoachHint}
                    disabled={loadingHint}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)] disabled:opacity-50"
                  >
                    {loadingHint ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Indice Coach IA
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleRevealSolution}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Voir la solution Stockfish
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBoardFen(current.fenBefore);
                    setStatus('prompt');
                    setTriedSan(null);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Refaire
                </button>
                <button
                  type="button"
                  disabled={index >= moments.length - 1}
                  onClick={() => setIndex((i) => Math.min(moments.length - 1, i + 1))}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-40"
                  style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                >
                  Moment suivant
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
