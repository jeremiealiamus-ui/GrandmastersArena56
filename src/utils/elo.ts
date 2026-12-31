export interface DivisionInfo {
  name: string;
  minElo: number;
  nextElo: number | null;
  color: string;
}

export const DIVISIONS: DivisionInfo[] = [
  {name: 'Novice', minElo: 0, nextElo: 500, color: '#9CA3AF'},
  {name: 'Apprenti', minElo: 500, nextElo: 800, color: '#60A5FA'},
  {name: 'Bronze', minElo: 800, nextElo: 1050, color: '#CD7F32'},
  {name: 'Argent', minElo: 1050, nextElo: 1300, color: '#CBD5E1'},
  {name: 'Or', minElo: 1300, nextElo: 1600, color: '#EAB308'},
  {name: 'Platine', minElo: 1600, nextElo: 1900, color: '#38BDF8'},
  {name: 'Diamant', minElo: 1900, nextElo: 2200, color: '#A78BFA'},
  {name: 'Maître', minElo: 2200, nextElo: null, color: '#81B64C'},
];

export function getDivision(elo: number): DivisionInfo {
  let current = DIVISIONS[0];
  for (const div of DIVISIONS) {
    if (elo >= div.minElo) current = div;
  }
  return current;
}

export function getKFactor(elo: number, gamesPlayed: number): number {
  if (gamesPlayed < 15) return 40;
  if (elo >= 2000) return 16;
  return 24;
}

export function expectedScore(playerElo: number, opponentElo: number): number {
  return 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
}

export function computeEloChange(
  playerElo: number,
  opponentElo: number,
  result: 'win' | 'draw' | 'loss',
  gamesPlayed: number
): {newElo: number; delta: number} {
  const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  const k = getKFactor(playerElo, gamesPlayed);
  const exp = expectedScore(playerElo, opponentElo);
  const rawDelta = Math.round(k * (score - exp));
  const delta = result === 'win' ? Math.max(1, rawDelta) : result === 'loss' ? Math.min(-1, rawDelta) : rawDelta;
  const newElo = Math.max(100, playerElo + delta);
  return {newElo, delta: newElo - playerElo};
}

export function previewEloStakes(playerElo: number, opponentElo: number, gamesPlayed: number) {
  return {
    win: computeEloChange(playerElo, opponentElo, 'win', gamesPlayed).delta,
    draw: computeEloChange(playerElo, opponentElo, 'draw', gamesPlayed).delta,
    loss: computeEloChange(playerElo, opponentElo, 'loss', gamesPlayed).delta,
  };
}
