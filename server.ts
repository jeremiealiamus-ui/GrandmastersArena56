import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function safeParseJson<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const SQUARE_RE = /^[a-h][1-8]$/;

function sanitizeCoachArrows(
  raw: unknown
): Array<{from: string; to: string; kind: 'opportunity' | 'theory' | 'risk'}> {
  if (!Array.isArray(raw)) return [];
  const validKinds = new Set(['opportunity', 'theory', 'risk']);
  const out: Array<{from: string; to: string; kind: 'opportunity' | 'theory' | 'risk'}> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const from = typeof rec.from === 'string' ? rec.from.trim().toLowerCase() : '';
    const to = typeof rec.to === 'string' ? rec.to.trim().toLowerCase() : '';
    const kind =
      typeof rec.kind === 'string' && validKinds.has(rec.kind)
        ? (rec.kind as 'opportunity' | 'theory' | 'risk')
        : 'opportunity';
    if (SQUARE_RE.test(from) && SQUARE_RE.test(to) && from !== to) {
      out.push({from, to, kind});
      if (out.length >= 3) break;
    }
  }
  return out;
}

function buildCertifiedCoachSystemPrompt(playerElo?: number): string {
  const elo = typeof playerElo === 'number' && Number.isFinite(playerElo) ? Math.round(playerElo) : 800;
  const levelGuide =
    elo < 700
      ? `Niveau élève (${elo} Elo — Néophyte/Débutant) : utilise un langage très accessible, concret et encourageant. Concentre-toi sur les pièces sans défense, la sécurité du roi, le contrôle du centre et les menaces directes en 1 coup.`
      : elo < 1250
        ? `Niveau élève (${elo} Elo — Amateur/Intermédiaire) : explique clairement les thèmes tactiques simples (fourchette, clouage, découverte), le développement rapide et les erreurs de structure.`
        : elo < 1750
          ? `Niveau élève (${elo} Elo — Joueur de Club) : aborde les plans stratégiques, les cases faibles, l'activité des pièces, les ruptures de pions et le calcul concret sur 2-3 coups.`
          : `Niveau élève (${elo} Elo — Avancé/Maître) : emploie un vocabulaire technique précis (prophylaxie, déséquilibres dynamiques, initiative, technique de finale) sans bavardage inutile.`;

  return [
    `Tu es un Entraîneur d'Échecs certifié FIDE francophone, rigoureux, bienveillant et pédagogique.`,
    levelGuide,
    `RÈGLES ANTI-HALLUCINATION STRICTES :`,
    `1. Appuie-toi EXCLUSIVEMENT sur la vérité tactique fournie par Stockfish (évaluation centipions/mat, meilleur coup, variante principale PV et FEN).`,
    `2. N'invente JAMAIS un coup illégal et ne contredis JAMAIS l'évaluation Stockfish fournie.`,
    `3. Explique toujours le POURQUOI concret (sécurité du roi, pièce non défendue, case clé, menace tactique) plutôt que des généralités vagues.`,
    `4. Réponds exclusivement en JSON valide en français conforme au schéma demandé.`,
  ].join('\n');
}

async function createServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY)});
  });

  // 1. Reactive live coach & opening/defense move advisor
  app.post('/api/coach/move', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Clé Gemini non configurée côté serveur. Bascule sur le coach local hors-ligne.',
      });
    }

    const {
      fen,
      playerColor,
      playerElo,
      lastMoveSan,
      bestMoveSan,
      threatMoveSan,
      evalCp,
      repertoireName,
      repertoirePrinciples,
      moveHistory,
      classification,
    } = req.body ?? {};

    if (!fen || typeof fen !== 'string') {
      return res.status(400).json({error: 'Paramètre FEN requis.'});
    }

    try {
      const prompt = [
        `Position FEN actuelle : ${fen}`,
        `Couleur de l'élève : ${playerColor === 'b' ? 'Noirs' : 'Blancs'}`,
        lastMoveSan
          ? `Dernier coup joué : ${lastMoveSan} (qualité Stockfish : ${classification || 'inconnu'})`
          : 'Début de partie.',
        bestMoveSan ? `Meilleur coup / opportunité Stockfish : ${bestMoveSan}` : '',
        threatMoveSan ? `Menace / risque principal détecté : ${threatMoveSan}` : '',
        typeof evalCp === 'number' ? `Évaluation Stockfish (point de vue Blancs, en centipions) : ${evalCp}` : '',
        repertoireName ? `Ouverture / Défense travaillée : ${repertoireName}` : '',
        Array.isArray(repertoirePrinciples) && repertoirePrinciples.length > 0
          ? `Bonnes pratiques théoriques ciblées : ${repertoirePrinciples.join(' ; ')}`
          : '',
        Array.isArray(moveHistory) && moveHistory.length > 0
          ? `Derniers coups : ${moveHistory.slice(-12).join(' ')}`
          : '',
        `Fournis :`,
        `1) headline : titre court (max 7 mots),`,
        `2) explanation : explication pédagogique claire de la position et du coup (2-3 phrases max),`,
        `3) principle : la bonne manière théorique / principe stratégique à retenir (1 phrase),`,
        `4) opportunityNote : l'opportunité clé à saisir (1 phrase),`,
        `5) riskNote : le risque ou la menace adverse à surveiller (1 phrase).`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: buildCertifiedCoachSystemPrompt(playerElo),
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: {type: 'string'},
              explanation: {type: 'string'},
              principle: {type: 'string'},
              opportunityNote: {type: 'string'},
              riskNote: {type: 'string'},
            },
            required: ['headline', 'explanation', 'principle', 'opportunityNote', 'riskNote'],
          },
        },
      });

      const parsed = safeParseJson<{
        headline: string;
        explanation: string;
        principle: string;
        opportunityNote: string;
        riskNote: string;
      }>(interaction.output_text);

      if (!parsed) {
        return res.status(502).json({error: 'Réponse JSON incomplète du coach IA.'});
      }

      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue Gemini';
      return res.status(502).json({error: message});
    }
  });

  // 2. Post-game move-by-move Expert Coach commentary (Lot 2: structured JSON + validated arrows)
  app.post('/api/coach/review-move', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Clé Gemini non configurée côté serveur. Bascule sur le commentaire local.',
      });
    }

    const {
      ply,
      san,
      side,
      playerElo,
      phase,
      fenBefore,
      fenAfter,
      evalBefore,
      evalAfter,
      mateBefore,
      mateAfter,
      cpLoss,
      classification,
      bestMoveSan,
      pvSan,
      threatMoveSan,
      recentMoves,
    } = req.body ?? {};

    if (!san || !fenAfter) {
      return res.status(400).json({error: 'Données du coup requises.'});
    }

    try {
      const evalSummary =
        typeof mateAfter === 'number'
          ? `Mat forcé en ${Math.abs(mateAfter)} (${mateAfter > 0 ? 'Blancs' : 'Noirs'})`
          : `${evalBefore} cp -> ${evalAfter} cp (perte ${cpLoss} cp)`;

      const prompt = [
        `Analyse pédagogique du demi-coup #${ply} (${phase || 'milieu de jeu'}) :`,
        `Coup joué par les ${side === 'b' ? 'Noirs' : 'Blancs'} : ${san}`,
        `Classification Stockfish : ${classification} | Évaluation : ${evalSummary}`,
        typeof mateBefore === 'number' ? `Mat avant le coup : ${mateBefore}` : '',
        bestMoveSan ? `Meilleur coup Stockfish : ${bestMoveSan}` : '',
        Array.isArray(pvSan) && pvSan.length > 0 ? `Variante principale Stockfish (PV) : ${pvSan.join(' ')}` : '',
        threatMoveSan ? `Menace adverse / riposte principale : ${threatMoveSan}` : '',
        fenBefore ? `FEN avant : ${fenBefore}` : '',
        `FEN après : ${fenAfter}`,
        Array.isArray(recentMoves) && recentMoves.length > 0
          ? `Derniers coups : ${recentMoves.join(' ')}`
          : '',
        `Produis un retour structuré d'entraîneur certifié :`,
        `- headline : titre court et percutant (max 7 mots)`,
        `- explanation : pourquoi ce coup est bon, imprécis ou fautif (2-3 phrases claires adaptées à l'Elo)`,
        `- concept : concept échiquéen principal (ex: "Sécurité du roi", "Pièce sans défense", "Contrôle du centre", "Fourchette tactique", "Activité de la tour")`,
        `- hint : indice pédagogique court pour retrouver la bonne idée sans tout dévoiler`,
        `- whyBetter : explication concrète de la suite recommandée par Stockfish`,
        `- takeaway : règle d'or mémorisable en 1 phrase`,
        `- arrows : 0 à 2 flèches visuelles pertinentes ({ from, to, kind: "opportunity" | "risk" | "theory" }) utilisant uniquement des cases algébriques réelles (a1..h8) correspondant aux coups/menaces donnés.`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: buildCertifiedCoachSystemPrompt(playerElo),
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: {type: 'string'},
              explanation: {type: 'string'},
              concept: {type: 'string'},
              hint: {type: 'string'},
              whyBetter: {type: 'string'},
              takeaway: {type: 'string'},
              arrows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    from: {type: 'string'},
                    to: {type: 'string'},
                    kind: {type: 'string'},
                  },
                  required: ['from', 'to', 'kind'],
                },
              },
            },
            required: ['headline', 'explanation', 'concept', 'hint', 'whyBetter', 'takeaway', 'arrows'],
          },
        },
      });

      const parsed = safeParseJson<{
        headline: string;
        explanation: string;
        concept: string;
        hint: string;
        whyBetter: string;
        takeaway: string;
        arrows?: unknown;
      }>(interaction.output_text);

      if (!parsed) {
        return res.status(502).json({error: 'Réponse JSON invalide pour le commentaire du coup.'});
      }

      const arrows = sanitizeCoachArrows(parsed.arrows);
      return res.json({
        title: parsed.headline,
        comment: parsed.explanation,
        headline: parsed.headline,
        explanation: parsed.explanation,
        concept: parsed.concept,
        hint: parsed.hint,
        whyBetter: parsed.whyBetter,
        takeaway: parsed.takeaway,
        arrows,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur Gemini';
      return res.status(502).json({error: message});
    }
  });

  // 3. Interactive Contextual Coach Q&A Chat (Lot 2 + Lot 3 Critical Moment Hints)
  app.post('/api/coach/ask', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Clé Gemini non configurée côté serveur. Mode hors-ligne actif.',
      });
    }

    const {
      question,
      fen,
      fenBefore,
      moveSan,
      bestMoveSan,
      pvSan,
      evalCp,
      mateAfter,
      classification,
      playerColor,
      playerElo,
      moveHistory,
      chatHistory,
      hintOnly,
    } = req.body ?? {};

    if (!question || typeof question !== 'string' || !fen || typeof fen !== 'string') {
      return res.status(400).json({error: 'Question et position FEN requises.'});
    }

    try {
      const safeHistory = Array.isArray(chatHistory)
        ? chatHistory
            .slice(-6)
            .map((m: {role?: string; text?: string}) => `${m.role === 'user' ? 'Élève' : 'Coach'}: ${m.text || ''}`)
            .join('\n')
        : '';

      const prompt = [
        `CONTEXTE DE LA POSITION :`,
        `FEN actuelle : ${fen}`,
        fenBefore ? `FEN avant le coup : ${fenBefore}` : '',
        `Camp de l'élève : ${playerColor === 'b' ? 'Noirs' : 'Blancs'}`,
        moveSan ? `Coup examiné : ${moveSan} (${classification || 'analysé'})` : '',
        bestMoveSan ? `Meilleur coup Stockfish : ${bestMoveSan}` : '',
        Array.isArray(pvSan) && pvSan.length > 0 ? `Variante principale Stockfish : ${pvSan.join(' ')}` : '',
        typeof mateAfter === 'number'
          ? `Évaluation Stockfish : Mat en ${Math.abs(mateAfter)} (${mateAfter > 0 ? 'Blancs' : 'Noirs'})`
          : typeof evalCp === 'number'
            ? `Évaluation Stockfish (Blancs, cp) : ${evalCp}`
            : '',
        Array.isArray(moveHistory) && moveHistory.length > 0
          ? `Coups récents : ${moveHistory.slice(-14).join(' ')}`
          : '',
        safeHistory ? `Échange précédent :\n${safeHistory}` : '',
        hintOnly
          ? `MODE INDICE STRICT : Donne un indice pédagogique guidant l'élève vers l'idée tactique ou stratégique SANS nommer directement la case d'arrivée ni le coup exact (${bestMoveSan || ''}).`
          : '',
        `QUESTION DE L'ÉLÈVE : "${question.trim().slice(0, 500)}"`,
        `Réponds de façon concise (2 à 4 phrases max), pédagogique et ancrée dans les données Stockfish ci-dessus.`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: buildCertifiedCoachSystemPrompt(playerElo),
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: {type: 'string'},
              concept: {type: 'string'},
              suggestedLine: {type: 'string'},
              arrows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    from: {type: 'string'},
                    to: {type: 'string'},
                    kind: {type: 'string'},
                  },
                  required: ['from', 'to', 'kind'],
                },
              },
            },
            required: ['answer', 'concept', 'suggestedLine', 'arrows'],
          },
        },
      });

      const parsed = safeParseJson<{
        answer: string;
        concept: string;
        suggestedLine: string;
        arrows?: unknown;
      }>(interaction.output_text);

      if (!parsed) {
        return res.status(502).json({error: 'Réponse JSON invalide du Coach IA.'});
      }

      return res.json({
        answer: parsed.answer,
        concept: parsed.concept,
        suggestedLine: hintOnly ? '' : parsed.suggestedLine,
        arrows: hintOnly ? [] : sanitizeCoachArrows(parsed.arrows),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur Gemini';
      return res.status(502).json({error: message});
    }
  });

  // 4. Post-game holistic summary linked to player's local progression profile (Lot 2 + Lot 3)
  app.post('/api/coach/summary', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Clé Gemini non configurée côté serveur. Bilan local affiché.',
      });
    }

    const {
      pgn,
      playerColor,
      playerElo,
      result,
      opponentName,
      whiteAccuracy,
      blackAccuracy,
      keyMoments,
      counts,
      phaseStats,
      recurringWeaknesses,
    } = req.body ?? {};

    if (!pgn) {
      return res.status(400).json({error: 'PGN requis pour la synthèse.'});
    }

    try {
      const prompt = [
        `Produis le bilan post-partie complet pour ton élève.`,
        `Couleur du joueur : ${playerColor === 'b' ? 'Noirs' : 'Blancs'} contre ${opponentName || 'Adversaire'}`,
        `Résultat : ${result}`,
        `Précision Stockfish : Blancs ${whiteAccuracy}% · Noirs ${blackAccuracy}%`,
        `Statistiques des coups du joueur : ${JSON.stringify(counts || {})}`,
        `Moments clés détectés par Stockfish : ${JSON.stringify(keyMoments || [])}`,
        phaseStats
          ? `Précision historique de l'élève par phase (Ouverture / Milieu / Finale) : ${JSON.stringify(phaseStats)}`
          : '',
        Array.isArray(recurringWeaknesses) && recurringWeaknesses.length > 0
          ? `Faiblesses récurrentes observées sur ses parties précédentes : ${recurringWeaknesses.join(' ; ')}`
          : '',
        `PGN de la partie : ${pgn}`,
        `Donne : un titre de bilan, un résumé global (3 phrases reliant cette partie à ses habitudes si pertinent), 3 points forts précis, 3 axes d'amélioration concrets avec les vrais numéros de coups du PGN, et 2 recommandations d'entraînement ciblées.`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: buildCertifiedCoachSystemPrompt(playerElo),
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: {type: 'string'},
              overview: {type: 'string'},
              strengths: {type: 'array', items: {type: 'string'}},
              improvements: {type: 'array', items: {type: 'string'}},
              trainingPlan: {type: 'array', items: {type: 'string'}},
            },
            required: ['headline', 'overview', 'strengths', 'improvements', 'trainingPlan'],
          },
        },
      });

      const parsed = safeParseJson<{
        headline: string;
        overview: string;
        strengths: string[];
        improvements: string[];
        trainingPlan: string[];
      }>(interaction.output_text);

      if (!parsed) {
        return res.status(502).json({error: 'Réponse JSON invalide pour la synthèse.'});
      }

      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur Gemini';
      return res.status(502).json({error: message});
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : {server: httpServer},
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (req, res, next) => {
        try {
          const result = await vite.transformRequest(req.originalUrl);
          if (result?.code) {
            const safeCode = result.code.replace(
              /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
              'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });'
            );
            res.setHeader('Content-Type', 'application/javascript');
            res.send(safeCode);
            return;
          }
        } catch {
          // Fall back to standard Vite middleware
        }
        next();
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Grandmaster Arena server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
