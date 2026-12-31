import React, {useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  FileUp,
  History,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {GameMode, RecordedMove, SavedGame} from '../types/chess';
import {engineClient} from '../engine/workerClient';

interface ArchivesViewProps {
  games: SavedGame[];
  onOpenReview: (game: SavedGame) => void;
  onDeleteGame: (id: string) => void;
  onImportPgnGame: (game: SavedGame) => void;
}

export const ArchivesView: React.FC<ArchivesViewProps> = ({
  games,
  onOpenReview,
  onDeleteGame,
  onImportPgnGame,
}) => {
  const [filter, setFilter] = useState<'all' | GameMode>('all');
  const [showImport, setShowImport] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return games;
    return games.filter((g) => g.mode === filter);
  }, [games, filter]);

  const handleImport = async () => {
    setImportError(null);
    const trimmed = pgnInput.trim();
    if (!trimmed) {
      setImportError('Collez un PGN ou une position FEN valide.');
      return;
    }

    // 1. Check if input looks like a standalone FEN string
    const looksLikeFen =
      !trimmed.includes('\n') &&
      trimmed.split('/').length === 8 &&
      trimmed.split(/\s+/).length >= 4;

    if (looksLikeFen) {
      try {
        const fenChess = new Chess(trimmed);
        const side = fenChess.turn();
        const legalMoves = fenChess.moves({verbose: true});
        if (legalMoves.length === 0) {
          setImportError('Cette position FEN est déjà terminée (mat ou pat).');
          return;
        }
        // Seed with Stockfish's top 4-ply principal variation so PostGameReview immediately shows arrows, eval & PV
        const pv = await engineClient
          .getContinuationLine(fenChess.fen(), 4)
          .catch(() => ({uci: [] as string[], san: [] as string[]}));
        const replay = new Chess(fenChess.fen());
        const recorded: RecordedMove[] = [];
        for (let i = 0; i < pv.uci.length; i++) {
          const fenBefore = replay.fen();
          const uci = pv.uci[i];
          const mv = replay.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: (uci.slice(4, 5) || undefined) as 'q' | 'r' | 'b' | 'n' | undefined,
          });
          if (!mv) break;
          recorded.push({
            ply: i + 1,
            san: mv.san,
            uci,
            from: mv.from,
            to: mv.to,
            color: mv.color,
            fenBefore,
            fenAfter: replay.fen(),
            timestampMs: Date.now(),
          });
        }
        const importedFen: SavedGame = {
          id: `fen_${Date.now()}`,
          date: new Date().toISOString(),
          mode: 'bot',
          playerColor: side,
          opponentId: 'fen-import',
          opponentName: 'Position FEN (Stockfish PV)',
          opponentElo: 1800,
          timeControlLabel: 'FEN',
          result: 'draw',
          termination: 'Position importée (FEN)',
          pgn: `[SetUp "1"]\n[FEN "${fenChess.fen()}"]\n\n${recorded.map((m) => m.san).join(' ')} *`,
          initialFen: fenChess.fen(),
          finalFen: replay.fen(),
          moves: recorded,
        };
        onImportPgnGame(importedFen);
        setShowImport(false);
        setPgnInput('');
        onOpenReview(importedFen);
        return;
      } catch {
        setImportError('Position FEN invalide. Vérifiez les 6 champs FEN.');
        return;
      }
    }

    // 2. Otherwise parse as PGN (with optional SetUp/FEN header support)
    try {
      const parsed = new Chess();
      parsed.loadPgn(trimmed);
      const verboseMoves = parsed.history({verbose: true});
      if (verboseMoves.length === 0) {
        setImportError('Aucun coup valide trouvé dans ce PGN.');
        return;
      }

      const headers = parsed.getHeaders();
      const initialFen = headers.FEN ? headers.FEN : undefined;
      const replay = initialFen ? new Chess(initialFen) : new Chess();
      const recorded: RecordedMove[] = [];
      for (let i = 0; i < verboseMoves.length; i++) {
        const fenBefore = replay.fen();
        const mv = replay.move(verboseMoves[i].san);
        recorded.push({
          ply: i + 1,
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          from: mv.from,
          to: mv.to,
          color: mv.color,
          fenBefore,
          fenAfter: replay.fen(),
          timestampMs: Date.now(),
        });
      }

      const imported: SavedGame = {
        id: `pgn_${Date.now()}`,
        date: new Date().toISOString(),
        mode: 'bot',
        playerColor: 'w',
        opponentId: 'pgn-import',
        opponentName: headers.Black || 'Import PGN',
        opponentElo: Number(headers.BlackElo) || 1500,
        timeControlLabel: 'Importé',
        result: headers.Result === '1-0' ? 'win' : headers.Result === '0-1' ? 'loss' : 'draw',
        termination: 'Partie importée (PGN)',
        pgn: parsed.pgn(),
        initialFen,
        finalFen: replay.fen(),
        moves: recorded,
      };
      onImportPgnGame(imported);
      setShowImport(false);
      setPgnInput('');
      onOpenReview(imported);
    } catch {
      setImportError('Format PGN ou FEN invalide. Vérifiez la notation.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 py-4 pb-24 sm:px-6 lg:pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Archives & Parties Sauvegardées
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Stockées localement hors-ligne · {games.length} partie{games.length > 1 ? 's' : ''} archivée{games.length > 1 ? 's' : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowImport(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <FileUp className="h-4 w-4 text-[var(--accent)]" />
          Importer PGN / FEN
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 w-fit">
        {(
          [
            {id: 'all', label: 'Toutes'},
            {id: 'competitive', label: 'Compétition Elo'},
            {id: 'bot', label: 'Bots'},
            {id: 'coach', label: 'Coach'},
            {id: 'repertoire-coach', label: 'Ouvertures'},
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-fast ${
              filter === f.id
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Games List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <History className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="mt-3 font-display text-base font-semibold text-[var(--text-primary)]">
            Aucune partie enregistrée dans cette catégorie
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Vos parties jouées hors-ligne ou en ligne sont automatiquement sauvegardées ici pour analyse coup par coup.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((g) => {
            const playerAcc = g.analysis
              ? g.playerColor === 'w'
                ? g.analysis.whiteAccuracy
                : g.analysis.blackAccuracy
              : null;
            return (
              <div
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <span
                      className={
                        g.result === 'win'
                          ? 'text-[var(--accent)]'
                          : g.result === 'loss'
                            ? 'text-red-400'
                            : 'text-[var(--text-secondary)]'
                      }
                    >
                      {g.result === 'win' ? 'Victoire' : g.result === 'loss' ? 'Défaite' : 'Nulle'}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span>
                      contre {g.opponentName} ({g.opponentElo})
                    </span>
                    {typeof g.eloDelta === 'number' && (
                      <span
                        className={`font-mono-num text-xs ${
                          g.eloDelta >= 0 ? 'text-[var(--accent)]' : 'text-red-400'
                        }`}
                      >
                        {g.eloDelta >= 0 ? `+${g.eloDelta}` : g.eloDelta} Elo
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span>{new Date(g.date).toLocaleDateString('fr-FR')}</span>
                    <span>·</span>
                    <span>{g.playerColor === 'w' ? 'Blancs' : 'Noirs'}</span>
                    <span>·</span>
                    <span className="font-mono-num">{g.timeControlLabel}</span>
                    <span>·</span>
                    <span className="font-mono-num">{g.moves.length} demi-coups</span>
                    {playerAcc !== null && (
                      <>
                        <span>·</span>
                        <span className="font-mono-num font-semibold text-[var(--accent)]">
                          Précision {playerAcc}%
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenReview(g)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-fast"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Analyser
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGame(g.id)}
                    className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-red-500/40 hover:text-red-400 transition-fast"
                    aria-label="Supprimer cette partie"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PGN Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Importer un PGN ou une position FEN
              </h2>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Collez un PGN complet ou une chaîne FEN valide pour lancer l’analyse Stockfish hors-ligne.
            </p>
            <textarea
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              rows={7}
              placeholder={'1. e4 e5 2. Nf3 Nc6 3. Bb5 a6...\nou un FEN : r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'}
              className="mt-3 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 font-mono-num text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
            {importError && <p className="mt-2 text-xs text-red-400">{importError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="min-h-[42px] rounded-xl px-4 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleImport}
                className="min-h-[42px] rounded-xl px-5 text-xs font-bold"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
              >
                Importer & Analyser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
