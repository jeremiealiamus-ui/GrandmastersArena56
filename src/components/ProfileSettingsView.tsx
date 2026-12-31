import React, {useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  Download,
  FlaskConical,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
} from 'lucide-react';
import {THEMES, TIME_CONTROLS} from '../data/themes';
import {REPERTOIRE_LINES} from '../data/repertoire';
import type {
  AppSettings,
  AppView,
  PlayerProfile,
  PlayerProgressionSummary,
  SavedGame,
  ThemeId,
} from '../types/chess';
import {getDivision} from '../utils/elo';
import {exportAllDataJson, importAllDataJson} from '../utils/storage';
import {PWAInstallButton} from './BrandMark';

interface ProfileSettingsViewProps {
  profile: PlayerProfile;
  settings: AppSettings;
  savedGamesCount: number;
  progression: PlayerProgressionSummary;
  onNavigate: (view: AppView) => void;
  onOpenPuzzleTheme?: (theme: string) => void;
  onUpdateProfile: (profile: PlayerProfile) => void;
  onUpdateSettings: (settings: AppSettings) => void;
  onImportAll: (data: {profile: PlayerProfile; settings: AppSettings; games: SavedGame[]}) => void;
  onResetForPublish: () => void;
  onResetAll: () => void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  settings,
  savedGamesCount,
  progression,
  onNavigate,
  onOpenPuzzleTheme,
  onUpdateProfile,
  onUpdateSettings,
  onImportAll,
  onResetForPublish,
  onResetAll,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmPublishReset, setConfirmPublishReset] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const division = getDivision(profile.elo);
  const divisionProgress = division.nextElo
    ? Math.max(
        0,
        Math.min(100, Math.round(((profile.elo - division.minElo) / (division.nextElo - division.minElo)) * 100))
      )
    : 100;

  const winRate =
    profile.totalGames > 0 ? Math.round((profile.wins / profile.totalGames) * 100) : 0;
  const whiteTotal = profile.whiteWins + profile.whiteDraws + profile.whiteLosses;
  const whiteWinRate = whiteTotal > 0 ? Math.round((profile.whiteWins / whiteTotal) * 100) : 0;
  const blackTotal = profile.blackWins + profile.blackDraws + profile.blackLosses;
  const blackWinRate = blackTotal > 0 ? Math.round((profile.blackWins / blackTotal) * 100) : 0;

  const avgAccuracy =
    profile.accuracySamples.length > 0
      ? Math.round(
          (profile.accuracySamples.reduce((a, b) => a + b, 0) / profile.accuracySamples.length) * 10
        ) / 10
      : null;

  const practicedRepertoireCount = Object.values(profile.repertoireMastery).filter(
    (m) => m.drillsCompleted > 0 || m.coachGames > 0
  ).length;

  // Elo History SVG Points
  const eloChart = useMemo(() => {
    const pts = profile.eloHistory.slice(-24);
    if (pts.length < 2) return null;
    const min = Math.min(...pts.map((p) => p.elo)) - 30;
    const max = Math.max(...pts.map((p) => p.elo)) + 30;
    const range = Math.max(60, max - min);
    const coords = pts.map((p, idx) => {
      const x = (idx / (pts.length - 1)) * 100;
      const y = 92 - ((p.elo - min) / range) * 82;
      return {x, y, ...p};
    });
    return {coords, min, max};
  }, [profile.eloHistory]);

  // Lot 3: Accuracy Trend SVG Points
  const accuracyChart = useMemo(() => {
    const pts = progression.accuracyTrend;
    if (pts.length < 2) return null;
    const coords = pts.map((p, idx) => {
      const x = (idx / (pts.length - 1)) * 100;
      const clamped = Math.max(0, Math.min(100, p.accuracy));
      const y = 92 - (clamped / 100) * 82;
      return {x, y, ...p};
    });
    return {coords};
  }, [progression.accuracyTrend]);

  const handleExportBackup = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grandmaster-arena-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Sauvegarde JSON exportée avec succès.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const imported = importAllDataJson(String(reader.result || ''));
      if (imported) {
        onImportAll(imported);
        setStatusMessage('Sauvegarde restaurée avec succès !');
      } else {
        setStatusMessage('Fichier JSON invalide.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-3 py-4 pb-24 sm:px-6 lg:pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Profil, Statistiques & Réglages
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Suivi Elo compétitif, statistiques personnelles détaillées et 4 thèmes visuels personnalisables.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* SECTION 1: PERSONAL STATS DASHBOARD */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Statistiques Personnelles
          </h2>
        </div>

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Elo Compétition</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                {profile.elo}
              </span>
              <span className="text-xs font-semibold" style={{color: division.color}}>
                {division.name}
              </span>
            </div>
            <p className="mt-1 font-mono-num text-[11px] text-[var(--text-secondary)]">
              Record : {profile.peakElo} · {profile.competitiveGames} classée{profile.competitiveGames > 1 ? 's' : ''}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full transition-all duration-200"
                style={{width: `${divisionProgress}%`, backgroundColor: division.color}}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Bilan Global ({profile.totalGames})</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-2xl font-bold text-[var(--accent)]">
                {winRate}%
              </span>
              <span className="text-xs text-[var(--text-secondary)]">victoires</span>
            </div>
            <p className="mt-1 font-mono-num text-[11px] text-[var(--text-secondary)]">
              {profile.wins} V · {profile.draws} N · {profile.losses} D
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Série actuelle : <strong className="font-mono-num text-[var(--text-primary)]">{profile.currentStreak}</strong> (max {profile.bestStreak})
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Précision & Couleurs</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">précision moy.</span>
            </div>
            <p className="mt-1 font-mono-num text-[11px] text-[var(--text-secondary)]">
              Blancs : {whiteWinRate}% ({whiteTotal}) · Noirs : {blackWinRate}% ({blackTotal})
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {savedGamesCount} parties archivées localement
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Progression Globale</p>
            <div className="mt-1.5 space-y-1.5 font-mono-num text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-sans text-[var(--text-secondary)]">
                  <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" /> Bots vaincus
                </span>
                <strong className="text-[var(--text-primary)]">{profile.defeatedBotIds.length}/18</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-sans text-[var(--text-secondary)]">
                  <Target className="h-3.5 w-3.5 text-sky-400" /> Puzzles ({profile.puzzleElo})
                </span>
                <strong className="text-[var(--text-primary)]">{profile.solvedPuzzleIds.length}/548</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-sans text-[var(--text-secondary)]">
                  <BookOpen className="h-3.5 w-3.5 text-amber-400" /> Répertoire
                </span>
                <strong className="text-[var(--text-primary)]">
                  {practicedRepertoireCount}/{REPERTOIRE_LINES.length}
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5">
                <span className="font-sans text-[var(--text-muted)]">Rush 3m / Survie / Vision</span>
                <strong className="text-[var(--accent)]">
                  {profile.puzzleRushSprintBest || 0} · {profile.puzzleRushSurvivalBest || 0} · {profile.visionBest || 0}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Elo & Accuracy Evolution Curves */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Award className="h-4 w-4 text-[var(--accent)]" />
                Courbe d’évolution Elo Compétition
              </span>
              <span className="font-mono-num text-xs text-[var(--text-muted)]">
                {profile.eloHistory.length} points
              </span>
            </div>
            {eloChart ? (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-32 w-full rounded-xl bg-[var(--bg-elevated)]/60 p-2">
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={eloChart.coords.map((c) => `${c.x},${c.y}`).join(' ')}
                />
                {eloChart.coords.map((c, i) => (
                  <circle key={i} cx={c.x} cy={c.y} r="1.8" fill="var(--accent)" />
                ))}
              </svg>
            ) : (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Jouez votre première partie en mode Compétition pour tracer votre courbe Elo réelle.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <TrendingUp className="h-4 w-4 text-sky-400" />
                Évolution de la Précision Stockfish
              </span>
              <span className="font-mono-num text-xs text-[var(--text-muted)]">
                {progression.analyzedGamesCount} analysée{progression.analyzedGamesCount > 1 ? 's' : ''}
              </span>
            </div>
            {accuracyChart ? (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-32 w-full rounded-xl bg-[var(--bg-elevated)]/60 p-2">
                <polyline
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={accuracyChart.coords.map((c) => `${c.x},${c.y}`).join(' ')}
                />
                {accuracyChart.coords.map((c, i) => (
                  <circle key={i} cx={c.x} cy={c.y} r="1.8" fill="#38BDF8" />
                ))}
              </svg>
            ) : (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Analysez au moins 2 parties avec Stockfish pour suivre l’évolution de votre précision (%).
              </p>
            )}
          </div>
        </div>

        {/* LOT 3: PHASE ACCURACY + 3 PRIORITY TRAINING AXES + CRITICAL MOMENTS */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.35fr]">
          {/* Phase Accuracy & Recurring Weaknesses */}
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                Précision par phase de jeu
              </span>
              <button
                type="button"
                onClick={() => onNavigate('moments')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)] hover:underline"
              >
                Moments critiques ({progression.criticalMoments.length})
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {(
                [
                  {label: 'Ouverture', val: progression.phaseAccuracy.opening, moves: progression.phaseAccuracy.openingMoves, color: '#81B64C'},
                  {label: 'Milieu de jeu', val: progression.phaseAccuracy.middlegame, moves: progression.phaseAccuracy.middlegameMoves, color: '#38BDF8'},
                  {label: 'Finale', val: progression.phaseAccuracy.endgame, moves: progression.phaseAccuracy.endgameMoves, color: '#F59E0B'},
                ] as const
              ).map((phase) => (
                <div key={phase.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{phase.label}</span>
                    <span className="font-mono-num text-[var(--text-secondary)]">
                      {phase.val !== null ? `${phase.val}% (${phase.moves} coups)` : 'Pas encore analysé'}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${phase.val !== null ? Math.max(6, phase.val) : 0}%`,
                        backgroundColor: phase.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {progression.weaknesses.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Habitudes & faiblesses détectées
                </p>
                {progression.weaknesses.slice(0, 3).map((w) => (
                  <div
                    key={w.id}
                    className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        w.severity === 'high' ? 'text-red-400' : 'text-amber-400'
                      }`}
                    />
                    <div>
                      <p className="font-semibold text-[var(--text-primary)]">
                        {w.label} {w.count > 0 ? `(${w.count})` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {w.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3 Priority Training Axes */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Vos 3 axes de travail prioritaires
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">Mémoire locale</span>
              </div>

              <div className="space-y-2">
                {progression.priorityAxes.map((axis, idx) => (
                  <div
                    key={axis.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] font-mono-num text-[11px] font-bold text-[var(--accent)]">
                          {idx + 1}
                        </span>
                        <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                          {axis.title}
                        </p>
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{axis.advice}</p>
                      <p className="mt-0.5 font-mono-num text-[10px] font-semibold text-[var(--accent)]">
                        {axis.metric}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (axis.actionTheme && onOpenPuzzleTheme) {
                          onOpenPuzzleTheme(axis.actionTheme);
                        } else {
                          onNavigate(axis.actionView);
                        }
                      }}
                      className="min-h-[36px] shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent)] transition-fast"
                    >
                      {axis.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('moments')}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold transition-fast"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              <Target className="h-4 w-4" />
              Rejouer mes moments critiques ({progression.criticalMoments.length})
            </button>
          </div>
        </div>

        {/* UNIFIED LEARNING & TACTICAL PROFILE (PUZZLE MOTIFS CONNECTED TO AI COACH) */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Target className="h-4 w-4 text-sky-400" />
                Profil d’apprentissage tactique (Puzzles par motif)
              </span>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Transmis au Coach IA pour relier vos motifs fragiles en puzzles à vos erreurs en partie.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {progression.tacticalProfile.reviewQueueCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPuzzleTheme ? onOpenPuzzleTheme('__review__') : onNavigate('puzzles')
                  }
                  className="min-h-[34px] rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-bold text-amber-300 hover:brightness-110 transition-fast"
                >
                  À revoir ({progression.tacticalProfile.reviewQueueCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('puzzles')}
                className="min-h-[34px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] transition-fast"
              >
                Ouvrir les 548 puzzles
              </button>
            </div>
          </div>

          {progression.tacticalProfile.themeStats.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {progression.tacticalProfile.themeStats.slice(0, 6).map((st) => {
                const barColor =
                  st.rate >= 75 ? '#81B64C' : st.rate >= 50 ? '#F59E0B' : '#F87171';
                return (
                  <button
                    key={st.theme}
                    type="button"
                    onClick={() =>
                      onOpenPuzzleTheme ? onOpenPuzzleTheme(st.theme) : onNavigate('puzzles')
                    }
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3 text-left hover:border-[var(--accent)]/60 transition-fast"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--text-primary)]">{st.theme}</span>
                      <span className="font-mono-num font-bold" style={{color: barColor}}>
                        {st.rate}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                      <div
                        className="h-full rounded-full"
                        style={{width: `${Math.max(8, st.rate)}%`, backgroundColor: barColor}}
                      />
                    </div>
                    <p className="mt-1.5 font-mono-num text-[10px] text-[var(--text-muted)]">
                      {st.solved} réussi{st.solved > 1 ? 's' : ''} · {st.failed} raté
                      {st.failed > 1 ? 's' : ''} · Cliquer pour s’entraîner
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Résolvez quelques puzzles dans le module Problèmes pour cartographier automatiquement vos points forts et vos motifs tactiques à renforcer.
            </p>
          )}
        </div>
      </section>

      {/* SECTION 2: 4 VISUAL THEMES SELECTOR */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Palette className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Thème & Coloris de l’Interface (4 choix)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {THEMES.map((theme) => {
            const isSelected = settings.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onUpdateSettings({...settings, themeId: theme.id as ThemeId})}
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-fast ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div>
                  {/* Mini Board & Palette Swatch */}
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="grid h-10 w-10 grid-cols-2 grid-rows-2 overflow-hidden rounded-lg border border-black/20">
                      <div style={{backgroundColor: theme.swatches.boardLight}} />
                      <div style={{backgroundColor: theme.swatches.boardDark}} />
                      <div style={{backgroundColor: theme.swatches.boardDark}} />
                      <div style={{backgroundColor: theme.swatches.boardLight}} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-5 w-5 rounded-full border border-white/20"
                        style={{backgroundColor: theme.swatches.canvas}}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-white/20"
                        style={{backgroundColor: theme.swatches.surface}}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-white/20"
                        style={{backgroundColor: theme.swatches.accent}}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                      {theme.name}
                    </span>
                    {isSelected && <Check className="h-4 w-4 text-[var(--accent)]" />}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {theme.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: PREFERENCES & OFFLINE BACKUP */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Préférences de Jeu
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium text-[var(--text-secondary)]">
                Nom du joueur
              </label>
              <input
                type="text"
                value={profile.username}
                maxLength={24}
                onChange={(e) => onUpdateProfile({...profile, username: e.target.value})}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--text-secondary)]">
                Cadence par défaut (Rapide 10 min recommandée)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => onUpdateSettings({...settings, defaultTimeControlId: tc.id})}
                    className={`min-h-[36px] rounded-lg border px-2.5 font-mono-num text-xs font-semibold transition-fast ${
                      settings.defaultTimeControlId === tc.id
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>

            {(
              [
                {key: 'premoveEnabled', label: 'Activer les Premoves (coups anticipés pendant le tour adverse)'},
                {key: 'animationsEnabled', label: 'Animations fluides de déplacement des pièces (<= 165 ms)'},
                {key: 'confirmResign', label: 'Demander une confirmation avant d’abandonner la partie'},
                {key: 'soundEnabled', label: 'Effets sonores tactiles et alerte temps faible (< 30 s)'},
                {key: 'showCoordinates', label: 'Afficher les coordonnées (a–h, 1–8) sur l’échiquier'},
                {key: 'showCoachArrows', label: 'Afficher les flèches par défaut en mode Coach / Leçon / Bilan'},
                {key: 'showLiveMoveBadges', label: 'Icônes qualité de coup en direct (Bots, Coach, Leçons — jamais en Compétition)'},
                {key: 'autoPromoteQueen', label: 'Promotion automatique en Dame (sans fenêtre de choix)'},
                {key: 'testMode', label: 'Mode Test (parties jouées à titre d’essai uniquement, sans modifier Elo ni archives)'},
              ] as const
            ).map(({key, label}) => (
              <label
                key={key}
                className="flex min-h-[42px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3"
              >
                <span className="text-[var(--text-primary)]">{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => onUpdateSettings({...settings, [key]: e.target.checked})}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Sauvegarde Locale, Mode Test & Publication
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Toutes vos parties, votre score Elo, vos 548 puzzles et votre profil d’apprentissage sont conservés à 100 % sur cet appareil hors-ligne. Activez le <strong>Mode Test</strong> pendant vos essais, puis utilisez la <strong>Remise à zéro publication</strong> pour repartir sur un profil vierge à 250 Elo au moment de publier.
            </p>

            {settings.testMode && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300">
                <FlaskConical className="h-4 w-4 shrink-0" />
                Mode Test actif : les nouvelles parties ne modifient ni votre Elo ni vos archives.
              </div>
            )}

            {statusMessage && (
              <p className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent)]">
                {statusMessage}
              </p>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
              >
                <Download className="h-4 w-4 text-[var(--accent)]" />
                Exporter sauvegarde JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-fast"
              >
                <Upload className="h-4 w-4 text-sky-400" />
                Importer sauvegarde JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            {/* Dedicated Publish-Ready Profile Reset (keeps visual theme & preferences, wipes test games & resets to 250 Elo) */}
            {!confirmPublishReset ? (
              <button
                type="button"
                onClick={() => setConfirmPublishReset(true)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent)] hover:brightness-110 transition-fast"
              >
                <RotateCcw className="h-4 w-4" />
                Remise à zéro publication (Profil vierge 250 Elo)
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Effacer les parties de test et repartir à 250 Elo ?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetForPublish();
                      setConfirmPublishReset(false);
                      setStatusMessage('Profil remis à zéro à 250 Elo (prêt pour publication, thème conservé).');
                    }}
                    className="min-h-[36px] rounded-lg px-3 text-xs font-bold"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                  >
                    Confirmer (250 Elo)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPublishReset(false)}
                    className="min-h-[36px] rounded-lg bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-xs font-semibold text-red-400 hover:bg-red-500/20 transition-fast"
              >
                <Trash2 className="h-4 w-4" />
                Tout réinitialiser (profil, archives et préférences)
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-red-300">Confirmer la suppression définitive ?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    setStatusMessage('Données locales réinitialisées.');
                  }}
                  className="min-h-[38px] rounded-lg bg-red-600 px-3 text-xs font-bold text-white"
                >
                  Oui, tout effacer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] rounded-lg bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
