export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type ThemeId = 'classic-tournament-dark' | 'club-gold' | 'classic-light' | 'steel-cobalt';

export type GameMode = 'competitive' | 'bot' | 'coach' | 'repertoire-coach';

export type AppView =
  | 'hub'
  | 'new-game'
  | 'play'
  | 'bots'
  | 'puzzles'
  | 'repertoire'
  | 'review'
  | 'moments'
  | 'archives'
  | 'profile';

export interface TimeControl {
  id: string;
  label: string;
  category: 'Bullet' | 'Blitz' | 'Rapide' | 'Classique' | 'Libre';
  initialSec: number; // 0 = unlimited
  incrementSec: number;
}

export interface BotEngineConfig {
  depth: number;
  randomnessCp: number;
  blunderRate: number; // 0 to 0.45
  aggression: number; // multiplier for king attack & forward pieces
  positional: number; // multiplier for center & pawn structure
  endgameFocus: number; // bonus for trading down into clean endgames
  mobilityWeight: number;
  // Fine human-like cognitive traits (Lot 1)
  stockfishDepth?: number;
  multiPv?: number;
  hangPieceProb?: number; // probability of overlooking a 1-move blunder / undefended piece
  tunnelVisionProb?: number; // probability of ignoring opponent's immediate threat
  greedyCaptureBias?: number; // grabs pawns/material even when dangerous
  earlyQueenBias?: number; // Nelson-style early queen raids
  kingSafetyNeglect?: number; // delays castling or weakens own king shield
  endgameImprecision?: number; // extra centipawn noise in endgame
  isNeutralComputer?: boolean;
}

export type BotTier =
  | 'Néophyte'
  | 'Amateur'
  | 'Club'
  | 'Avancé'
  | 'Maître'
  | 'Ordinateur'
  | 'Compétition';

export interface BotProfile {
  id: string;
  rank: number; // 1 to 18 (0 for neutral computer / dynamic competitive opponent)
  tier?: BotTier;
  name: string;
  title: string;
  elo: number;
  style: string;
  tagline: string;
  description: string;
  errorProfile?: string;
  accentColor: string;
  monogram: string;
  favoriteOpenings: string[];
  config: BotEngineConfig;
  quotes: {
    start: string;
    capture: string;
    check: string;
    win: string;
    loss: string;
  };
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'theory'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface BoardMoveBadge {
  square: string;
  classification: MoveClassification;
}

export interface Premove {
  from: string;
  to: string;
}

export interface BoardArrow {
  from: string;
  to: string;
  kind: 'opportunity' | 'theory' | 'risk' | 'played';
  label?: string;
}

export interface RecordedMove {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  color: PieceColor;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp?: number;
  evalCp?: number;
  mateBefore?: number | null;
  mateAfter?: number | null;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestLineUci?: string[];
  bestLineSan?: string[];
  threatMoveUci?: string;
  threatMoveSan?: string;
  classification?: MoveClassification;
  cpLoss?: number;
  engineSource?: 'stockfish' | 'local';
  localComment?: string;
  aiComment?: CoachReviewMoveAI;
  timestampMs: number;
}

export interface KeyMoment {
  ply: number;
  san: string;
  color: PieceColor;
  type: 'brilliant' | 'missed_opportunity' | 'blunder' | 'turning_point';
  title: string;
  description: string;
  evalBefore: number;
  evalAfter: number;
  bestMoveSan?: string;
}

export interface CoachSummaryAI {
  headline: string;
  overview: string;
  strengths: string[];
  improvements: string[];
  trainingPlan: string[];
}

export interface CoachReviewMoveAI {
  title: string;
  comment: string;
  whyBetter: string;
  takeaway: string;
  // Lot 2 Expert Coach enriched fields
  headline?: string;
  explanation?: string;
  concept?: string;
  hint?: string;
  arrows?: BoardArrow[];
}

export interface CoachChatMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
  concept?: string;
  suggestedLine?: string;
  arrows?: BoardArrow[];
  timestampMs: number;
}

export interface CoachAskResponse {
  answer: string;
  concept: string;
  suggestedLine: string;
  arrows: BoardArrow[];
}

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface PhaseAccuracyStats {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
  openingMoves: number;
  middlegameMoves: number;
  endgameMoves: number;
}

export interface WeaknessPattern {
  id: string;
  label: string;
  count: number;
  severity: 'high' | 'medium' | 'low';
  description: string;
}

export interface PriorityTrainingAxis {
  id: string;
  title: string;
  metric: string;
  advice: string;
  actionView: AppView;
  actionLabel: string;
  actionTheme?: string;
}

export interface TacticalThemeStat {
  theme: string;
  solved: number;
  failed: number;
  total: number;
  rate: number;
  lastSeenAt?: string;
}

export interface TacticalProfileSummary {
  totalAttempts: number;
  solvedCount: number;
  reviewQueueCount: number;
  themeStats: TacticalThemeStat[];
  weakestThemes: TacticalThemeStat[];
  strongestThemes: TacticalThemeStat[];
}

export interface CriticalMomentItem {
  id: string;
  gameId: string;
  gameDate: string;
  opponentName: string;
  opponentElo: number;
  ply: number;
  playerColor: PieceColor;
  phase: GamePhase;
  fenBefore: string;
  playedSan: string;
  playedUci: string;
  bestMoveUci: string;
  bestMoveSan: string;
  bestLineUci?: string[];
  bestLineSan?: string[];
  cpLoss: number;
  evalBeforeCp: number;
  evalAfterCp: number;
  classification: MoveClassification;
  localHint: string;
}

export interface PlayerProgressionSummary {
  analyzedGamesCount: number;
  overallAccuracy: number | null;
  phaseAccuracy: PhaseAccuracyStats;
  accuracyTrend: Array<{gameId: string; date: string; accuracy: number; opponent: string}>;
  weaknesses: WeaknessPattern[];
  priorityAxes: PriorityTrainingAxis[];
  criticalMoments: CriticalMomentItem[];
  tacticalProfile: TacticalProfileSummary;
}

export interface CoachMoveFeedback {
  headline: string;
  explanation: string;
  principle: string;
  opportunityNote: string;
  riskNote: string;
  source: 'local' | 'gemini';
  arrows: BoardArrow[];
  classification?: MoveClassification;
  inTheory?: boolean;
}

export interface GameAnalysis {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteGameRating?: number;
  blackGameRating?: number;
  engineSource?: 'stockfish' | 'local';
  counts: {
    white: Record<MoveClassification, number>;
    black: Record<MoveClassification, number>;
  };
  keyMoments: KeyMoment[];
  aiSummary?: CoachSummaryAI;
  analyzedAt: number;
}

export interface SavedGame {
  id: string;
  date: string;
  mode: GameMode;
  playerColor: PieceColor;
  opponentId: string;
  opponentName: string;
  opponentElo: number;
  timeControlLabel: string;
  result: 'win' | 'loss' | 'draw';
  termination: string;
  eloBefore?: number;
  eloAfter?: number;
  eloDelta?: number;
  repertoireId?: string;
  repertoireName?: string;
  pgn: string;
  initialFen?: string;
  finalFen: string;
  moves: RecordedMove[];
  analysis?: GameAnalysis;
}

export interface ActiveGameSnapshot {
  mode: GameMode;
  playerColor: PieceColor;
  botId: string;
  botSnapshot?: BotProfile;
  timeControl: TimeControl;
  whiteTimeMs: number;
  blackTimeMs: number;
  moves: RecordedMove[];
  fen: string;
  initialFen?: string;
  repertoireId?: string;
  savedAt: number;
}

export type TacticalThemeLabel =
  | 'Mat en 1'
  | 'Mat en 2'
  | 'Mat du couloir'
  | 'Pièce en prise'
  | 'Fourchette'
  | 'Clouage'
  | 'Enfilade'
  | 'Découverte'
  | 'Déviation'
  | 'Sacrifice'
  | 'Finale'
  | 'Tactique';

export interface TacticalPuzzle {
  id: string;
  index: number;
  title: string;
  theme: TacticalThemeLabel;
  elo: number;
  fen: string;
  setupMoveUci?: string; // Lichess opponent blunder move that triggers the tactic
  solutionUci: string[]; // Alternating player moves and forced opponent replies
  hint: string;
  explanation: string;
  tags?: string[];
  source?: 'builtin' | 'lichess-cc0';
}

export interface RepertoireLine {
  id: string;
  name: string;
  eco: string;
  category: 'opening' | 'defense';
  playerColor: PieceColor;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  summary: string;
  movesSan: string[];
  principles: string[];
  trapsToAvoid: string[];
  keyIdea: string;
}

export interface EloHistoryPoint {
  date: string;
  elo: number;
  delta: number;
  opponent: string;
  result: 'win' | 'loss' | 'draw';
}

export interface PlayerProfile {
  username: string;
  elo: number;
  fictionalElo: number; // Editable training Elo (never affects competitive Elo)
  peakElo: number;
  competitiveGames: number;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  whiteWins: number;
  whiteDraws: number;
  whiteLosses: number;
  blackWins: number;
  blackDraws: number;
  blackLosses: number;
  currentStreak: number;
  bestStreak: number;
  accuracySamples: number[];
  eloHistory: EloHistoryPoint[];
  defeatedBotIds: string[];
  puzzleElo: number;
  solvedPuzzleIds: string[];
  puzzleStreak: number;
  bestPuzzleStreak: number;
  puzzleRushSprintBest: number;
  puzzleRushSurvivalBest: number;
  visionBest: number;
  repertoireMastery: Record<string, {drillsCompleted: number; coachGames: number}>;
  masteredMomentIds: string[];
  tacticalThemeStats: Record<string, {solved: number; failed: number; lastSeenAt: string}>;
  reviewPuzzleIds: string[];
}

export interface AppSettings {
  themeId: ThemeId;
  soundEnabled: boolean;
  showCoordinates: boolean;
  showCoachArrows: boolean;
  showLiveMoveBadges: boolean;
  autoPromoteQueen: boolean;
  premoveEnabled: boolean;
  animationsEnabled: boolean;
  confirmResign: boolean;
  sidebarCollapsed: boolean;
  defaultTimeControlId: string;
  testMode: boolean;
}

export interface RiskOpportunityReport {
  evalCp: number;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  threatMoveUci: string | null;
  threatMoveSan: string | null;
  hangingSquares: string[];
  arrows: BoardArrow[];
  localAdvice: Omit<CoachMoveFeedback, 'source' | 'arrows'>;
}
