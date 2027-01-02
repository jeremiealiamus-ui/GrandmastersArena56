import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  History,
  Play,
  Sliders,
  Target,
} from 'lucide-react';
import {BOTS, createNeutralComputerProfile, generateCompetitiveOpponent, getBotById} from './data/bots';
import {getRepertoireById} from './data/repertoire';
import {THEMES, getTimeControlById} from './data/themes';
import type {
  ActiveGameSnapshot,
  AppSettings,
  AppView,
  BotProfile,
  GameMode,
  PieceColor,
  PlayerProfile,
  RepertoireLine,
  SavedGame,
  TimeControl,
} from './types/chess';
import {getDivision} from './utils/elo';
import {computePlayerProgression} from './utils/progression';
import {soundFX} from './utils/sound';
import {
  loadActiveGame,
  loadProfile,
  loadSavedGames,
  loadSettings,
  resetAllData,
  resetProfileForPublish,
  saveActiveGame,
  saveGamesList,
  saveProfile,
  saveSettings,
} from './utils/storage';
import {ArchivesView} from './components/ArchivesView';
import {BotSelectorView} from './components/BotSelectorView';
import {BrandLogo, BrandMark, OfflineIndicator, PWAInstallButton} from './components/BrandMark';
import {CriticalMomentsView} from './components/CriticalMomentsView';
import {GameArena} from './components/GameArena';
import {HubView} from './components/HubView';
import {NewGameView} from './components/NewGameView';
import {PostGameReview} from './components/PostGameReview';
import {ProfileSettingsView} from './components/ProfileSettingsView';
import {PuzzlesView} from './components/PuzzlesView';
import {RepertoireView} from './components/RepertoireView';

interface MatchConfig {
  sessionKey: number;
  mode: GameMode;
  bot: BotProfile;
  color: PieceColor;
  timeControl: TimeControl;
  repertoire?: RepertoireLine | null;
  initialFen?: string;
  resumeSnapshot?: ActiveGameSnapshot | null;
}

export default function App() {
  const [view, setView] = useState<AppView>('hub');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() => loadSavedGames());
  const [activeSnapshot, setActiveSnapshot] = useState<ActiveGameSnapshot | null>(() => loadActiveGame());
  const [matchConfig, setMatchConfig] = useState<MatchConfig | null>(null);
  const [reviewGame, setReviewGame] = useState<SavedGame | null>(null);
  const [puzzleThemeFilter, setPuzzleThemeFilter] = useState<string | null>(null);

  // Sync theme attribute, dark class, meta theme-color, and sound preference
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.themeId);
    const meta = THEMES.find((t) => t.id === settings.themeId);
    if (meta?.isLight) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    const themeColorTag = document.querySelector('meta[name="theme-color"]');
    if (themeColorTag && meta) {
      themeColorTag.setAttribute('content', meta.swatches.canvas);
    }
    soundFX.setEnabled(settings.soundEnabled);
    saveSettings(settings);
  }, [settings]);

  const updateProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const startNewGame = useCallback(
    (params: {
      mode: GameMode;
      bot: BotProfile;
      color: PieceColor;
      timeControl: TimeControl;
      repertoire?: RepertoireLine | null;
      initialFen?: string;
      resumeSnapshot?: ActiveGameSnapshot | null;
    }) => {
      if (!params.resumeSnapshot) {
        saveActiveGame(null);
        setActiveSnapshot(null);
      }
      setMatchConfig({
        sessionKey: Date.now(),
        mode: params.mode,
        bot: params.bot,
        color: params.color,
        timeControl: params.timeControl,
        repertoire: params.repertoire ?? null,
        initialFen: params.initialFen ?? params.resumeSnapshot?.initialFen,
        resumeSnapshot: params.resumeSnapshot ?? null,
      });
      setView('play');
    },
    []
  );

  const handleResumeActive = () => {
    if (!activeSnapshot) return;
    startNewGame({
      mode: activeSnapshot.mode,
      bot: activeSnapshot.botSnapshot ?? getBotById(activeSnapshot.botId),
      color: activeSnapshot.playerColor,
      timeControl: activeSnapshot.timeControl,
      repertoire: getRepertoireById(activeSnapshot.repertoireId),
      initialFen: activeSnapshot.initialFen,
      resumeSnapshot: activeSnapshot,
    });
  };

  const handleTrainRepertoireWithCoach = (line: RepertoireLine) => {
    const sparringBot = createNeutralComputerProfile(Math.max(400, profile.elo));
    const tc = getTimeControlById(settings.defaultTimeControlId);
    const prevMastery = profile.repertoireMastery[line.id] ?? {drillsCompleted: 0, coachGames: 0};
    updateProfile({
      ...profile,
      repertoireMastery: {
        ...profile.repertoireMastery,
        [line.id]: {...prevMastery, coachGames: prevMastery.coachGames + 1},
      },
    });
    startNewGame({
      mode: 'repertoire-coach',
      bot: sparringBot,
      color: line.playerColor,
      timeControl: tc,
      repertoire: line,
    });
  };

  const progressionSummary = useMemo(
    () =>
      computePlayerProgression(
        savedGames,
        profile.masteredMomentIds ?? [],
        profile.tacticalThemeStats ?? {},
        profile.reviewPuzzleIds ?? []
      ),
    [savedGames, profile.masteredMomentIds, profile.tacticalThemeStats, profile.reviewPuzzleIds]
  );

  const handleOpenPuzzleTheme = useCallback((theme: string) => {
    setPuzzleThemeFilter(theme);
    setView('puzzles');
  }, []);

  const handleGameCompleted = useCallback(
    (game: SavedGame) => {
      setActiveSnapshot(null);
      // In Mode Test (construction), games remain test-only and do not alter official Elo, stats, or archives
      if (settings.testMode) {
        return;
      }

      setSavedGames((prev) => {
        const next = [game, ...prev];
        saveGamesList(next);
        return next;
      });

    setProfile((prev) => {
      const isWin = game.result === 'win';
      const isDraw = game.result === 'draw';
      const isLoss = game.result === 'loss';
      const nextStreak = isWin ? prev.currentStreak + 1 : 0;

      const defeatedBotIds =
        isWin && !prev.defeatedBotIds.includes(game.opponentId) && BOTS.some((b) => b.id === game.opponentId)
          ? [...prev.defeatedBotIds, game.opponentId]
          : prev.defeatedBotIds;

      const nextElo = typeof game.eloAfter === 'number' ? game.eloAfter : prev.elo;
      const nextHistory =
        typeof game.eloAfter === 'number' && typeof game.eloDelta === 'number'
          ? [
              ...prev.eloHistory,
              {
                date: game.date.slice(0, 10),
                elo: game.eloAfter,
                delta: game.eloDelta,
                opponent: game.opponentName,
                result: game.result,
              },
            ]
          : prev.eloHistory;

      const updated: PlayerProfile = {
        ...prev,
        elo: nextElo,
        peakElo: Math.max(prev.peakElo, nextElo),
        competitiveGames:
          game.mode === 'competitive' ? prev.competitiveGames + 1 : prev.competitiveGames,
        totalGames: prev.totalGames + 1,
        wins: prev.wins + (isWin ? 1 : 0),
        draws: prev.draws + (isDraw ? 1 : 0),
        losses: prev.losses + (isLoss ? 1 : 0),
        whiteWins: prev.whiteWins + (game.playerColor === 'w' && isWin ? 1 : 0),
        whiteDraws: prev.whiteDraws + (game.playerColor === 'w' && isDraw ? 1 : 0),
        whiteLosses: prev.whiteLosses + (game.playerColor === 'w' && isLoss ? 1 : 0),
        blackWins: prev.blackWins + (game.playerColor === 'b' && isWin ? 1 : 0),
        blackDraws: prev.blackDraws + (game.playerColor === 'b' && isDraw ? 1 : 0),
        blackLosses: prev.blackLosses + (game.playerColor === 'b' && isLoss ? 1 : 0),
        currentStreak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
        eloHistory: nextHistory,
        defeatedBotIds,
      };
      saveProfile(updated);
      return updated;
    });
  }, [settings.testMode]);

  const handleUpdateSavedGame = useCallback(
    (updatedGame: SavedGame) => {
      setReviewGame(updatedGame);
      if (settings.testMode) return;
      setSavedGames((prev) => {
        const exists = prev.some((g) => g.id === updatedGame.id);
        const next = exists
          ? prev.map((g) => (g.id === updatedGame.id ? updatedGame : g))
          : [updatedGame, ...prev];
        saveGamesList(next);
        return next;
      });

    if (updatedGame.analysis) {
      const acc =
        updatedGame.playerColor === 'w'
          ? updatedGame.analysis.whiteAccuracy
          : updatedGame.analysis.blackAccuracy;
      setProfile((prev) => {
        const samples = [...prev.accuracySamples.slice(-29), acc];
        const next = {...prev, accuracySamples: samples};
        saveProfile(next);
        return next;
      });
    }
  }, [settings.testMode]);

  const handleSolvePuzzle = (
    puzzleId: string,
    puzzleEloVal: number,
    theme: string,
    usedHint: boolean
  ) => {
    setProfile((prev) => {
      const alreadySolved = prev.solvedPuzzleIds.includes(puzzleId);
      const gain = usedHint
        ? 4
        : Math.max(6, Math.round(16 * (1 / (1 + Math.pow(10, (prev.puzzleElo - puzzleEloVal) / 400)))));
      const nextStreak = prev.puzzleStreak + 1;
      const prevThemeStats = prev.tacticalThemeStats ?? {};
      const curTheme = prevThemeStats[theme] ?? {solved: 0, failed: 0, lastSeenAt: ''};
      const prevReview = prev.reviewPuzzleIds ?? [];
      const next: PlayerProfile = {
        ...prev,
        puzzleElo: alreadySolved ? prev.puzzleElo : prev.puzzleElo + gain,
        solvedPuzzleIds: alreadySolved ? prev.solvedPuzzleIds : [...prev.solvedPuzzleIds, puzzleId],
        puzzleStreak: nextStreak,
        bestPuzzleStreak: Math.max(prev.bestPuzzleStreak, nextStreak),
        tacticalThemeStats: {
          ...prevThemeStats,
          [theme]: {
            solved: curTheme.solved + 1,
            failed: curTheme.failed,
            lastSeenAt: new Date().toISOString(),
          },
        },
        // Remove from spaced-repetition retry queue once solved cleanly (without hint)
        reviewPuzzleIds: usedHint ? prevReview : prevReview.filter((id) => id !== puzzleId),
      };
      saveProfile(next);
      return next;
    });
  };

  const handleFailPuzzle = (puzzleId: string, puzzleEloVal: number, theme: string) => {
    setProfile((prev) => {
      const drop = Math.max(4, Math.round(12 * (1 / (1 + Math.pow(10, (puzzleEloVal - prev.puzzleElo) / 400)))));
      const prevThemeStats = prev.tacticalThemeStats ?? {};
      const curTheme = prevThemeStats[theme] ?? {solved: 0, failed: 0, lastSeenAt: ''};
      const prevReview = prev.reviewPuzzleIds ?? [];
      const nextReview = prevReview.includes(puzzleId) ? prevReview : [puzzleId, ...prevReview].slice(0, 60);
      const next: PlayerProfile = {
        ...prev,
        puzzleElo: Math.max(400, prev.puzzleElo - drop),
        puzzleStreak: 0,
        tacticalThemeStats: {
          ...prevThemeStats,
          [theme]: {
            solved: curTheme.solved,
            failed: curTheme.failed + 1,
            lastSeenAt: new Date().toISOString(),
          },
        },
        reviewPuzzleIds: nextReview,
      };
      saveProfile(next);
      return next;
    });
  };

  const handleRecordTrainingBest = (kind: 'sprint' | 'survival' | 'vision', score: number) => {
    setProfile((prev) => {
      const next: PlayerProfile = {
        ...prev,
        puzzleRushSprintBest:
          kind === 'sprint' ? Math.max(prev.puzzleRushSprintBest || 0, score) : prev.puzzleRushSprintBest || 0,
        puzzleRushSurvivalBest:
          kind === 'survival'
            ? Math.max(prev.puzzleRushSurvivalBest || 0, score)
            : prev.puzzleRushSurvivalBest || 0,
        visionBest:
          kind === 'vision' ? Math.max(prev.visionBest || 0, score) : prev.visionBest || 0,
      };
      saveProfile(next);
      return next;
    });
  };

  const handleCompleteDrill = (repertoireId: string) => {
    setProfile((prev) => {
      const cur = prev.repertoireMastery[repertoireId] ?? {drillsCompleted: 0, coachGames: 0};
      const next: PlayerProfile = {
        ...prev,
        repertoireMastery: {
          ...prev.repertoireMastery,
          [repertoireId]: {...cur, drillsCompleted: cur.drillsCompleted + 1},
        },
      };
      saveProfile(next);
      return next;
    });
  };

  const handleMasterMoment = useCallback((momentId: string) => {
    setProfile((prev) => {
      const current = prev.masteredMomentIds ?? [];
      if (current.includes(momentId)) return prev;
      const next: PlayerProfile = {
        ...prev,
        masteredMomentIds: [...current, momentId],
      };
      saveProfile(next);
      return next;
    });
  }, []);

  const isImmersiveBoardView =
    view === 'play' || view === 'review' || view === 'moments' || view === 'puzzles';
  const collapsed = settings.sidebarCollapsed;
  const division = getDivision(profile.elo);

  const navItems: Array<{id: AppView; label: string; shortLabel: string; icon: React.ComponentType<{className?: string}>}> = [
    {id: 'hub', label: 'Accueil', shortLabel: 'Accueil', icon: Play},
    {id: 'puzzles', label: 'Problèmes', shortLabel: 'Puzzles', icon: Target},
    {id: 'repertoire', label: 'Apprendre', shortLabel: 'Cours', icon: BookOpen},
    {id: 'bots', label: '18 Bots & IA', shortLabel: 'Bots', icon: Bot},
    {id: 'archives', label: 'Parties & Bilan', shortLabel: 'Parties', icon: History},
    {id: 'profile', label: 'Profil & Thèmes', shortLabel: 'Profil', icon: Sliders},
  ];

  const handleSidebarNav = (target: AppView) => {
    if (view === 'play') {
      setActiveSnapshot(loadActiveGame());
    }
    setView(target);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex-row">
      {/* Desktop Persistent Collapsible Left Sidebar (Chess.com Architecture) */}
      <aside
        className={`hidden shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-150 lg:sticky lg:top-0 lg:flex lg:h-screen ${
          collapsed ? 'w-[68px]' : 'w-[210px]'
        }`}
        aria-label="Navigation principale"
      >
        <div className="flex flex-col gap-1 p-2.5">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => handleSidebarNav('hub')}
            className={`mb-2 flex min-h-[44px] items-center rounded-xl px-2 hover:bg-[var(--bg-elevated)] transition-fast ${
              collapsed ? 'justify-center' : 'justify-start'
            }`}
            aria-label="Accueil Grandmaster Arena"
          >
            {collapsed ? <BrandMark className="h-8 w-8" /> : <BrandLogo compact />}
          </button>

          {/* Primary Nav Links */}
          {navItems.map(({id, label, icon: Icon}) => {
            const active =
              view === id ||
              (id === 'hub' && (view === 'play' || view === 'new-game')) ||
              (id === 'archives' && view === 'review') ||
              (id === 'profile' && view === 'moments');
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSidebarNav(id)}
                title={collapsed ? label : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-fast ${
                  collapsed ? 'justify-center px-0' : ''
                } ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active && id === 'hub' ? 'fill-current' : ''}`} />
                {!collapsed && <span className="truncate">{label}</span>}
              </button>
            );
          })}
        </div>

        {/* Bottom Profile & Collapse Controls */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] p-2.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleSidebarNav('profile')}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3 py-2 text-left hover:border-[var(--accent)]/50 transition-fast"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                  {profile.username || 'Joueur'}
                </p>
                <p className="text-[11px]" style={{color: division.color}}>
                  {division.name}
                </p>
              </div>
              <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                {profile.elo}
              </span>
            </button>
          )}

          {!collapsed && (
            <div className="px-0.5">
              <PWAInstallButton compact />
            </div>
          )}

          <button
            type="button"
            onClick={() => setSettings((s) => ({...s, sidebarCollapsed: !s.sidebarCollapsed}))}
            className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-fast ${
              collapsed ? 'justify-center px-0' : ''
            }`}
            aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
            title={collapsed ? 'Déplier le menu' : 'Replier le menu'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            {!collapsed && <span>Replier</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header (scrolls naturally, hidden on immersive play/review) */}
      {!isImmersiveBoardView && (
        <header className="relative z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur-md lg:hidden">
          <div className="flex h-12 items-center justify-between gap-3 px-3">
            <button
              type="button"
              onClick={() => setView('hub')}
              className="focus-visible:outline-none"
              aria-label="Accueil Grandmaster Arena"
            >
              <BrandLogo compact />
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setView('profile')}
                className="font-mono-num text-xs font-bold text-[var(--accent)] whitespace-nowrap"
              >
                {profile.elo} Elo
              </button>
              <PWAInstallButton compact />
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <main className="min-w-0 flex-1">
        {view === 'hub' && (
          <HubView
            profile={profile}
            settings={settings}
            savedGames={savedGames}
            activeSnapshot={activeSnapshot}
            criticalMomentsCount={progressionSummary.criticalMoments.length}
            onNavigate={setView}
            onResumeActive={handleResumeActive}
            onOpenReview={(g) => {
              setReviewGame(g);
              setView('review');
            }}
            onTrainRepertoire={handleTrainRepertoireWithCoach}
          />
        )}

        {view === 'new-game' && (
          <NewGameView
            playerElo={profile.elo}
            fictionalElo={profile.fictionalElo}
            defaultTimeControlId={settings.defaultTimeControlId}
            onBack={() => setView('hub')}
            onNavigate={setView}
            onStartGame={startNewGame}
          />
        )}

        {view === 'bots' && (
          <BotSelectorView
            playerElo={profile.elo}
            fictionalElo={profile.fictionalElo}
            defeatedBotIds={profile.defeatedBotIds}
            defaultTimeControlId={settings.defaultTimeControlId}
            onUpdateFictionalElo={(elo) => updateProfile({...profile, fictionalElo: elo})}
            onBack={() => setView('new-game')}
            onStartGame={startNewGame}
          />
        )}

        {view === 'repertoire' && (
          <RepertoireView
            mastery={profile.repertoireMastery}
            settings={settings}
            onCompleteDrill={handleCompleteDrill}
            onTrainWithCoach={handleTrainRepertoireWithCoach}
          />
        )}

        {view === 'puzzles' && (
          <PuzzlesView
            playerElo={profile.elo}
            puzzleElo={profile.puzzleElo}
            solvedPuzzleIds={profile.solvedPuzzleIds}
            reviewPuzzleIds={profile.reviewPuzzleIds ?? []}
            puzzleStreak={profile.puzzleStreak}
            puzzleRushSprintBest={profile.puzzleRushSprintBest || 0}
            puzzleRushSurvivalBest={profile.puzzleRushSurvivalBest || 0}
            visionBest={profile.visionBest || 0}
            tacticalProfile={progressionSummary.tacticalProfile}
            initialThemeFilter={puzzleThemeFilter}
            onClearInitialTheme={() => setPuzzleThemeFilter(null)}
            settings={settings}
            onSolvePuzzle={handleSolvePuzzle}
            onFailPuzzle={handleFailPuzzle}
            onRecordTrainingBest={handleRecordTrainingBest}
            onBack={() => setView('hub')}
          />
        )}

        {view === 'archives' && (
          <ArchivesView
            games={savedGames}
            onOpenReview={(g) => {
              setReviewGame(g);
              setView('review');
            }}
            onDeleteGame={(id) => {
              const next = savedGames.filter((g) => g.id !== id);
              setSavedGames(next);
              saveGamesList(next);
            }}
            onImportPgnGame={(imported) => {
              const next = [imported, ...savedGames];
              setSavedGames(next);
              saveGamesList(next);
            }}
          />
        )}

        {view === 'moments' && (
          <CriticalMomentsView
            moments={progressionSummary.criticalMoments}
            masteredMomentIds={profile.masteredMomentIds ?? []}
            playerElo={profile.elo}
            settings={settings}
            onMasterMoment={handleMasterMoment}
            onNavigate={setView}
          />
        )}

        {view === 'profile' && (
          <ProfileSettingsView
            profile={profile}
            settings={settings}
            savedGamesCount={savedGames.length}
            progression={progressionSummary}
            onNavigate={setView}
            onOpenPuzzleTheme={handleOpenPuzzleTheme}
            onUpdateProfile={updateProfile}
            onUpdateSettings={setSettings}
            onImportAll={(data) => {
              setProfile(data.profile);
              setSettings(data.settings);
              setSavedGames(data.games);
            }}
            onResetForPublish={() => {
              const fresh = resetProfileForPublish(settings);
              setProfile(fresh.profile);
              setSettings(fresh.settings);
              setSavedGames(fresh.games);
              setActiveSnapshot(null);
            }}
            onResetAll={() => {
              const fresh = resetAllData();
              setProfile(fresh.profile);
              setSettings(fresh.settings);
              setSavedGames(fresh.games);
              setActiveSnapshot(null);
            }}
          />
        )}

        {view === 'play' && matchConfig && (
          <GameArena
            key={matchConfig.sessionKey}
            mode={matchConfig.mode}
            playerName={profile.username}
            playerColor={matchConfig.color}
            bot={matchConfig.bot}
            timeControl={matchConfig.timeControl}
            repertoire={matchConfig.repertoire}
            initialFen={matchConfig.initialFen}
            playerElo={profile.elo}
            competitiveGames={profile.competitiveGames}
            settings={settings}
            resumeSnapshot={matchConfig.resumeSnapshot}
            onToggleSound={() => setSettings((s) => ({...s, soundEnabled: !s.soundEnabled}))}
            onGameCompleted={handleGameCompleted}
            onOpenReview={(g) => {
              setReviewGame(g);
              setView('review');
            }}
            onRematch={() =>
              startNewGame({
                mode: matchConfig.mode,
                bot:
                  matchConfig.mode === 'competitive'
                    ? generateCompetitiveOpponent(profile.elo)
                    : matchConfig.bot,
                color: matchConfig.mode === 'competitive' ? (Math.random() < 0.5 ? 'w' : 'b') : matchConfig.color,
                timeControl: matchConfig.timeControl,
                repertoire: matchConfig.repertoire,
                initialFen: matchConfig.initialFen,
              })
            }
            onExit={() => {
              setActiveSnapshot(loadActiveGame());
              setView('hub');
            }}
          />
        )}

        {view === 'review' && reviewGame && (
          <PostGameReview
            key={reviewGame.id}
            game={reviewGame}
            playerElo={profile.elo}
            settings={settings}
            progression={progressionSummary}
            onUpdateGame={handleUpdateSavedGame}
            onBack={() => setView('archives')}
          />
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Tab Bar (~7% viewport height, hidden in immersive play/review) */}
      {!isImmersiveBoardView && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe lg:hidden"
          aria-label="Navigation mobile"
        >
          <div className="grid h-14 grid-cols-6 items-center">
            {navItems.map(({id, shortLabel, icon: Icon}) => {
              const active = view === id || (id === 'hub' && view === 'new-game');
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-fast ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate text-[10px] font-medium leading-none">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <OfflineIndicator />
    </div>
  );
}
