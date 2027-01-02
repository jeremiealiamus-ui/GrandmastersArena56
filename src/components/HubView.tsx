import React, {useMemo} from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Flame,
  GraduationCap,
  Play,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import {BOTS} from '../data/bots';
import {REPERTOIRE_LINES} from '../data/repertoire';
import type {
  ActiveGameSnapshot,
  AppSettings,
  AppView,
  PlayerProfile,
  RepertoireLine,
  SavedGame,
} from '../types/chess';
import {getDivision} from '../utils/elo';

interface HubViewProps {
  profile: PlayerProfile;
  settings: AppSettings;
  savedGames: SavedGame[];
  activeSnapshot: ActiveGameSnapshot | null;
  criticalMomentsCount: number;
  onNavigate: (view: AppView) => void;
  onResumeActive: () => void;
  onOpenReview: (game: SavedGame) => void;
  onTrainRepertoire: (line: RepertoireLine) => void;
}

export const HubView: React.FC<HubViewProps> = ({
  profile,
  savedGames,
  activeSnapshot,
  criticalMomentsCount,
  onNavigate,
  onResumeActive,
  onOpenReview,
  onTrainRepertoire,
}) => {
  const division = getDivision(profile.elo);

  const avgAccuracy = useMemo(() => {
    if (profile.accuracySamples.length === 0) return null;
    const sum = profile.accuracySamples.reduce((a, b) => a + b, 0);
    return Math.round((sum / profile.accuracySamples.length) * 10) / 10;
  }, [profile.accuracySamples]);

  const puzzleProgressPct = Math.min(100, Math.round((profile.solvedPuzzleIds.length / 548) * 100));

  const nextDivisionGap = division.nextElo ? Math.max(0, division.nextElo - profile.elo) : 0;

  const nextBotTarget = useMemo(() => {
    const undefeated = BOTS.find((b) => !profile.defeatedBotIds.includes(b.id));
    return undefeated ?? BOTS[BOTS.length - 1];
  }, [profile.defeatedBotIds]);

  const featuredOpenings = useMemo(() => {
    const practiced = REPERTOIRE_LINES.filter((line) => {
      const m = profile.repertoireMastery[line.id];
      return m && (m.drillsCompleted > 0 || m.coachGames > 0);
    });
    const combined = [...practiced, ...REPERTOIRE_LINES.filter((l) => !practiced.includes(l))];
    return combined.slice(0, 3);
  }, [profile.repertoireMastery]);

  const homeGames = useMemo(
    () =>
      savedGames.filter(
        (g) =>
          g.mode === 'competitive' ||
          (g.mode === 'bot' && g.opponentId !== 'fen-import' && g.opponentId !== 'pgn-import')
      ),
    [savedGames]
  );

  const recentGames = useMemo(() => homeGames.slice(0, 5), [homeGames]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 pb-36 sm:px-6 lg:pb-10">
      {/* Compact Player Top Strip (Avatar + Streak · Division · Desktop Quick Play) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] font-display text-sm font-extrabold text-[var(--text-primary)] hover:border-[var(--accent)] transition-fast"
            aria-label="Voir mon profil"
          >
            {(profile.username || 'GM').slice(0, 2).toUpperCase()}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                {profile.username || 'Joueur'}
              </h1>
              <span
                className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-surface)] px-2 py-0.5 font-mono-num text-xs font-bold text-[var(--text-primary)] border border-[var(--border-subtle)]"
                title="Série de victoires en cours"
              >
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                {profile.currentStreak}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              <span className="font-semibold" style={{color: division.color}}>
                {division.name}
              </span>{' '}
              · <span className="font-mono-num font-bold text-[var(--text-primary)]">{profile.elo} Elo</span>
              <span className="hidden sm:inline text-[var(--text-muted)]"> · Mode Compétition</span>
            </p>
          </div>
        </div>

        {/* Desktop Primary Green Play CTA */}
        <button
          type="button"
          onClick={() => onNavigate('new-game')}
          className="hidden min-h-[46px] items-center gap-2 rounded-xl px-6 text-sm font-extrabold shadow-[0_3px_0_0_var(--accent-hover)] active:translate-y-[1px] transition-fast lg:inline-flex"
          style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
        >
          <Play className="h-4 w-4 fill-current" />
          Jouer
        </button>
      </div>

      {/* Active Game Resume Banner (only when a game is paused mid-session) */}
      {activeSnapshot && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-4 py-3">
          <div className="flex items-center gap-3">
            <Play className="h-4 w-4 fill-current text-[var(--accent)] shrink-0" />
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Partie en cours contre {activeSnapshot.botSnapshot?.name ?? 'votre adversaire'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {activeSnapshot.moves.length} demi-coups · {activeSnapshot.timeControl.label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onResumeActive}
            className="min-h-[40px] rounded-xl px-4 text-xs font-bold transition-fast"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
          >
            Reprendre
          </button>
        </div>
      )}

      {/* SECTION 1: PROBLÈMES (Chess.com Home Hero Card + Rush Shortcut) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-[1.45fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Target className="h-4 w-4" />
                </span>
                <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                  Problèmes
                </h2>
              </div>
              <p className="mt-2 font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
                {profile.solvedPuzzleIds.length} / 548 résolus · Elo tactique{' '}
                <strong className="text-[var(--text-primary)]">{profile.puzzleElo}</strong>
                {(profile.reviewPuzzleIds?.length ?? 0) > 0 && (
                  <>
                    {' '}·{' '}
                    <span className="text-amber-400">
                      {profile.reviewPuzzleIds.length} à revoir
                    </span>
                  </>
                )}
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
              {puzzleProgressPct}%
            </span>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{width: `${Math.max(8, puzzleProgressPct)}%`, backgroundColor: 'var(--accent)'}}
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('puzzles')}
              className="min-h-[42px] shrink-0 rounded-xl px-5 text-xs font-extrabold shadow-[0_2px_0_0_var(--accent-hover)] transition-fast"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              Résoudre
            </button>
          </div>
        </div>

        {/* Puzzle Rush & Vision Companion Card */}
        <button
          type="button"
          onClick={() => onNavigate('puzzles')}
          className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/60 transition-fast sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Zap className="h-4 w-4" />
            </span>
            <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
          </div>
          <div className="mt-3">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Puzzle Rush & Vision
            </h3>
            <p className="mt-1 font-mono-num text-xs text-[var(--text-secondary)]">
              Records : Rush {profile.puzzleRushSprintBest || 0} · Survie {profile.puzzleRushSurvivalBest || 0} · Vision {profile.visionBest || 0}
            </p>
          </div>
        </button>
      </section>

      {/* SECTION 2: CLASSEMENTS (Compact Chess.com Stat Tiles) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Classements
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
          >
            Tout afficher
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('new-game')}
            className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-4 text-center hover:border-[var(--accent)]/50 transition-fast"
          >
            <Timer className="h-6 w-6 text-[var(--accent)]" />
            <span className="mt-2 font-mono-num text-xl font-extrabold text-[var(--text-primary)]">
              {profile.elo}
            </span>
            <span className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              Rapide (Classé)
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('puzzles')}
            className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-4 text-center hover:border-[var(--border-strong)] transition-fast"
          >
            <Target className="h-6 w-6 text-amber-400" />
            <span className="mt-2 font-mono-num text-xl font-extrabold text-[var(--text-primary)]">
              {profile.puzzleElo}
            </span>
            <span className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              Puzzles
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('archives')}
            className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-4 text-center hover:border-[var(--border-strong)] transition-fast"
          >
            <Sparkles className="h-6 w-6 text-sky-400" />
            <span className="mt-2 font-mono-num text-xl font-extrabold text-[var(--text-primary)]">
              {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
            </span>
            <span className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              Précision
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bots')}
            className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-4 text-center hover:border-[var(--border-strong)] transition-fast"
          >
            <Trophy className="h-6 w-6 text-emerald-400" />
            <span className="mt-2 font-mono-num text-xl font-extrabold text-[var(--text-primary)]">
              {profile.defeatedBotIds.length}/18
            </span>
            <span className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              Bots vaincus
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 3: MES OUVERTURES & PROGRESSION RAPIDE (Replaces offline social Friends/Activity) */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Mes Ouvertures */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Mes Ouvertures
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('repertoire')}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
            >
              16 lignes
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {featuredOpenings.map((line) => {
              const m = profile.repertoireMastery[line.id];
              const sessions = (m?.drillsCompleted ?? 0) + (m?.coachGames ?? 0);
              return (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => onTrainRepertoire(line)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-left hover:border-[var(--accent)]/50 hover:bg-[var(--bg-elevated)]/60 transition-fast"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--accent)]">
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {line.name}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {line.eco} · {line.playerColor === 'w' ? 'Blancs' : 'Noirs'}
                        {sessions > 0 ? ` · ${sessions} session${sessions > 1 ? 's' : ''}` : ' · Entraîneur'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Progression rapide */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Progression rapide
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-fast"
            >
              Statistiques
            </button>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[var(--accent)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Objectif Division
                  </span>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
                  {division.nextElo ? `+${nextDivisionGap} Elo` : 'Division Max'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Seul le mode <strong className="text-[var(--text-primary)]">Compétition</strong> fait évoluer votre Elo officiel ({profile.elo} Elo).
              </p>

              <div className="border-t border-[var(--border-subtle)] pt-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    Prochain défi Bot : {nextBotTarget.name} ({nextBotTarget.elo})
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {nextBotTarget.tier} · {nextBotTarget.style}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('bots')}
                  className="min-h-[36px] shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] transition-fast"
                >
                  Défier
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('moments')}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 px-3 text-xs font-bold text-[var(--accent)] hover:brightness-110 transition-fast"
              >
                <Target className="h-3.5 w-3.5" />
                Moments ({criticalMomentsCount})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bots')}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
              >
                <Bot className="h-3.5 w-3.5 text-sky-400" />
                18 Bots & IA
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: HISTORIQUE DES PARTIES (Screenshot 1 Faithful List + Précision Column) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Historique des parties
            </h2>
            <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono-num text-xs font-bold text-[var(--text-secondary)]">
              {homeGames.length}
            </span>
          </div>
          <span className="text-xs font-semibold text-[var(--text-secondary)]">Précision</span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {recentGames.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Aucune partie jouée pour le moment
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Appuyez sur <strong className="text-[var(--accent)]">Jouer</strong> pour lancer votre première partie contre un bot, l’Ordinateur calibré ou en Compétition.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentGames.map((g) => {
                const playerAcc = g.analysis
                  ? g.playerColor === 'w'
                    ? g.analysis.whiteAccuracy
                    : g.analysis.blackAccuracy
                  : null;
                const ModeIcon =
                  g.mode === 'coach' || g.mode === 'repertoire-coach'
                    ? GraduationCap
                    : g.mode === 'competitive'
                      ? Swords
                      : Bot;
                const modeIconColor =
                  g.mode === 'coach' || g.mode === 'repertoire-coach'
                    ? 'text-sky-400'
                    : g.mode === 'competitive'
                      ? 'text-amber-400'
                      : 'text-[var(--text-secondary)]';

                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onOpenReview(g)}
                    className="flex min-h-[58px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[var(--bg-elevated)]/65 transition-fast"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ModeIcon className={`h-5 w-5 shrink-0 ${modeIconColor}`} />
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-display text-xs font-bold text-[var(--text-primary)]">
                        {g.opponentName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {g.opponentName}{' '}
                          <span className="font-mono-num text-xs font-normal text-[var(--text-secondary)]">
                            ({g.opponentElo})
                          </span>
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {g.timeControlLabel} · {g.moves.length} demi-coups
                          {typeof g.eloDelta === 'number' && (
                            <span
                              className={`ml-1.5 font-mono-num font-semibold ${
                                g.eloDelta >= 0 ? 'text-[var(--accent)]' : 'text-red-400'
                              }`}
                            >
                              {g.eloDelta >= 0 ? `+${g.eloDelta}` : g.eloDelta}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {/* Result compact badge (+ / = / -) matching Screenshot 1 */}
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-md font-mono-num text-xs font-extrabold ${
                          g.result === 'win'
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : g.result === 'loss'
                              ? 'bg-red-500/85 text-white'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                        aria-label={g.result === 'win' ? 'Victoire' : g.result === 'loss' ? 'Défaite' : 'Nulle'}
                      >
                        {g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}
                      </span>

                      {/* Accuracy or Analyze Star CTA */}
                      <div className="flex w-12 items-center justify-end">
                        {playerAcc !== null ? (
                          <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                            {playerAcc.toFixed(1).replace('.', ',')}
                          </span>
                        ) : (
                          <span
                            className="inline-flex h-8 w-10 items-center justify-center rounded-lg shadow-[0_2px_0_0_var(--accent-hover)]"
                            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                            title="Lancer le Bilan Stockfish"
                          >
                            <Sparkles className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('archives')}
          className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
        >
          Voir toutes les parties
        </button>
      </section>

      {/* Mobile Sticky Classic Green "Jouer" CTA (above the bottom nav bar, faithful to Screenshots 1 & 2) */}
      <div className="fixed inset-x-0 bottom-[60px] z-20 px-3 pb-2 pointer-events-none lg:hidden">
        <button
          type="button"
          onClick={() => onNavigate('new-game')}
          className="pointer-events-auto flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl text-base font-extrabold shadow-[0_4px_0_0_var(--accent-hover),0_10px_24px_rgba(0,0,0,0.45)] active:translate-y-[1px] transition-fast"
          style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
        >
          Jouer
        </button>
      </div>
    </div>
  );
};
