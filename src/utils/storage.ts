import {DEFAULT_TIME_CONTROL_ID} from '../data/themes';
import type {ActiveGameSnapshot, AppSettings, PlayerProfile, SavedGame} from '../types/chess';

const STORAGE_KEYS = {
  PROFILE: 'gma_profile_v1',
  SETTINGS: 'gma_settings_v1',
  GAMES: 'gma_saved_games_v1',
  ACTIVE_GAME: 'gma_active_game_v1',
};

export function createDefaultProfile(): PlayerProfile {
  const today = new Date().toISOString().slice(0, 10);
  return {
    username: 'Joueur',
    elo: 250,
    fictionalElo: 250,
    peakElo: 250,
    competitiveGames: 0,
    totalGames: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    whiteWins: 0,
    whiteDraws: 0,
    whiteLosses: 0,
    blackWins: 0,
    blackDraws: 0,
    blackLosses: 0,
    currentStreak: 0,
    bestStreak: 0,
    accuracySamples: [],
    eloHistory: [
      {
        date: today,
        elo: 250,
        delta: 0,
        opponent: 'Départ',
        result: 'draw',
      },
    ],
    defeatedBotIds: [],
    puzzleElo: 400,
    solvedPuzzleIds: [],
    puzzleStreak: 0,
    bestPuzzleStreak: 0,
    puzzleRushSprintBest: 0,
    puzzleRushSurvivalBest: 0,
    visionBest: 0,
    repertoireMastery: {},
    masteredMomentIds: [],
    tacticalThemeStats: {},
    reviewPuzzleIds: [],
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    themeId: 'classic-tournament-dark',
    soundEnabled: true,
    showCoordinates: true,
    showCoachArrows: true,
    showLiveMoveBadges: true,
    autoPromoteQueen: false,
    premoveEnabled: true,
    animationsEnabled: true,
    confirmResign: true,
    sidebarCollapsed: false,
    defaultTimeControlId: DEFAULT_TIME_CONTROL_ID,
    testMode: false,
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const merged: PlayerProfile = {...createDefaultProfile(), ...parsed};
    // Auto-migrate existing unplayed legacy 1000 Elo profiles to 250 Elo
    if ((merged.competitiveGames ?? 0) === 0 && merged.elo === 1000) {
      const today = new Date().toISOString().slice(0, 10);
      merged.elo = 250;
      merged.peakElo = 250;
      merged.eloHistory = [{date: today, elo: 250, delta: 0, opponent: 'Départ', result: 'draw'}];
      if (typeof parsed.fictionalElo !== 'number') {
        merged.fictionalElo = 250;
      }
      saveProfile(merged);
    } else if (typeof parsed.fictionalElo !== 'number') {
      merged.fictionalElo = Math.max(250, Math.min(2400, Math.round(merged.elo / 50) * 50));
    }
    return merged;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    // Auto-migrate removed emerald-esport theme to classic-tournament-dark
    if (parsed.themeId === 'emerald-esport') {
      parsed.themeId = 'classic-tournament-dark';
    }
    return {...createDefaultSettings(), ...(parsed as Partial<AppSettings>)};
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSavedGames(): SavedGame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GAMES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGamesList(games: SavedGame[]): void {
  try {
    // Keep up to 100 latest games locally
    localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(games.slice(0, 100)));
  } catch {
    // If quota exceeded, trim older games and retry
    try {
      localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(games.slice(0, 35)));
    } catch {
      // Ignore
    }
  }
}

export function loadActiveGame(): ActiveGameSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_GAME);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveGameSnapshot;
  } catch {
    return null;
  }
}

export function saveActiveGame(snapshot: ActiveGameSnapshot | null): void {
  try {
    if (!snapshot) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_GAME);
    } else {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_GAME, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore
  }
}

export function exportAllDataJson(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: loadProfile(),
      settings: loadSettings(),
      games: loadSavedGames(),
    },
    null,
    2
  );
}

export function importAllDataJson(jsonText: string): {
  profile: PlayerProfile;
  settings: AppSettings;
  games: SavedGame[];
} | null {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') return null;
    const profile = {...createDefaultProfile(), ...(parsed.profile || {})};
    const settings = {...createDefaultSettings(), ...(parsed.settings || {})};
    const games = Array.isArray(parsed.games) ? (parsed.games as SavedGame[]) : [];
    saveProfile(profile);
    saveSettings(settings);
    saveGamesList(games);
    return {profile, settings, games};
  } catch {
    return null;
  }
}

export function resetProfileForPublish(currentSettings: AppSettings): {
  profile: PlayerProfile;
  settings: AppSettings;
  games: SavedGame[];
} {
  const profile = createDefaultProfile();
  const cleanSettings: AppSettings = {...currentSettings, testMode: false};
  saveProfile(profile);
  saveSettings(cleanSettings);
  saveGamesList([]);
  saveActiveGame(null);
  return {profile, settings: cleanSettings, games: []};
}

export function resetAllData(): {
  profile: PlayerProfile;
  settings: AppSettings;
  games: SavedGame[];
} {
  const profile = createDefaultProfile();
  const settings = createDefaultSettings();
  saveProfile(profile);
  saveSettings(settings);
  saveGamesList([]);
  saveActiveGame(null);
  return {profile, settings, games: []};
}
