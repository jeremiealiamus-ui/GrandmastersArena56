# Grandmaster Arena — Package Graphique « Argile Mat & Céramique » (v1)

Ce package décline la direction artistique **Argile Mat & Céramique 3D Douce** (Planche 2) sur l'ensemble de **Grandmaster Arena** en mode sombre (`#262421` / `#302E2B` / `#81B64C`).

Il est calibré **100 % sur ton code existant** :
- Les **18 bots** exacts de `src/data/bots.ts` (`bot-01-leo` à `bot-18-kronos`)
- L'**Ordinateur / Moteur neutre** (`isNeutralComputer`)
- Le **Coach de référence** en **3 expressions dynamiques** (`neutral`, `happy`, `alert`)
- L'**Avatar joueur par défaut**
- Les **8 divisions** exactes de `src/utils/elo.ts` (`Novice` → `Maître`)
- Les **6 icônes gamification** (`crown-1`, `crown-2`, `crown-3`, `streak-flame`, `puzzle-bolt`, `trophy`)

---

## Contenu du dossier

- `PROMPT_INTEGRATION_AI_STUDIO.md` → Prompt prêt à coller dans Google AI Studio pour tout brancher proprement.
- `src/data/graphicPack.ts` → Manifeste complet (mapping IDs, palettes d'anneaux, chemins individuels + coordonnées des planches).
- `src/components/AvatarPortrait.tsx` → Composant React universel (Coach 3 humeurs, Bots, Ordinateur, Joueur) avec double fallback automatique.
- `src/components/DivisionMedallion.tsx` → Composant React pour les 8 médaillons de divisions + 6 icônes gamification.
- `src/styles/ceramic-polish.css` → Finitions UI tactiles (boutons 3D biseautés, halo d'échec, micro-secousse erreur, anneaux de statut).
- `scripts/slice_assets.py` → Script Python optionnel pour découper automatiquement les planches en 35 fichiers `.webp` individuels (~12 Ko/image).
- `public/assets/sheets/PLACE_THE_9_IMAGES_HERE.txt` → Liste exacte des 9 images à enregistrer depuis la conversation.

---

## Installation en 2 minutes dans Google AI Studio

### Méthode A — Express (Zéro terminal, 100 % dans AI Studio)
1. Enregistre les **9 images** générées dans la conversation en les renommant exactement ainsi :
   - `coach-neutral.png` (Coach posture calme & cavalier en bois)
   - `coach-happy.png` (Coach sourire approbateur, fond menthe-crème)
   - `coach-alert.png` (Coach geste analytique main au menton, fond sable)
   - `engine-stockfish.png` (Cavalier d'obsidienne & laiton sur fond ardoise)
   - `bots-neophyte.png` (Planche 2x2 : Léo, Chloé, Lucas, Claire)
   - `bots-amateur.png` (Planche 3x2 : Sam, Enzo, Inès, Maya, Noah)
   - `bots-club.png` (Planche 2x2 : Karim, Amir, Sophie, Hugo)
   - `bots-master.png` (Planche 3x2 : Nadia, Thomas, Elena, Viktor, Kronos GM, Joueur)
   - `ui-medals.png` (Planche 2 lignes : 8 divisions + 3 couronnes + flamme + éclair + trophée)
2. Dépose ces 9 fichiers dans `public/assets/sheets/` de ton projet.
3. Ajoute les fichiers `src/` de ce ZIP dans ton projet (`src/data/graphicPack.ts`, `src/components/AvatarPortrait.tsx`, `src/components/DivisionMedallion.tsx`, `src/styles/ceramic-polish.css`).
4. Colle le contenu de `PROMPT_INTEGRATION_AI_STUDIO.md` dans le chat Google AI Studio.

> Les composants `AvatarPortrait` et `DivisionMedallion` recadrent automatiquement chaque portrait et médaillon depuis les planches sans aucun bord noir, tout en basculant automatiquement sur des fichiers `.webp` individuels si tu exécutes plus tard le script de la Méthode B.

### Méthode B — Optimisée Production (35 fichiers `.webp` légers découpés)
Si tu travailles en local ou via ton dépôt GitHub :
```bash
pip install pillow numpy
python scripts/slice_assets.py
```
Le script lit automatiquement les 9 images dans `public/assets/sheets/`, supprime les marges/filigranes éventuels et génère les 35 fichiers optimisés (`256x256` WebP) dans `public/assets/avatars/` et `public/assets/ui/`.
