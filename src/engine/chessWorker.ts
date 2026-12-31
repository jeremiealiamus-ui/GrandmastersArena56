import type {BotEngineConfig, PieceColor, RecordedMove, RepertoireLine} from '../types/chess';
import {
  analyzeFullGame,
  analyzePositionForCoach,
  computeBestLine,
  searchBestMove,
  type GameRatingContext,
} from './chessEngine';

type WorkerRequest =
  | {id: string; type: 'bestMove'; fen: string; config: BotEngineConfig; useBook?: boolean}
  | {id: string; type: 'bestLine'; fen: string; maxPlies?: number}
  | {
      id: string;
      type: 'coachPosition';
      fen: string;
      playerColor: PieceColor;
      playedMovesSan: string[];
      repertoire?: RepertoireLine | null;
    }
  | {
      id: string;
      type: 'analyzeGame';
      moves: RecordedMove[];
      repertoire?: RepertoireLine | null;
      ratingCtx?: GameRatingContext;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'bestMove') {
      const result = searchBestMove(msg.fen, msg.config, msg.useBook ?? true);
      self.postMessage({id: msg.id, type: 'result', payload: result});
      return;
    }

    if (msg.type === 'bestLine') {
      const result = computeBestLine(msg.fen, msg.maxPlies ?? 4);
      self.postMessage({id: msg.id, type: 'result', payload: result});
      return;
    }

    if (msg.type === 'coachPosition') {
      const report = analyzePositionForCoach(
        msg.fen,
        msg.playerColor,
        msg.playedMovesSan,
        msg.repertoire
      );
      self.postMessage({id: msg.id, type: 'result', payload: report});
      return;
    }

    if (msg.type === 'analyzeGame') {
      const res = analyzeFullGame(
        msg.moves,
        msg.repertoire,
        (pct) => {
          self.postMessage({id: msg.id, type: 'progress', pct});
        },
        msg.ratingCtx
      );
      self.postMessage({id: msg.id, type: 'result', payload: res});
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Erreur moteur Web Worker',
    });
  }
};
