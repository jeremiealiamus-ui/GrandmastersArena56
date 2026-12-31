import type {BotTier} from '../types/chess';

export type CoachMood = 'neutral' | 'happy' | 'alert';

export type GamificationIconId =
  | 'crown-1'
  | 'crown-2'
  | 'crown-3'
  | 'streak-flame'
  | 'puzzle-bolt'
  | 'trophy';

export interface SpriteCrop {
  /** Path to full sprite sheet inside public/assets/sheets/ */
  sheetUrl: string;
  /** Total columns in the sheet */
  cols: number;
  /** Total rows in the sheet */
  rows: number;
  /** 0-indexed column */
  col: number;
  /** 0-indexed row */
  row: number;
  /** Zoom factor (>1 crops out the dark spacing around circular medallions cleanly) */
  zoom: number;
  /** Fine X percentage center (0..100) for background-position */
  posX: number;
  /** Fine Y percentage center (0..100) for background-position */
  posY: number;
}

export interface AvatarAssetSpec {
  id: string;
  label: string;
  /** Preferred individual file (used automatically if sliced via scripts/slice_assets.py) */
  individualUrl: string;
  /** Direct standalone image OR sprite-sheet crop fallback (zero-terminal mode) */
  standaloneUrl?: string;
  sprite?: SpriteCrop;
  ringColor: string;
  fallbackBg: string;
  monogram: string;
  isMasterPrestigious?: boolean;
}

export const TIER_RING_PALETTE: Record<BotTier | 'Coach' | 'Joueur', {ring: string; bg: string}> = {
  Coach: {ring: '#81B64C', bg: '#F2ECE1'},
  Ordinateur: {ring: '#7E96AB', bg: '#5D7285'},
  Compétition: {ring: '#81B64C', bg: '#3E463B'},
  Joueur: {ring: '#81B64C', bg: '#3E463B'},
  Néophyte: {ring: '#86EFAC', bg: '#CBEAD8'},
  Amateur: {ring: '#FBBF24', bg: '#F5DFB0'},
  Club: {ring: '#38BDF8', bg: '#C8DFEE'},
  Avancé: {ring: '#F87171', bg: '#E6A69A'},
  Maître: {ring: '#EAB308', bg: '#1C382C'},
};

// Helper for 2x2 circular sprite sheets (bots-neophyte.png, bots-club.png)
function grid2x2(sheet: string, col: 0 | 1, row: 0 | 1): SpriteCrop {
  // Circles sit centered around ~27.5% and ~72.5% with diameter ~39% of image
  const xMap = [27.5, 72.5];
  const yMap = [27.5, 72.5];
  return {
    sheetUrl: `/assets/sheets/${sheet}`,
    cols: 2,
    rows: 2,
    col,
    row,
    zoom: 2.68,
    posX: xMap[col],
    posY: yMap[row],
  };
}

// Helper for 3x2 circular sprite sheets (4:3 aspect ratio: bots-amateur.png, bots-master.png)
function grid3x2(sheet: string, col: 0 | 1 | 2, row: 0 | 1): SpriteCrop {
  const xMap = [22.5, 50.0, 77.5];
  const yMap = [28.0, 70.5];
  return {
    sheetUrl: `/assets/sheets/${sheet}`,
    cols: 3,
    rows: 2,
    col,
    row,
    zoom: 3.1,
    posX: xMap[col],
    posY: yMap[row],
  };
}

export const COACH_MOOD_ASSETS: Record<CoachMood, {individualUrl: string; standaloneUrl: string; ring: string; bg: string}> = {
  neutral: {
    individualUrl: '/assets/avatars/coach-neutral.webp',
    standaloneUrl: '/assets/sheets/coach-neutral.png',
    ring: '#81B64C',
    bg: '#F2ECE1',
  },
  happy: {
    individualUrl: '/assets/avatars/coach-happy.webp',
    standaloneUrl: '/assets/sheets/coach-happy.png',
    ring: '#4ADE80',
    bg: '#EAF2E4',
  },
  alert: {
    individualUrl: '/assets/avatars/coach-alert.webp',
    standaloneUrl: '/assets/sheets/coach-alert.png',
    ring: '#F0B429',
    bg: '#F5E6D3',
  },
};

export const AVATAR_ASSETS: Record<string, AvatarAssetSpec> = {
  'engine-stockfish': {
    id: 'engine-stockfish',
    label: 'Ordinateur Stockfish',
    individualUrl: '/assets/avatars/engine-stockfish.webp',
    standaloneUrl: '/assets/sheets/engine-stockfish.png',
    ringColor: '#7E96AB',
    fallbackBg: '#5D7285',
    monogram: 'SF',
  },
  'player-default': {
    id: 'player-default',
    label: 'Joueur',
    individualUrl: '/assets/avatars/player-default.webp',
    sprite: grid3x2('bots-master.png', 2, 1),
    ringColor: '#81B64C',
    fallbackBg: '#3E463B',
    monogram: 'VO',
  },

  // ── NÉOPHYTE (2x2 : bots-neophyte.png) ──
  'bot-01-leo': {
    id: 'bot-01-leo',
    label: 'Léo',
    individualUrl: '/assets/avatars/bot-01-leo.webp',
    sprite: grid2x2('bots-neophyte.png', 0, 0),
    ringColor: '#86EFAC',
    fallbackBg: '#CBEAD8',
    monogram: 'LE',
  },
  'bot-02-chloe': {
    id: 'bot-02-chloe',
    label: 'Chloé',
    individualUrl: '/assets/avatars/bot-02-chloe.webp',
    sprite: grid2x2('bots-neophyte.png', 1, 0),
    ringColor: '#C4B5FD',
    fallbackBg: '#DDD6F3',
    monogram: 'CH',
  },
  'bot-03-lucas': {
    id: 'bot-03-lucas',
    label: 'Lucas',
    individualUrl: '/assets/avatars/bot-03-lucas.webp',
    sprite: grid2x2('bots-neophyte.png', 0, 1),
    ringColor: '#94A3B8',
    fallbackBg: '#D8E2EC',
    monogram: 'LU',
  },
  'bot-04-claire': {
    id: 'bot-04-claire',
    label: 'Claire',
    individualUrl: '/assets/avatars/bot-04-claire.webp',
    sprite: grid2x2('bots-neophyte.png', 1, 1),
    ringColor: '#60A5FA',
    fallbackBg: '#D2E6F7',
    monogram: 'CL',
  },

  // ── AMATEUR (3x2 : bots-amateur.png) ──
  'bot-05-sam': {
    id: 'bot-05-sam',
    label: 'Sam',
    individualUrl: '/assets/avatars/bot-05-sam.webp',
    sprite: grid3x2('bots-amateur.png', 0, 0),
    ringColor: '#FB923C',
    fallbackBg: '#F7D9BC',
    monogram: 'SA',
  },
  'bot-06-enzo': {
    id: 'bot-06-enzo',
    label: 'Enzo',
    individualUrl: '/assets/avatars/bot-06-enzo.webp',
    sprite: grid3x2('bots-amateur.png', 1, 0),
    ringColor: '#F59E0B',
    fallbackBg: '#F5DFB0',
    monogram: 'EN',
  },
  'bot-07-ines': {
    id: 'bot-07-ines',
    label: 'Inès',
    individualUrl: '/assets/avatars/bot-07-ines.webp',
    sprite: grid3x2('bots-amateur.png', 2, 0),
    ringColor: '#EC4899',
    fallbackBg: '#F4CFD9',
    monogram: 'IN',
  },
  'bot-08-maya': {
    id: 'bot-08-maya',
    label: 'Maya',
    individualUrl: '/assets/avatars/bot-08-maya.webp',
    sprite: grid3x2('bots-amateur.png', 0, 1),
    ringColor: '#FB7185',
    fallbackBg: '#F7D0CB',
    monogram: 'MA',
  },
  'bot-09-noah': {
    id: 'bot-09-noah',
    label: 'Noah',
    individualUrl: '/assets/avatars/bot-09-noah.webp',
    sprite: grid3x2('bots-amateur.png', 1, 1),
    ringColor: '#34D399',
    fallbackBg: '#C8E6D7',
    monogram: 'NO',
  },

  // ── CLUB (2x2 : bots-club.png) ──
  'bot-10-karim': {
    id: 'bot-10-karim',
    label: 'Karim',
    individualUrl: '/assets/avatars/bot-10-karim.webp',
    sprite: grid2x2('bots-club.png', 0, 0),
    ringColor: '#81B64C',
    fallbackBg: '#C9DFB5',
    monogram: 'KA',
  },
  'bot-11-amir': {
    id: 'bot-11-amir',
    label: 'Amir',
    individualUrl: '/assets/avatars/bot-11-amir.webp',
    sprite: grid2x2('bots-club.png', 1, 0),
    ringColor: '#2DD4BF',
    fallbackBg: '#C2E4DF',
    monogram: 'AM',
  },
  'bot-12-sophie': {
    id: 'bot-12-sophie',
    label: 'Sophie',
    individualUrl: '/assets/avatars/bot-12-sophie.webp',
    sprite: grid2x2('bots-club.png', 0, 1),
    ringColor: '#38BDF8',
    fallbackBg: '#C8DFEE',
    monogram: 'SO',
  },
  'bot-13-hugo': {
    id: 'bot-13-hugo',
    label: 'Hugo',
    individualUrl: '/assets/avatars/bot-13-hugo.webp',
    sprite: grid2x2('bots-club.png', 1, 1),
    ringColor: '#A855F7',
    fallbackBg: '#DDD0EC',
    monogram: 'HU',
  },

  // ── AVANCÉ & MAÎTRE (3x2 : bots-master.png) ──
  'bot-14-nadia': {
    id: 'bot-14-nadia',
    label: 'Nadia',
    individualUrl: '/assets/avatars/bot-14-nadia.webp',
    sprite: grid3x2('bots-master.png', 0, 0),
    ringColor: '#EF4444',
    fallbackBg: '#E6A69A',
    monogram: 'NA',
  },
  'bot-15-thomas': {
    id: 'bot-15-thomas',
    label: 'Thomas',
    individualUrl: '/assets/avatars/bot-15-thomas.webp',
    sprite: grid3x2('bots-master.png', 1, 0),
    ringColor: '#14B8A6',
    fallbackBg: '#9EC7C3',
    monogram: 'TH',
  },
  'bot-16-elena': {
    id: 'bot-16-elena',
    label: 'Elena',
    individualUrl: '/assets/avatars/bot-16-elena.webp',
    sprite: grid3x2('bots-master.png', 2, 0),
    ringColor: '#EAB308',
    fallbackBg: '#DFC584',
    monogram: 'EL',
  },
  'bot-17-viktor': {
    id: 'bot-17-viktor',
    label: 'Viktor',
    individualUrl: '/assets/avatars/bot-17-viktor.webp',
    sprite: grid3x2('bots-master.png', 0, 1),
    ringColor: '#EAB308',
    fallbackBg: '#2B3354',
    monogram: 'VK',
    isMasterPrestigious: true,
  },
  'bot-18-kronos': {
    id: 'bot-18-kronos',
    label: 'Kronos GM',
    individualUrl: '/assets/avatars/bot-18-kronos.webp',
    sprite: grid3x2('bots-master.png', 1, 1),
    ringColor: '#EAB308',
    fallbackBg: '#1C382C',
    monogram: 'GM',
    isMasterPrestigious: true,
  },
};

export interface UiIconSpec {
  id: string;
  label: string;
  individualUrl: string;
  sheetUrl: string;
  /** Center position on ui-medals.png (16:9 sheet) */
  posX: number;
  posY: number;
  bgSizePct: number;
  accentColor: string;
}

export const DIVISION_MEDAL_ASSETS: Record<string, UiIconSpec> = {
  Novice: {
    id: 'div-novice',
    label: 'Division Novice',
    individualUrl: '/assets/ui/div-novice.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 10.0,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#9CA3AF',
  },
  Apprenti: {
    id: 'div-apprenti',
    label: 'Division Apprenti',
    individualUrl: '/assets/ui/div-apprenti.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 21.5,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#60A5FA',
  },
  Bronze: {
    id: 'div-bronze',
    label: 'Division Bronze',
    individualUrl: '/assets/ui/div-bronze.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 33.0,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#CD7F32',
  },
  Argent: {
    id: 'div-argent',
    label: 'Division Argent',
    individualUrl: '/assets/ui/div-argent.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 44.3,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#CBD5E1',
  },
  Or: {
    id: 'div-or',
    label: 'Division Or',
    individualUrl: '/assets/ui/div-or.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 55.8,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#EAB308',
  },
  Platine: {
    id: 'div-platine',
    label: 'Division Platine',
    individualUrl: '/assets/ui/div-platine.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 67.2,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#38BDF8',
  },
  Diamant: {
    id: 'div-diamant',
    label: 'Division Diamant',
    individualUrl: '/assets/ui/div-diamant.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 78.6,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#A78BFA',
  },
  Maître: {
    id: 'div-maitre',
    label: 'Division Maître',
    individualUrl: '/assets/ui/div-maitre.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 90.0,
    posY: 34.5,
    bgSizePct: 860,
    accentColor: '#81B64C',
  },
};

export const GAMIFICATION_ICON_ASSETS: Record<GamificationIconId, UiIconSpec> = {
  'crown-1': {
    id: 'crown-1',
    label: '1 Couronne',
    individualUrl: '/assets/ui/crown-1.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 13.5,
    posY: 67.5,
    bgSizePct: 760,
    accentColor: '#EAB308',
  },
  'crown-2': {
    id: 'crown-2',
    label: '2 Couronnes',
    individualUrl: '/assets/ui/crown-2.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 28.0,
    posY: 67.5,
    bgSizePct: 760,
    accentColor: '#EAB308',
  },
  'crown-3': {
    id: 'crown-3',
    label: '3 Couronnes',
    individualUrl: '/assets/ui/crown-3.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 42.6,
    posY: 66.5,
    bgSizePct: 720,
    accentColor: '#FACC15',
  },
  'streak-flame': {
    id: 'streak-flame',
    label: 'Série en cours',
    individualUrl: '/assets/ui/streak-flame.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 57.3,
    posY: 66.5,
    bgSizePct: 760,
    accentColor: '#F97316',
  },
  'puzzle-bolt': {
    id: 'puzzle-bolt',
    label: 'Tactique / Puzzles',
    individualUrl: '/assets/ui/puzzle-bolt.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 71.8,
    posY: 66.5,
    bgSizePct: 780,
    accentColor: '#FACC15',
  },
  trophy: {
    id: 'trophy',
    label: 'Victoire / Trophée',
    individualUrl: '/assets/ui/trophy.webp',
    sheetUrl: '/assets/sheets/ui-medals.png',
    posX: 86.2,
    posY: 66.5,
    bgSizePct: 740,
    accentColor: '#EAB308',
  },
};
