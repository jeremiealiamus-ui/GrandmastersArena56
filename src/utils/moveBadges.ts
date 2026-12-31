import type {MoveClassification} from '../types/chess';

export interface MoveBadgeMeta {
  label: string;
  shortLabel: string;
  symbol: string;
  bg: string;
  fg: string;
  textColor: string;
}

export const MOVE_BADGE_META: Record<MoveClassification, MoveBadgeMeta> = {
  brilliant: {
    label: 'Brillant',
    shortLabel: 'Brillant !!',
    symbol: '!!',
    bg: '#1BADA6',
    fg: '#FFFFFF',
    textColor: '#2DD4BF',
  },
  great: {
    label: 'Super coup',
    shortLabel: 'Super !',
    symbol: '!',
    bg: '#5B8BB4',
    fg: '#FFFFFF',
    textColor: '#60A5FA',
  },
  best: {
    label: 'Meilleur coup',
    shortLabel: 'Meilleur ★',
    symbol: '★',
    bg: '#81B64C',
    fg: '#FFFFFF',
    textColor: '#4ADE80',
  },
  excellent: {
    label: 'Excellent',
    shortLabel: 'Excellent',
    symbol: '✓',
    bg: '#96BC4B',
    fg: '#FFFFFF',
    textColor: '#86EFAC',
  },
  theory: {
    label: 'Théorie',
    shortLabel: 'Livre',
    symbol: 'B',
    bg: '#A88865',
    fg: '#FFFFFF',
    textColor: '#D6B18B',
  },
  good: {
    label: 'Bon coup',
    shortLabel: 'Bon',
    symbol: '○',
    bg: '#7A9972',
    fg: '#FFFFFF',
    textColor: '#94A3B8',
  },
  inaccuracy: {
    label: 'Imprécision',
    shortLabel: 'Imprécision ?!',
    symbol: '?!',
    bg: '#F0C15C',
    fg: '#1C1917',
    textColor: '#FBBF24',
  },
  mistake: {
    label: 'Erreur',
    shortLabel: 'Erreur ?',
    symbol: '?',
    bg: '#E6912C',
    fg: '#FFFFFF',
    textColor: '#FB923C',
  },
  miss: {
    label: 'Occasion manquée',
    shortLabel: 'Manqué ✕',
    symbol: '✕',
    bg: '#E06C62',
    fg: '#FFFFFF',
    textColor: '#F87171',
  },
  blunder: {
    label: 'Gaffe',
    shortLabel: 'Gaffe ??',
    symbol: '??',
    bg: '#CA3431',
    fg: '#FFFFFF',
    textColor: '#EF4444',
  },
};

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'theory',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];
