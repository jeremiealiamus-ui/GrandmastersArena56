# Prompt d'intégration à coller dans Google AI Studio

Copie-colle tout le bloc ci-dessous dans Google AI Studio **après** avoir ajouté les fichiers de ce package (`src/data/graphicPack.ts`, `src/components/AvatarPortrait.tsx`, `src/components/DivisionMedallion.tsx`, `src/styles/ceramic-polish.css`) et déposé les 9 images dans `public/assets/sheets/`.

```text
OBJECTIF : Intégrer le package graphique "Argile Mat & Céramique" (déjà ajouté dans src/data/graphicPack.ts, src/components/AvatarPortrait.tsx, src/components/DivisionMedallion.tsx et src/styles/ceramic-polish.css) sur l'ensemble des écrans de l'application, en mode sombre.

RÈGLES DE PROTECTION STRICTES (NE PAS MODIFIER) :
- NE TOUCHE À AUCUN fichier dans : src/engine/, src/services/, src/utils/elo.ts, src/utils/progression.ts, src/data/bots.ts, public/data/, server.ts.
- CONVERVE 100 % du thème sombre actuel (#262421 / #302E2B / #81B64C) et de l'ergonomie mobile verrouillée sans scroll (h-[100dvh]) sur les écrans d'échiquier.
- Ne supprime aucune fonctionnalité existante.

ÉTAPES D'INTÉGRATION :

1. STYLES & FINITIONS (src/index.css) :
   - Importe `./styles/ceramic-polish.css` dans `src/index.css`.
   - Applique la classe `.btn-cta-3d` (biseau 3D vert tournoi façon app premium) sur les CTA primaires : gros bouton "Jouer" dans HubView et BotSelectorView, "Pratiquer" dans RepertoireView, et "Bilan de partie" dans la modale de fin de partie.

2. REMPLACEMENT DES AVATARS PAR <AvatarPortrait /> PARTOUT :
   - CoachBubbleTop.tsx (ou bandeau Coach dans RepertoireView, GameArena, PostGameReview, CriticalMomentsView, PuzzlesView) :
     * Remplace l'icône générique de chapeau/diplôme par `<AvatarPortrait id="coach" mood={coachMood} size="md" />`.
     * Pilote `coachMood` dynamiquement :
       - "happy" : coup brillant/super/meilleur, étape de cours réussie ou puzzle résolu.
       - "alert" : erreur, gaffe, occasion manquée, menace critique ou mauvais coup en cours/puzzle.
       - "neutral" : explication théorique ou état par défaut.
   - BotSelectorView.tsx :
     * Remplace les pastilles monogrammes/icônes par `<AvatarPortrait id={bot.id} tier={bot.tier} size="md" />` pour chaque bot, et `<AvatarPortrait id="engine-stockfish" size="md" />` pour l'Ordinateur neutre.
     * Ajoute l'icône `<GamificationIcon name={crownsCount === 3 ? 'crown-3' : crownsCount === 2 ? 'crown-2' : 'crown-1'} />` à côté des bots vaincus.
   - GameArena.tsx :
     * Barre adversaire : `<AvatarPortrait id={bot.config.isNeutralComputer ? 'engine-stockfish' : bot.id} tier={bot.tier} size="sm" status={isBotTurn ? 'turn' : 'none'} />`.
     * Barre joueur : `<AvatarPortrait id="player-default" size="sm" status={isPlayerTurn ? 'turn' : 'none'} />`.
     * Modale de fin de partie "Face-à-Face" : affiche les deux `<AvatarPortrait size="lg" />` côte à côte (avec `status="winner"` qui ajoute un anneau or mat autour du gagnant), le score (1-0, ½-½, 0-1), la variation Elo, et les couronnes ou le `<GamificationIcon name="trophy" />` en cas de victoire. Garde la croix Fermer isolée en haut à droite.
   - HubView.tsx :
     * En-tête joueur : `<AvatarPortrait id="player-default" size="md" />` + `<DivisionMedallion divisionName={division.name} size="sm" />` à côté du nom de division.
     * Tuiles KPI du tableau de bord : associe `<GamificationIcon name="streak-flame" />` à la série (streak), `<GamificationIcon name="puzzle-bolt" />` aux Puzzles, `<GamificationIcon name="trophy" />` / `<GamificationIcon name="crown-3" />` aux Bots vaincus, et `<AvatarPortrait id={nextBotTarget.id} tier={nextBotTarget.tier} size="sm" />` sur la carte prochain défi.
   - ArchivesView.tsx, PostGameReview.tsx & ProfileSettingsView.tsx :
     * Affiche `<AvatarPortrait />` pour les adversaires dans l'historique et `<DivisionMedallion divisionName={division.name} size="lg" />` dans la carte de profil.

3. MICRO-FEEDBACKS SUR L'ÉCHIQUIER (ChessBoard2D.tsx) :
   - Ajoute la classe `.king-check-halo` sur la case du Roi lorsqu'il est en échec.
   - Ajoute la classe `.piece-lifted` sur la pièce sélectionnée / glissée.
   - Ajoute la classe `.board-shake-error` (180ms) sur le plateau lorsqu'un mauvais coup est joué en mode Cours (RepertoireView) ou Puzzles (PuzzlesView).
   - Assure une fine bordure contrastée (2px solid #262421 ou blanc selon luminosité) autour des pastilles de coups (moveBadges.ts) pour une lecture nette sur toutes les cases.
```
