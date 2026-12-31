import {TACTICAL_PUZZLES} from '../data/puzzles';
import type {TacticalPuzzle} from '../types/chess';

let cachedAllPuzzles: TacticalPuzzle[] | null = null;
let inflightPromise: Promise<TacticalPuzzle[]> | null = null;

/**
 * Loads the 48 built-in handcrafted puzzles merged with the 500 curated Lichess CC0 puzzles
 * stored statically in /data/puzzles-pack.json (cached offline by Workbox PWA).
 */
export async function loadAllTacticalPuzzles(): Promise<TacticalPuzzle[]> {
  if (cachedAllPuzzles) return cachedAllPuzzles;
  if (inflightPromise) return inflightPromise;

  const builtIns: TacticalPuzzle[] = TACTICAL_PUZZLES.map((p) => ({
    ...p,
    source: 'builtin',
  }));

  inflightPromise = fetch('/data/puzzles-pack.json')
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {puzzles?: TacticalPuzzle[]};
      const external = Array.isArray(data.puzzles) ? data.puzzles : [];
      cachedAllPuzzles = [...builtIns, ...external];
      return cachedAllPuzzles;
    })
    .catch(() => {
      // Seamless offline fallback before first cache
      cachedAllPuzzles = builtIns;
      return builtIns;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function getBuiltinPuzzles(): TacticalPuzzle[] {
  return TACTICAL_PUZZLES;
}
