import type {
  CoachAskResponse,
  CoachReviewMoveAI,
  CoachSummaryAI,
  GamePhase,
  KeyMoment,
  MoveClassification,
  PhaseAccuracyStats,
  PieceColor,
} from '../types/chess';

export interface CoachMoveApiResponse {
  headline: string;
  explanation: string;
  principle: string;
  opportunityNote: string;
  riskNote: string;
}

export async function fetchCoachMoveExplanation(payload: {
  fen: string;
  playerColor: PieceColor;
  playerElo?: number;
  lastMoveSan?: string;
  bestMoveSan?: string | null;
  threatMoveSan?: string | null;
  evalCp: number;
  repertoireName?: string;
  repertoirePrinciples?: string[];
  moveHistory: string[];
  classification?: MoveClassification;
}): Promise<CoachMoveApiResponse> {
  const res = await fetch('/api/coach/move', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Coach Gemini temporairement indisponible.');
  }
  return data as CoachMoveApiResponse;
}

export async function fetchReviewMoveCommentary(payload: {
  ply: number;
  san: string;
  side: PieceColor;
  playerElo?: number;
  phase?: GamePhase;
  fenBefore: string;
  fenAfter: string;
  evalBefore: number;
  evalAfter: number;
  mateBefore?: number | null;
  mateAfter?: number | null;
  cpLoss: number;
  classification: MoveClassification;
  bestMoveSan?: string;
  pvSan?: string[];
  threatMoveSan?: string;
  recentMoves: string[];
}): Promise<CoachReviewMoveAI> {
  const res = await fetch('/api/coach/review-move', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Commentaire IA indisponible.');
  }
  return data as CoachReviewMoveAI;
}

export async function askCoachQuestion(payload: {
  question: string;
  fen: string;
  fenBefore?: string;
  moveSan?: string;
  bestMoveSan?: string;
  pvSan?: string[];
  evalCp?: number;
  mateAfter?: number | null;
  classification?: MoveClassification;
  playerColor: PieceColor;
  playerElo?: number;
  moveHistory?: string[];
  chatHistory?: Array<{role: 'user' | 'coach'; text: string}>;
  hintOnly?: boolean;
}): Promise<CoachAskResponse> {
  const res = await fetch('/api/coach/ask', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Impossible de contacter le Coach IA.');
  }
  return data as CoachAskResponse;
}

export async function fetchPostGameSummary(payload: {
  pgn: string;
  playerColor: PieceColor;
  playerElo?: number;
  result: string;
  opponentName: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  keyMoments: KeyMoment[];
  counts: Record<MoveClassification, number>;
  phaseStats?: PhaseAccuracyStats;
  recurringWeaknesses?: string[];
}): Promise<CoachSummaryAI> {
  const res = await fetch('/api/coach/summary', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Synthèse post-partie indisponible.');
  }
  return data as CoachSummaryAI;
}
