import {Chess} from 'chess.js';
import type {
  CriticalMomentItem,
  GamePhase,
  PhaseAccuracyStats,
  PlayerProgressionSummary,
  PriorityTrainingAxis,
  RecordedMove,
  SavedGame,
  TacticalProfileSummary,
  TacticalThemeStat,
  WeaknessPattern,
} from '../types/chess';

const PIECE_MAT: Record<string, number> = {
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

/**
 * Classifies a position/ply into Opening, Middlegame, or Endgame
 * based on move number and remaining non-pawn material.
 */
export function classifyMovePhase(ply: number, fen: string): GamePhase {
  let whiteNonPawn = 0;
  let blackNonPawn = 0;
  let queens = 0;
  try {
    const c = new Chess(fen);
    for (const row of c.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'p' || cell.type === 'k') continue;
        const val = PIECE_MAT[cell.type] ?? 0;
        if (cell.type === 'q') queens++;
        if (cell.color === 'w') whiteNonPawn += val;
        else blackNonPawn += val;
      }
    }
  } catch {
    return ply <= 20 ? 'opening' : ply >= 60 ? 'endgame' : 'middlegame';
  }

  if ((queens === 0 && whiteNonPawn <= 14 && blackNonPawn <= 14) || (whiteNonPawn <= 13 && blackNonPawn <= 13)) {
    return 'endgame';
  }
  if (ply <= 20 && whiteNonPawn >= 20 && blackNonPawn >= 20) {
    return 'opening';
  }
  return 'middlegame';
}

function moveAccuracyFromCpLoss(cpLoss: number): number {
  const loss = Math.max(0, cpLoss);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.004354 * loss) - 3.1669));
}

function buildLocalCriticalHint(move: RecordedMove, phase: GamePhase): string {
  const phaseLabel =
    phase === 'opening' ? 'l’ouverture' : phase === 'endgame' ? 'la finale' : 'le milieu de jeu';
  if (move.classification === 'miss') {
    return `Opportunité tactique manquée dans ${phaseLabel} : observez les captures forcées, échecs ou pièces adverses peu défendues.`;
  }
  if (move.classification === 'blunder') {
    return `Attention à la sécurité : ${move.san} cède un avantage majeur. Cherchez un coup plus sûr qui défend ou contre-attaque.`;
  }
  return `Dans ${phaseLabel}, une suite plus précise que ${move.san} conservait l’initiative.`;
}

/**
 * Computes a complete longitudinal progression profile 100% locally from saved analyzed games.
 */
export function computePlayerProgression(
  savedGames: SavedGame[],
  masteredMomentIds: string[] = [],
  tacticalThemeStats: Record<string, {solved: number; failed: number; lastSeenAt: string}> = {},
  reviewPuzzleIds: string[] = []
): PlayerProgressionSummary {
  const analyzedGames = savedGames.filter((g) => Boolean(g.analysis) && g.moves.length > 0);

  let openingAccSum = 0;
  let openingMoves = 0;
  let midAccSum = 0;
  let middlegameMoves = 0;
  let endAccSum = 0;
  let endgameMoves = 0;

  let openingBlunders = 0;
  let midBlunders = 0;
  let endBlunders = 0;
  let missedWins = 0;
  let tacticalMistakes = 0;
  let timeLosses = 0;

  const accuracyTrend: PlayerProgressionSummary['accuracyTrend'] = [];
  const criticalMoments: CriticalMomentItem[] = [];

  // Process chronologically (oldest -> newest) for trend chart
  const chronological = [...analyzedGames].reverse();

  for (const game of chronological) {
    if (!game.analysis) continue;
    const playerAcc =
      game.playerColor === 'w' ? game.analysis.whiteAccuracy : game.analysis.blackAccuracy;

    accuracyTrend.push({
      gameId: game.id,
      date: game.date.slice(0, 10),
      accuracy: playerAcc,
      opponent: game.opponentName,
    });

    if (game.result === 'loss' && game.termination.toLowerCase().includes('temps')) {
      timeLosses++;
    }

    for (const mv of game.moves) {
      if (mv.color !== game.playerColor) continue;
      const phase = classifyMovePhase(mv.ply, mv.fenBefore);
      const cpLoss = mv.cpLoss ?? 0;
      const mvAcc = moveAccuracyFromCpLoss(cpLoss);

      if (phase === 'opening') {
        openingAccSum += mvAcc;
        openingMoves++;
      } else if (phase === 'middlegame') {
        midAccSum += mvAcc;
        middlegameMoves++;
      } else {
        endAccSum += mvAcc;
        endgameMoves++;
      }

      const cls = mv.classification;
      if (cls === 'blunder') {
        if (phase === 'opening') openingBlunders++;
        else if (phase === 'middlegame') midBlunders++;
        else endBlunders++;
      }
      if (cls === 'miss') {
        missedWins++;
      }
      if (cls === 'blunder' || cls === 'mistake') {
        tacticalMistakes++;
      }

      // Extract critical moments suitable for interactive replay
      if (
        (cls === 'blunder' || cls === 'mistake' || cls === 'miss') &&
        mv.bestMoveUci &&
        mv.bestMoveSan &&
        mv.bestMoveUci !== mv.uci &&
        (cpLoss >= 100 || cls === 'miss')
      ) {
        criticalMoments.push({
          id: `${game.id}_ply_${mv.ply}`,
          gameId: game.id,
          gameDate: game.date,
          opponentName: game.opponentName,
          opponentElo: game.opponentElo,
          ply: mv.ply,
          playerColor: game.playerColor,
          phase,
          fenBefore: mv.fenBefore,
          playedSan: mv.san,
          playedUci: mv.uci,
          bestMoveUci: mv.bestMoveUci,
          bestMoveSan: mv.bestMoveSan,
          bestLineUci: mv.bestLineUci,
          bestLineSan: mv.bestLineSan,
          cpLoss,
          evalBeforeCp: mv.evalBeforeCp ?? 0,
          evalAfterCp: mv.evalCp ?? 0,
          classification: cls,
          localHint: buildLocalCriticalHint(mv, phase),
        });
      }
    }
  }

  const phaseAccuracy: PhaseAccuracyStats = {
    opening: openingMoves > 0 ? Math.round((openingAccSum / openingMoves) * 10) / 10 : null,
    middlegame: middlegameMoves > 0 ? Math.round((midAccSum / middlegameMoves) * 10) / 10 : null,
    endgame: endgameMoves > 0 ? Math.round((endAccSum / endgameMoves) * 10) / 10 : null,
    openingMoves,
    middlegameMoves,
    endgameMoves,
  };

  const overallAccuracy =
    accuracyTrend.length > 0
      ? Math.round(
          (accuracyTrend.reduce((acc, item) => acc + item.accuracy, 0) / accuracyTrend.length) * 10
        ) / 10
      : null;

  // Rank recurring weaknesses
  const weaknesses: WeaknessPattern[] = [];

  if (openingBlunders >= 1 || (phaseAccuracy.opening !== null && phaseAccuracy.opening < 75)) {
    weaknesses.push({
      id: 'opening-precision',
      label: 'Gaffes & imprécisions en ouverture',
      count: openingBlunders,
      severity: openingBlunders >= 3 || (phaseAccuracy.opening ?? 100) < 65 ? 'high' : 'medium',
      description:
        'Des pertes matérielles ou de développement surviennent dès les 10 premiers coups. Travaillez 2 ouvertures simples et le roque rapide.',
    });
  }

  if (midBlunders >= 1 || tacticalMistakes >= 3) {
    weaknesses.push({
      id: 'middlegame-tactics',
      label: 'Vigilance tactique & pièces en prise',
      count: midBlunders + tacticalMistakes,
      severity: midBlunders >= 3 ? 'high' : 'medium',
      description:
        'Vérifiez systématiquement échecs, captures et menaces adverses avant chaque coup en milieu de jeu.',
    });
  }

  if (missedWins >= 1) {
    weaknesses.push({
      id: 'missed-opportunities',
      label: 'Opportunités tactiques manquées',
      count: missedWins,
      severity: missedWins >= 3 ? 'high' : 'medium',
      description:
        'Vous obtenez de bonnes positions mais laissez parfois passer des gains tactiques directs.',
    });
  }

  if (endBlunders >= 1 || (phaseAccuracy.endgame !== null && phaseAccuracy.endgame < 72)) {
    weaknesses.push({
      id: 'endgame-technique',
      label: 'Technique & conversion en finale',
      count: endBlunders,
      severity: endBlunders >= 2 || (phaseAccuracy.endgame ?? 100) < 65 ? 'high' : 'medium',
      description:
        'Activez votre roi en finale et poussez vos pions passés avec méthode pour convertir vos avantages.',
    });
  }

  if (timeLosses >= 1) {
    weaknesses.push({
      id: 'time-management',
      label: 'Gestion du temps à la pendule',
      count: timeLosses,
      severity: timeLosses >= 2 ? 'high' : 'low',
      description:
        'Quelques défaites au temps ont été enregistrées. Jouez plus fluide en ouverture pour garder de la marge en finale.',
    });
  }

  // Build unified Tactical Profile from puzzle attempts
  const themeStats: TacticalThemeStat[] = Object.entries(tacticalThemeStats)
    .map(([theme, st]) => {
      const solved = st?.solved ?? 0;
      const failed = st?.failed ?? 0;
      const total = solved + failed;
      return {
        theme,
        solved,
        failed,
        total,
        rate: total > 0 ? Math.round((solved / total) * 100) : 0,
        lastSeenAt: st?.lastSeenAt,
      };
    })
    .filter((s) => s.total > 0)
    .sort((a, b) => a.rate - b.rate || b.failed - a.failed);

  const totalAttempts = themeStats.reduce((sum, s) => sum + s.total, 0);
  const solvedCount = themeStats.reduce((sum, s) => sum + s.solved, 0);
  const weakestThemes = themeStats.filter((s) => s.failed > 0 && s.rate < 75).slice(0, 3);
  const strongestThemes = [...themeStats]
    .filter((s) => s.solved >= 2 && s.rate >= 75)
    .sort((a, b) => b.rate - a.rate || b.solved - a.solved)
    .slice(0, 3);

  const tacticalProfile: TacticalProfileSummary = {
    totalAttempts,
    solvedCount,
    reviewQueueCount: reviewPuzzleIds.length,
    themeStats,
    weakestThemes,
    strongestThemes,
  };

  if (weakestThemes[0]) {
    const wt = weakestThemes[0];
    weaknesses.push({
      id: `tactic-${wt.theme.toLowerCase().replace(/\s+/g, '-')}`,
      label: `Motif tactique fragile : ${wt.theme}`,
      count: wt.failed,
      severity: wt.rate < 45 ? 'high' : 'medium',
      description: `${wt.rate}% de réussite en puzzles sur « ${wt.theme} » (${wt.solved}/${wt.total}). Travailler ce motif renforcera directement votre vision en partie.`,
    });
  }

  // Sort critical moments: unmastered first, then highest impact (cpLoss) & most recent
  const masteredSet = new Set(masteredMomentIds);
  const sortedMoments = [...criticalMoments].sort((a, b) => {
    const aDone = masteredSet.has(a.id) ? 1 : 0;
    const bDone = masteredSet.has(b.id) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return b.cpLoss - a.cpLoss;
  });

  // Build Top 3 Priority Training Axes dynamically (combining real games + tactical puzzles)
  const priorityAxes: PriorityTrainingAxis[] = [];
  const unmasteredCount = sortedMoments.filter((m) => !masteredSet.has(m.id)).length;

  if (unmasteredCount > 0) {
    priorityAxes.push({
      id: 'axis-critical-moments',
      title: 'Corriger vos moments critiques réels',
      metric: `${unmasteredCount} position${unmasteredCount > 1 ? 's' : ''} à rejouer`,
      advice:
        'Rejouez les tournants exacts de vos propres parties jusqu’à trouver le coup Stockfish sans indice.',
      actionView: 'moments',
      actionLabel: 'Rejouer mes moments',
    });
  }

  if (weakestThemes[0]) {
    const wt = weakestThemes[0];
    priorityAxes.push({
      id: 'axis-weak-tactic',
      title: `Renforcer le motif « ${wt.theme} »`,
      metric: `${wt.rate}% de réussite (${wt.solved}/${wt.total}) · ${reviewPuzzleIds.length} à revoir`,
      advice: `Faites une courte série ciblée sur « ${wt.theme} » et demandez un indice au Coach IA si vous hésitez.`,
      actionView: 'puzzles',
      actionLabel: `Driller : ${wt.theme}`,
      actionTheme: wt.theme,
    });
  } else if (reviewPuzzleIds.length > 0) {
    priorityAxes.push({
      id: 'axis-review-puzzles',
      title: 'Revoir vos puzzles ratés',
      metric: `${reviewPuzzleIds.length} puzzle${reviewPuzzleIds.length > 1 ? 's' : ''} en file « À revoir »`,
      advice: 'La répétition des tactiques manquées ancre les schémas gagnants durablement.',
      actionView: 'puzzles',
      actionLabel: 'Ouvrir « À revoir »',
      actionTheme: '__review__',
    });
  }

  // Pick weakest phase if analyzed
  const phaseCandidates: Array<{phase: GamePhase; acc: number}> = [];
  if (phaseAccuracy.opening !== null) phaseCandidates.push({phase: 'opening', acc: phaseAccuracy.opening});
  if (phaseAccuracy.middlegame !== null)
    phaseCandidates.push({phase: 'middlegame', acc: phaseAccuracy.middlegame});
  if (phaseAccuracy.endgame !== null) phaseCandidates.push({phase: 'endgame', acc: phaseAccuracy.endgame});
  phaseCandidates.sort((a, b) => a.acc - b.acc);

  if (phaseCandidates[0] && priorityAxes.length < 3) {
    const weakest = phaseCandidates[0];
    if (weakest.phase === 'opening') {
      priorityAxes.push({
        id: 'axis-opening',
        title: 'Solidifier vos 10 premiers coups',
        metric: `Précision Ouverture : ${weakest.acc}%`,
        advice:
          'Répétez 1 ouverture Blancs et 1 défense Noirs dans le module Apprendre pour éviter les pièges précoces.',
        actionView: 'repertoire',
        actionLabel: 'Travailler mes ouvertures',
      });
    } else if (weakest.phase === 'middlegame') {
      priorityAxes.push({
        id: 'axis-tactics',
        title: 'Affûter le calcul en milieu de jeu',
        metric: `Précision Milieu : ${weakest.acc}%`,
        advice:
          'Faites 5 à 10 problèmes tactiques quotidiens (fourchettes, clouages, pièces non défendues).',
        actionView: 'puzzles',
        actionLabel: 'Faire des Problèmes',
      });
    } else {
      priorityAxes.push({
        id: 'axis-endgame',
        title: 'Convertir vos finales sans gaffe',
        metric: `Précision Finale : ${weakest.acc}%`,
        advice:
          'Entraînez-vous contre l’Ordinateur neutre calibré à votre Elo pour pratiquer la technique de finale.',
        actionView: 'bots',
        actionLabel: 'S’entraîner contre l’IA',
      });
    }
  }

  if (priorityAxes.length < 3) {
    priorityAxes.push({
      id: 'axis-puzzles-daily',
      title: 'Réflexes tactiques & vision',
      metric:
        missedWins > 0
          ? `${missedWins} gain${missedWins > 1 ? 's' : ''} manqué${missedWins > 1 ? 's' : ''}`
          : 'Pack 548 puzzles progressifs',
      advice:
        'Enchaînez 5 à 10 puzzles adaptés à votre Elo pour construire votre profil tactique.',
      actionView: 'puzzles',
      actionLabel: 'Lancer Problèmes',
    });
  }

  if (priorityAxes.length < 3) {
    priorityAxes.push({
      id: 'axis-competitive-test',
      title: 'Valider vos acquis en Compétition',
      metric: `${analyzedGames.length} partie${analyzedGames.length > 1 ? 's' : ''} analysée${analyzedGames.length > 1 ? 's' : ''}`,
      advice:
        'Jouez une partie classée Compétition puis lancez l’analyse Stockfish pour enrichir votre profil d’apprentissage.',
      actionView: 'new-game',
      actionLabel: 'Nouvelle partie',
    });
  }

  return {
    analyzedGamesCount: analyzedGames.length,
    overallAccuracy,
    phaseAccuracy,
    accuracyTrend: accuracyTrend.slice(-20),
    weaknesses,
    priorityAxes: priorityAxes.slice(0, 3),
    criticalMoments: sortedMoments.slice(0, 40),
    tacticalProfile,
  };
}
