import React, {useEffect, useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Loader2,
  SkipForward,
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
import {soundFX} from '../utils/sound';
import {CapturedPiecesBar} from './CapturedPiecesBar';
import {ChessBoard2D} from './ChessBoard2D';
import {CoachBubbleTop, type CoachBubbleTone} from './CoachBubbleTop';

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
  type MomentStepSnapshot = {
    fen: string;
    lastMove: {from: string; to: string} | null;
  };

  const buildLineHistory = (
    startFen: string,
    uciLine: string[]
  ): MomentStepSnapshot[] => {
    const snaps: MomentStepSnapshot[] = [{fen: startFen, lastMove: null}];
    const sim = new Chess(startFen);
    for (const uci of uciLine) {
      if (!uci || uci.length < 4) break;
      try {
        const mv = sim.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: (uci.slice(4, 5) || undefined) as PieceType | undefined,
        });
        if (!mv) break;
        snaps.push({fen: sim.fen(), lastMove: {from: mv.from, to: mv.to}});
      } catch {
        break;
      }
    }
    return snaps;
  };

  const [momentHistory, setMomentHistory] = useState<MomentStepSnapshot[]>(() => [
    {fen: moments[0]?.fenBefore || new Chess().fen(), lastMove: null},
  ]);
  const [historyCursor, setHistoryCursor] = useState<number>(0);

  const current = moments[index] ?? null;
  const masteredSet = useMemo(() => new Set(masteredMomentIds), [masteredMomentIds]);
  const masteredCount = useMemo(
    () => moments.filter((m) => masteredSet.has(m.id)).length,
    [moments, masteredSet]
  );

  const currentSnap = momentHistory[historyCursor] ?? momentHistory[0];
  const boardFen = currentSnap?.fen ?? (current?.fenBefore || new Chess().fen());
  const boardLastMove = currentSnap?.lastMove ?? null;
  const isAtStartPosition = historyCursor === 0;

  useEffect(() => {
    if (!current) return;
    setMomentHistory([{fen: current.fenBefore, lastMove: null}]);
    setHistoryCursor(0);
    setStatus('prompt');
    setTriedSan(null);
    setShowPieceHint(false);
    setCoachHint(null);
    setHintError(null);
  }, [current?.id]);

  const handleMove = (from: string, to: string, promotion?: PieceType) => {
    if (!current || !isAtStartPosition) return false;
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
      const followUp =
        current.bestLineUci && current.bestLineUci[0] === uci
          ? current.bestLineUci
          : [uci, ...(current.bestLineUci?.slice(1) ?? [])];
      const snaps = buildLineHistory(current.fenBefore, followUp);
      setMomentHistory(snaps);
      setHistoryCursor(Math.min(1, snaps.length - 1));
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
    const uciLine =
      current.bestLineUci && current.bestLineUci.length > 0
        ? current.bestLineUci
        : [current.bestMoveUci];
    const snaps = buildLineHistory(current.fenBefore, uciLine);
    setMomentHistory(snaps);
    setHistoryCursor(Math.min(1, snaps.length - 1));
    setStatus('revealed');
  };

  const handleMomentStepBack = () => {
    if (historyCursor <= 0) return;
    const nextCursor = historyCursor - 1;
    setHistoryCursor(nextCursor);
    if (nextCursor === 0 && status === 'wrong') {
      setStatus('prompt');
    }
  };

  const handleMomentStepForward = () => {
    if (historyCursor >= momentHistory.length - 1) return;
    setHistoryCursor(historyCursor + 1);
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
    if (!current || isAtStartPosition) return [];
    if (historyCursor === 1 && (status === 'solved' || status === 'revealed')) {
      return [
        {
          from: current.bestMoveUci.slice(0, 2),
          to: current.bestMoveUci.slice(2, 4),
          kind: 'opportunity',
        },
      ];
    }
    return [];
  }, [current, isAtStartPosition, historyCursor, status]);

  const moveBadge = useMemo<BoardMoveBadge | null>(() => {
    if (!current || isAtStartPosition) return null;
    if (historyCursor === 1 && (status === 'solved' || status === 'revealed')) {
      return {square: current.bestMoveUci.slice(2, 4), classification: 'best'};
    }
    return null;
  }, [current, isAtStartPosition, historyCursor, status]);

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

  const isMastered = masteredSet.has(current.id);
  const opponentColor = current.playerColor === 'w' ? 'b' : 'w';

  const bubbleTone: CoachBubbleTone =
    status === 'solved'
      ? 'success'
      : status === 'wrong'
        ? 'error'
        : status === 'revealed' || coachHint
          ? 'info'
          : 'neutral';

  const bubbleHeadline =
    status === 'solved'
      ? `Bravo ! ${triedSan} était le meilleur coup`
      : status === 'revealed'
        ? `Solution : ${current.bestMoveSan}`
        : `${PHASE_LABEL[current.phase]} · Coup ${Math.ceil(current.ply / 2)}`;

  const bubbleMessage =
    status === 'solved'
      ? current.bestLineSan && current.bestLineSan.length > 0
        ? `Variante : ${current.bestLineSan.join(' ')}`
        : 'Excellent réflexe tactique ! Passez au moment suivant.'
      : status === 'revealed'
        ? current.bestLineSan && current.bestLineSan.length > 0
          ? `Suite principale : ${current.bestLineSan.join(' ')}`
          : `Le coup optimal Stockfish était ${current.bestMoveSan}.`
        : status === 'wrong'
          ? `${triedSan} n’est pas optimal ici. Essayez encore ou utilisez Indice.`
          : coachHint
            ? coachHint
            : `Vous aviez joué ${current.playedSan} (-${(current.cpLoss / 100).toFixed(1)}). Trouvez le meilleur coup Stockfish !`;

  return (
    <div className="flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] lg:h-screen">
      {/* Compact 1-Line Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
            aria-label="Retour au profil"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Profil</span>
          </button>
          <span className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
            Moments critiques
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 text-xs">
          <div className="flex items-center rounded-md bg-[var(--bg-elevated)]">
            <button
              type="button"
              disabled={index <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              aria-label="Moment précédent"
              className="flex h-7 w-7 items-center justify-center rounded-l-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
              {index + 1}/{moments.length}
            </span>
            <button
              type="button"
              disabled={index >= moments.length - 1}
              onClick={() => setIndex((i) => Math.min(moments.length - 1, i + 1))}
              aria-label="Moment suivant"
              className="flex h-7 w-7 items-center justify-center rounded-r-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-1 font-mono-num text-[11px] font-bold text-[var(--accent)]">
            <CheckCircle2 className="h-3 w-3" />
            {masteredCount}/{moments.length}
          </span>
        </div>
      </header>

      {/* Top Coach Bubble */}
      <CoachBubbleTop
        headline={bubbleHeadline}
        message={hintError ? `${bubbleMessage} (${hintError})` : bubbleMessage}
        tone={bubbleTone}
        classification={status === 'solved' ? 'best' : current.classification}
        stepLabel={isMastered ? 'Maîtrisé' : undefined}
        loading={loadingHint}
      />

      {/* Center Stage: Opponent Bar + 100%-Visible Board + Player Bar */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-1">
        <div className="flex w-[min(95vw,calc(100dvh-264px),550px)] flex-col gap-1.5">
          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs">
            <span className="truncate font-semibold text-[var(--text-primary)]">
              {current.opponentName} ({current.opponentElo})
            </span>
            <CapturedPiecesBar fen={boardFen} capturedBy={opponentColor} />
          </div>

          <ChessBoard2D
            fen={boardFen}
            orientation={current.playerColor}
            interactive={isAtStartPosition}
            allowedColor={current.playerColor}
            lastMove={boardLastMove}
            arrows={arrows}
            moveBadge={moveBadge}
            highlightSquare={
              showPieceHint && isAtStartPosition ? current.bestMoveUci.slice(0, 2) : null
            }
            showCoordinates={settings.showCoordinates}
            autoPromoteQueen={settings.autoPromoteQueen}
            animationsEnabled={settings.animationsEnabled}
            onMove={handleMove}
          />

          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Vous ({current.playerColor === 'w' ? 'Blancs' : 'Noirs'})
            </span>
            <CapturedPiecesBar fen={boardFen} capturedBy={current.playerColor} />
          </div>
        </div>
      </main>

      {/* Fixed Bottom Action Bar (5 tactile buttons: Indice | Solution | < | > | Moment suiv.) */}
      <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto grid w-full max-w-[640px] grid-cols-5 gap-1">
          <button
            type="button"
            onClick={handleAskCoachHint}
            disabled={loadingHint || !isAtStartPosition}
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            {loadingHint ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
            ) : (
              <Lightbulb className="h-4 w-4 text-amber-400" />
            )}
            <span>Indice</span>
          </button>

          <button
            type="button"
            onClick={handleRevealSolution}
            disabled={status === 'solved' || status === 'revealed'}
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <Eye className="h-4 w-4 text-sky-400" />
            <span>Solution</span>
          </button>

          <button
            type="button"
            onClick={handleMomentStepBack}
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
            onClick={handleMomentStepForward}
            disabled={historyCursor >= momentHistory.length - 1}
            aria-label="Coup suivant"
            title="Avancer dans la suite optimale"
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-elevated)] px-1 text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 transition-fast"
          >
            <ChevronRight className="h-4 w-4" />
            <span>Suiv.</span>
          </button>

          <button
            type="button"
            disabled={index >= moments.length - 1}
            onClick={() => setIndex((i) => Math.min(moments.length - 1, i + 1))}
            title="Passer au moment critique suivant"
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition-fast disabled:opacity-35"
            style={{
              backgroundColor:
                status === 'solved' || status === 'revealed'
                  ? 'var(--accent)'
                  : 'var(--bg-elevated)',
              color:
                status === 'solved' || status === 'revealed'
                  ? 'var(--accent-contrast)'
                  : 'var(--text-primary)',
            }}
          >
            <SkipForward className="h-4 w-4" />
            <span className="truncate">Moment suiv.</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
