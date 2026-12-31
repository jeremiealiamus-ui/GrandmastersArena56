import type {ThemeId, TimeControl} from '../types/chess';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  isLight: boolean;
  swatches: {
    canvas: string;
    surface: string;
    accent: string;
    boardLight: string;
    boardDark: string;
  };
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'classic-tournament-dark',
    name: 'Tournoi Classique (Sombre)',
    subtitle: 'Charbon mat chaleureux, plateau crème/vert FIDE et vert tournoi',
    isLight: false,
    swatches: {
      canvas: '#262421',
      surface: '#302E2B',
      accent: '#81B64C',
      boardLight: '#EEEED2',
      boardDark: '#769656',
    },
  },
  {
    id: 'club-gold',
    name: 'Club Moderne (Or & Noyer)',
    subtitle: 'Salon d’échecs sombre, bois noyer et accents or',
    isLight: false,
    swatches: {
      canvas: '#0F1115',
      surface: '#171A21',
      accent: '#EAB308',
      boardLight: '#EADBC8',
      boardDark: '#7C563B',
    },
  },
  {
    id: 'classic-light',
    name: 'Tournoi Classique (Clair)',
    subtitle: 'Surface albâtre lumineuse, érable et feutre vert FIDE',
    isLight: true,
    swatches: {
      canvas: '#F3F6F4',
      surface: '#FFFFFF',
      accent: '#15803D',
      boardLight: '#EFE8D8',
      boardDark: '#4A7C59',
    },
  },
  {
    id: 'steel-cobalt',
    name: 'Acier & Cobalt',
    subtitle: 'Mode analytique bleu nuit et haute visibilité cobalt',
    isLight: false,
    swatches: {
      canvas: '#090E1A',
      surface: '#111827',
      accent: '#38BDF8',
      boardLight: '#DCE4EE',
      boardDark: '#3B5570',
    },
  },
];

// Default time control across ALL games: Rapide 10 min (10+0)
export const DEFAULT_TIME_CONTROL_ID = 'rapid-10-0';

export const TIME_CONTROLS: TimeControl[] = [
  {id: 'rapid-10-0', label: '10 min', category: 'Rapide', initialSec: 600, incrementSec: 0},
  {id: 'rapid-15-10', label: '15+10', category: 'Rapide', initialSec: 900, incrementSec: 10},
  {id: 'blitz-5-0', label: '5 min', category: 'Blitz', initialSec: 300, incrementSec: 0},
  {id: 'blitz-3-2', label: '3+2', category: 'Blitz', initialSec: 180, incrementSec: 2},
  {id: 'bullet-1-0', label: '1 min', category: 'Bullet', initialSec: 60, incrementSec: 0},
  {id: 'classic-30-0', label: '30 min', category: 'Classique', initialSec: 1800, incrementSec: 0},
  {id: 'unlimited', label: 'Illimité', category: 'Libre', initialSec: 0, incrementSec: 0},
];

export function getTimeControlById(id?: string): TimeControl {
  return TIME_CONTROLS.find((t) => t.id === id) ?? TIME_CONTROLS[0];
}
