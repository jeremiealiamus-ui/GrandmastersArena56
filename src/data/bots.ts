import type {BotEngineConfig, BotProfile, BotTier} from '../types/chess';

export const BOTS: BotProfile[] = [
  // ── NÉOPHYTE (250 – 550 Elo, paliers de 100) ─────────────────────────────
  {
    id: 'bot-01-leo',
    rank: 1,
    tier: 'Néophyte',
    name: 'Léo',
    title: 'Tout Premier Pas',
    elo: 250,
    style: 'Spontané',
    tagline: 'Découvre le déplacement des pièces et laisse souvent des prises gratuites.',
    description:
      'Idéal pour vos toutes premières parties : pousse volontiers les pions de bord et oublie fréquemment de défendre ses pièces.',
    errorProfile: 'Cécité sur prises en 1 coup · pièces laissées sans défense',
    accentColor: '#9CA3AF',
    monogram: 'LE',
    favoriteOpenings: ['Coups libres'],
    config: {
      depth: 1,
      stockfishDepth: 5,
      multiPv: 8,
      randomnessCp: 460,
      blunderRate: 0.44,
      hangPieceProb: 0.42,
      tunnelVisionProb: 0.55,
      greedyCaptureBias: 0.15,
      earlyQueenBias: 0.1,
      kingSafetyNeglect: 0.65,
      endgameImprecision: 280,
      aggression: 0.75,
      positional: 0.35,
      endgameFocus: 0.4,
      mobilityWeight: 0.35,
    },
    quotes: {
      start: 'Salut ! Je viens tout juste d’apprendre les règles, bonne partie !',
      capture: 'Oh super, j’ai réussi à prendre une pièce !',
      check: 'Échec ! Je crois que ton roi doit bouger.',
      win: 'Incroyable, j’ai gagné ! On remet ça ?',
      loss: 'Bien joué ! Tu as tout de suite vu mes pièces sans défense.',
    },
  },
  {
    id: 'bot-02-chloe',
    rank: 2,
    tier: 'Néophyte',
    name: 'Chloé',
    title: 'Vision Tunnel',
    elo: 350,
    style: 'Impulsive',
    tagline: 'Voit les captures directes mais oublie souvent la riposte adverse.',
    description:
      'Capture ce qui est gratuit devant elle, mais se focalise sur une seule idée et oublie si sa propre case est contrôlée.',
    errorProfile: 'Vision tunnel · néglige les menaces adverses immédiates',
    accentColor: '#A78BFA',
    monogram: 'CH',
    favoriteOpenings: ['Début du Pion Roi'],
    config: {
      depth: 1,
      stockfishDepth: 5,
      multiPv: 7,
      randomnessCp: 370,
      blunderRate: 0.35,
      hangPieceProb: 0.31,
      tunnelVisionProb: 0.46,
      greedyCaptureBias: 0.35,
      earlyQueenBias: 0.18,
      kingSafetyNeglect: 0.5,
      endgameImprecision: 230,
      aggression: 0.9,
      positional: 0.45,
      endgameFocus: 0.45,
      mobilityWeight: 0.45,
    },
    quotes: {
      start: 'J’ai un plan en tête, voyons s’il fonctionne !',
      capture: 'Celle-là était à portée, je la prends.',
      check: 'Échec ! Attention à ton roi.',
      win: 'Mon plan est passé jusqu’au bout !',
      loss: 'Oups, j’étais tellement concentrée sur mon attaque que j’ai oublié ta riposte.',
    },
  },
  {
    id: 'bot-03-lucas',
    rank: 3,
    tier: 'Néophyte',
    name: 'Lucas',
    title: 'Débutant Hésitant',
    elo: 450,
    style: 'Passif',
    tagline: 'Sort quelques pièces mineures mais recule trop vite et rate les mats simples.',
    description:
      'Commence à respecter le centre, mais joue des coups passifs en défense et manque souvent les mats du couloir.',
    errorProfile: 'Coups passifs · échanges gratuits · mats simples manqués',
    accentColor: '#94A3B8',
    monogram: 'LU',
    favoriteOpenings: ['Début ouvert simple', 'Quatre Cavaliers'],
    config: {
      depth: 1,
      stockfishDepth: 6,
      multiPv: 6,
      randomnessCp: 295,
      blunderRate: 0.27,
      hangPieceProb: 0.22,
      tunnelVisionProb: 0.34,
      greedyCaptureBias: 0.2,
      earlyQueenBias: 0.08,
      kingSafetyNeglect: 0.35,
      endgameImprecision: 190,
      aggression: 0.65,
      positional: 0.65,
      endgameFocus: 0.55,
      mobilityWeight: 0.55,
    },
    quotes: {
      start: 'Je vais essayer de sortir mes Cavaliers et mes Fous proprement.',
      capture: 'Échange accepté.',
      check: 'Petit échec pour respirer.',
      win: 'J’ai tenu bon jusqu’au bout !',
      loss: 'Bien joué, j’ai trop reculé et tu as pris tout l’espace.',
    },
  },
  {
    id: 'bot-04-claire',
    rank: 4,
    tier: 'Néophyte',
    name: 'Claire',
    title: 'Apprentie Prudente',
    elo: 550,
    style: 'Défensive',
    tagline: 'Protège ses pièces au premier degré mais cède aux fourchettes et clouages.',
    description:
      'Laisse rarement une pièce en prise directe, mais se fait piéger par les attaques doubles de Cavalier et les clouages.',
    errorProfile: 'Cède aux fourchettes de Cavalier et aux clouages simples',
    accentColor: '#60A5FA',
    monogram: 'CL',
    favoriteOpenings: ['Partie Italienne simple', 'Défense Philidor'],
    config: {
      depth: 1,
      stockfishDepth: 6,
      multiPv: 6,
      randomnessCp: 235,
      blunderRate: 0.21,
      hangPieceProb: 0.15,
      tunnelVisionProb: 0.26,
      greedyCaptureBias: 0.18,
      earlyQueenBias: 0.05,
      kingSafetyNeglect: 0.2,
      endgameImprecision: 160,
      aggression: 0.72,
      positional: 0.85,
      endgameFocus: 0.7,
      mobilityWeight: 0.65,
    },
    quotes: {
      start: 'Je vais prendre mon temps et garder mes pièces bien protégées.',
      capture: 'Cette pièce n’était plus défendue.',
      check: 'Attention à ton roi !',
      win: 'La prudence finit toujours par payer.',
      loss: 'Ta fourchette m’a prise complètement par surprise, bravo !',
    },
  },

  // ── AMATEUR (650 – 1050 Elo, paliers de 100) ─────────────────────────────
  {
    id: 'bot-05-sam',
    rank: 5,
    tier: 'Amateur',
    name: 'Sam',
    title: 'Attaquant Impulsif',
    elo: 650,
    style: 'Fonçeur',
    tagline: 'Pousse les pions devant son propre roque et attaque avec une seule pièce.',
    description:
      'Aime foncer sur l’aile roi dès l’ouverture, affaiblissant sa propre couverture de pions et ouvrant des contre-attaques.',
    errorProfile: 'Roque affaibli · attaques isolées prématurées',
    accentColor: '#FB923C',
    monogram: 'SA',
    favoriteOpenings: ['Attaque aile roi', 'Début du Fou'],
    config: {
      depth: 2,
      stockfishDepth: 6,
      multiPv: 6,
      randomnessCp: 195,
      blunderRate: 0.17,
      hangPieceProb: 0.11,
      tunnelVisionProb: 0.22,
      greedyCaptureBias: 0.3,
      earlyQueenBias: 0.22,
      kingSafetyNeglect: 0.55,
      endgameImprecision: 145,
      aggression: 1.35,
      positional: 0.6,
      endgameFocus: 0.6,
      mobilityWeight: 0.85,
    },
    quotes: {
      start: 'Pas le temps de défendre, j’avance mes pions vers ton roi !',
      capture: 'Et un défenseur de moins !',
      check: 'En avant toute, échec !',
      win: 'L’attaque à outrance a payé !',
      loss: 'J’ai trop ouvert mon propre roque, tu m’as puni direct.',
    },
  },
  {
    id: 'bot-06-enzo',
    rank: 6,
    tier: 'Amateur',
    name: 'Enzo',
    title: 'Chasseur de Pions',
    elo: 750,
    style: 'Matérialiste',
    tagline: 'Saute sur chaque pion gratuit, quitte à prendre du retard de développement.',
    description:
      'Impossible pour lui de résister à un pion empoisonné : accumule du matériel mais laisse son roi au centre trop longtemps.',
    errorProfile: 'Captures gourmandes · retard de développement',
    accentColor: '#F59E0B',
    monogram: 'EN',
    favoriteOpenings: ['Défense Scandinave', 'Acceptation de gambits'],
    config: {
      depth: 2,
      stockfishDepth: 7,
      multiPv: 5,
      randomnessCp: 165,
      blunderRate: 0.14,
      hangPieceProb: 0.08,
      tunnelVisionProb: 0.18,
      greedyCaptureBias: 0.72,
      earlyQueenBias: 0.18,
      kingSafetyNeglect: 0.35,
      endgameImprecision: 125,
      aggression: 1.1,
      positional: 0.65,
      endgameFocus: 0.75,
      mobilityWeight: 0.75,
    },
    quotes: {
      start: 'Un pion est un pion ! Je prends tout ce qui traîne.',
      capture: 'Hop, un point de matériel en plus dans ma poche.',
      check: 'Pression directe sur le roi !',
      win: 'Mon avantage matériel a fait la différence.',
      loss: 'J’ai été trop gourmand, mes pièces dormaient encore sur la première rangée.',
    },
  },
  {
    id: 'bot-07-ines',
    rank: 7,
    tier: 'Amateur',
    name: 'Inès',
    title: 'Raids de Dame',
    elo: 850,
    style: 'Piégeuse',
    tagline: 'Sort sa Dame très tôt pour viser f7/f2 et piéger les joueurs pressés.',
    description:
      'Redoutable si vous paniquez face à sa Dame active dès le 2e coup ; punissable en développant calmement vos pièces mineures.',
    errorProfile: 'Sorties précoces de Dame (style Nelson) · surexposition de la Dame',
    accentColor: '#EC4899',
    monogram: 'IN',
    favoriteOpenings: ['Attaque Wayward Queen', 'Coup du Berger', 'Scandinave'],
    config: {
      depth: 2,
      stockfishDepth: 7,
      multiPv: 5,
      randomnessCp: 140,
      blunderRate: 0.11,
      hangPieceProb: 0.06,
      tunnelVisionProb: 0.15,
      greedyCaptureBias: 0.38,
      earlyQueenBias: 0.85,
      kingSafetyNeglect: 0.32,
      endgameImprecision: 110,
      aggression: 1.4,
      positional: 0.75,
      endgameFocus: 0.72,
      mobilityWeight: 1.0,
    },
    quotes: {
      start: 'Ma Dame adore entrer sur le terrain dès les tout premiers coups !',
      capture: 'Tu avais oublié la diagonale de ma Dame !',
      check: 'Échec de Dame ! Défends-toi bien.',
      win: 'Mon raid de Dame a semé la panique !',
      loss: 'Bien défendu ! Tu as chassé ma Dame tout en développant ton jeu.',
    },
  },
  {
    id: 'bot-08-maya',
    rank: 8,
    tier: 'Amateur',
    name: 'Maya',
    title: 'Amatrice de Gambits',
    elo: 950,
    style: 'Audacieuse',
    tagline: 'Sacrifie volontiers un pion pour ouvrir les colonnes, parfois trop vite.',
    description:
      'Joue des ouvertures tranchantes et cherche l’initiative permanente, mais rate encore quelques combinaisons à 2 coups.',
    errorProfile: 'Initiative parfois prématurée · imprécisions tactiques à 2 coups',
    accentColor: '#FB7185',
    monogram: 'MA',
    favoriteOpenings: ['Gambit du Roi', 'Gambit Écossais', 'Sicilienne'],
    config: {
      depth: 2,
      stockfishDepth: 7,
      multiPv: 5,
      randomnessCp: 115,
      blunderRate: 0.09,
      hangPieceProb: 0.045,
      tunnelVisionProb: 0.12,
      greedyCaptureBias: 0.22,
      earlyQueenBias: 0.15,
      kingSafetyNeglect: 0.28,
      endgameImprecision: 95,
      aggression: 1.45,
      positional: 0.85,
      endgameFocus: 0.75,
      mobilityWeight: 1.15,
    },
    quotes: {
      start: 'Prépare-toi, je ne joue jamais pour une partie tranquille !',
      capture: 'Les lignes s’ouvrent exactement comme je le voulais.',
      check: 'L’initiative commence maintenant.',
      win: 'L’activité des pièces vaut bien un pion !',
      loss: 'Tu as réfuté mon gambit avec sang-froid, respect.',
    },
  },
  {
    id: 'bot-09-noah',
    rank: 9,
    tier: 'Amateur',
    name: 'Noah',
    title: 'Joueur de Café',
    elo: 1050,
    style: 'Classique',
    tagline: 'Développe et roque proprement mais fragilise sa structure de pions.',
    description:
      'Respecte les grands principes d’ouverture, mais accepte des pions doublés ou isolés et hésite sur le plan de milieu de jeu.',
    errorProfile: 'Structure de pions négligée · échanges stratégiques imprécis',
    accentColor: '#34D399',
    monogram: 'NO',
    favoriteOpenings: ['Partie Italienne', 'Système de Londres', 'Défense Française'],
    config: {
      depth: 2,
      stockfishDepth: 8,
      multiPv: 5,
      randomnessCp: 92,
      blunderRate: 0.07,
      hangPieceProb: 0.03,
      tunnelVisionProb: 0.09,
      greedyCaptureBias: 0.18,
      earlyQueenBias: 0.06,
      kingSafetyNeglect: 0.12,
      endgameImprecision: 82,
      aggression: 1.0,
      positional: 0.95,
      endgameFocus: 0.85,
      mobilityWeight: 0.95,
    },
    quotes: {
      start: 'Centre, développement, roque : voyons qui sort le mieux de l’ouverture.',
      capture: 'Un échange qui clarifie la position.',
      check: 'Échec bien placé.',
      win: 'Une partie de café propre et efficace !',
      loss: 'Ma structure de pions s’est effondrée en milieu de jeu, bien vu.',
    },
  },

  // ── CLUB (1150 – 1550 Elo) ───────────────────────────────────────────────
  {
    id: 'bot-10-karim',
    rank: 10,
    tier: 'Club',
    name: 'Karim',
    title: 'Tacticien de Club',
    elo: 1150,
    style: 'Tactique',
    tagline: 'Repère fourchettes et clouages à 2 coups mais reste imprécis en finale.',
    description:
      'Solide adversaire de club qui punit les pièces non défendues, mais manque parfois un coup intermédiaire ou une technique de finale.',
    errorProfile: 'Coups intermédiaires oubliés · finales imprécises',
    accentColor: '#81B64C',
    monogram: 'KA',
    favoriteOpenings: ['Italienne', 'Caro-Kann', 'Sicilienne'],
    config: {
      depth: 2,
      stockfishDepth: 8,
      multiPv: 4,
      randomnessCp: 74,
      blunderRate: 0.055,
      hangPieceProb: 0.02,
      tunnelVisionProb: 0.06,
      greedyCaptureBias: 0.15,
      earlyQueenBias: 0.04,
      kingSafetyNeglect: 0.08,
      endgameImprecision: 78,
      aggression: 1.15,
      positional: 1.0,
      endgameFocus: 0.85,
      mobilityWeight: 1.05,
    },
    quotes: {
      start: 'Reste vigilant sur les cases faibles autour de ton roi.',
      capture: 'Tactique propre, gain net.',
      check: 'Échec intermédiaire !',
      win: 'Une petite combinaison bien placée suffit souvent.',
      loss: 'Belle précision, tu ne m’as laissé aucun motif tactique.',
    },
  },
  {
    id: 'bot-11-amir',
    rank: 11,
    tier: 'Club',
    name: 'Amir',
    title: 'Solide Classique',
    elo: 1250,
    style: 'Équilibré',
    tagline: 'Ouvertures propres et discipline tactique, cède sous pression positionnelle.',
    description:
      'Joue des schémas classiques sains et sanctionne les erreurs tactiques évidentes ; pour le battre, il faut créer un vrai plan.',
    errorProfile: 'Cède sur les plans positionnels longs et manœuvres subtiles',
    accentColor: '#2DD4BF',
    monogram: 'AM',
    favoriteOpenings: ['Ruy Lopez', 'Gambit Dame', 'Caro-Kann'],
    config: {
      depth: 2,
      stockfishDepth: 8,
      multiPv: 4,
      randomnessCp: 58,
      blunderRate: 0.04,
      hangPieceProb: 0.012,
      tunnelVisionProb: 0.04,
      greedyCaptureBias: 0.1,
      earlyQueenBias: 0.02,
      kingSafetyNeglect: 0.05,
      endgameImprecision: 62,
      aggression: 1.02,
      positional: 1.15,
      endgameFocus: 1.0,
      mobilityWeight: 1.0,
    },
    quotes: {
      start: 'J’aime les positions claires où chaque pièce a un rôle.',
      capture: 'Gain propre sans prendre de risque inutile.',
      check: 'Échec qui reprend le tempo.',
      win: 'La régularité l’a emporté aujourd’hui.',
      loss: 'Ton plan à long terme m’a complètement étouffé, bravo !',
    },
  },
  {
    id: 'bot-12-sophie',
    rank: 12,
    tier: 'Club',
    name: 'Sophie',
    title: 'Mur Positionnel',
    elo: 1400,
    style: 'Solide',
    tagline: 'Structure de pions impeccable, roque rapide et défense tenace.',
    description:
      'Développe harmonieusement ses pièces, verrouille ses faiblesses et attend patiemment la moindre surextension adverse.',
    errorProfile: 'Parfois trop prudente face aux percées dynamiques',
    accentColor: '#38BDF8',
    monogram: 'SO',
    favoriteOpenings: ['Système de Londres', 'Défense Française', 'Slave'],
    config: {
      depth: 2,
      stockfishDepth: 9,
      multiPv: 4,
      randomnessCp: 44,
      blunderRate: 0.028,
      hangPieceProb: 0.008,
      tunnelVisionProb: 0.025,
      greedyCaptureBias: 0.05,
      earlyQueenBias: 0,
      kingSafetyNeglect: 0,
      endgameImprecision: 44,
      aggression: 0.85,
      positional: 1.35,
      endgameFocus: 1.15,
      mobilityWeight: 0.95,
    },
    quotes: {
      start: 'Contrôle du centre, roque solide, et on voit ensuite.',
      capture: 'Échange favorable pour ma structure.',
      check: 'Échec pour casser ta coordination.',
      win: 'Aucune faille, victoire tranquille en finale.',
      loss: 'Tu as su fissurer ma forteresse, très forte partie.',
    },
  },
  {
    id: 'bot-13-hugo',
    rank: 13,
    tier: 'Club',
    name: 'Hugo',
    title: 'Piégeur d’Ouvertures',
    elo: 1550,
    style: 'Piégeur',
    tagline: 'Connaît les lignes vives et tend des pièges tactiques subtils.',
    description:
      'Exige une bonne discipline dans les 10 premiers coups et aime les positions asymétriques pleines de venin tactique.',
    errorProfile: 'Prend parfois des risques calculés excessifs',
    accentColor: '#A855F7',
    monogram: 'HU',
    favoriteOpenings: ['Ruy Lopez', 'Sicilienne Dragon', 'Attaque Fegatello'],
    config: {
      depth: 3,
      stockfishDepth: 9,
      multiPv: 3,
      randomnessCp: 36,
      blunderRate: 0.02,
      hangPieceProb: 0.004,
      tunnelVisionProb: 0.015,
      greedyCaptureBias: 0.08,
      earlyQueenBias: 0.05,
      kingSafetyNeglect: 0.06,
      endgameImprecision: 36,
      aggression: 1.3,
      positional: 1.05,
      endgameFocus: 0.95,
      mobilityWeight: 1.2,
    },
    quotes: {
      start: 'Voyons si tu connais bien la théorie de cette ligne.',
      capture: 'Tu es tombé droit dans la variante !',
      check: 'Un échec qui dérange tout ton plan.',
      win: 'La préparation d’ouverture a fait tout le travail.',
      loss: 'Impeccable en théorie, impossible de te piéger aujourd’hui.',
    },
  },

  // ── AVANCÉ (1700 – 2000 Elo) ─────────────────────────────────────────────
  {
    id: 'bot-14-nadia',
    rank: 14,
    tier: 'Avancé',
    name: 'Nadia',
    title: 'Attaquante Royale',
    elo: 1700,
    style: 'Agressive',
    tagline: 'Oriente toutes ses pièces vers le roque adverse avec précision.',
    description:
      'Spécialiste des assauts coordonnés sur l’aile roi et des percées centrales dynamiques dès le début du milieu de jeu.',
    errorProfile: 'Pression tactique constante · sacrifices d’initiative',
    accentColor: '#EF4444',
    monogram: 'NA',
    favoriteOpenings: ['Sicilienne Najdorf', 'Est-Indienne', 'Italienne'],
    config: {
      depth: 3,
      stockfishDepth: 10,
      multiPv: 3,
      randomnessCp: 26,
      blunderRate: 0.012,
      hangPieceProb: 0,
      tunnelVisionProb: 0.01,
      greedyCaptureBias: 0.04,
      earlyQueenBias: 0.04,
      kingSafetyNeglect: 0.04,
      endgameImprecision: 26,
      aggression: 1.5,
      positional: 1.08,
      endgameFocus: 0.95,
      mobilityWeight: 1.25,
    },
    quotes: {
      start: 'Dès que tu roques, mes pièces convergent vers ton roi.',
      capture: 'Un défenseur en moins !',
      check: 'Ton roi n’a presque plus de cases de fuite.',
      win: 'Attaque imparable sur le roi !',
      loss: 'Ta défense froide a neutralisé tout mon assaut. Chapeau.',
    },
  },
  {
    id: 'bot-15-thomas',
    rank: 15,
    tier: 'Avancé',
    name: 'Thomas',
    title: 'Stratège Positionnel',
    elo: 1850,
    style: 'Stratégique',
    tagline: 'Domine les colonnes ouvertes, les avant-postes et les cases faibles.',
    description:
      'Étouffe progressivement l’espace adverse grâce à des manœuvres précises de pièces mineures et un contrôle prophylactique.',
    errorProfile: 'Jeu prophylactique précis · très rares imprécisions',
    accentColor: '#14B8A6',
    monogram: 'TH',
    favoriteOpenings: ['Gambit Dame', 'Anglaise', 'Caro-Kann'],
    config: {
      depth: 3,
      stockfishDepth: 10,
      multiPv: 3,
      randomnessCp: 18,
      blunderRate: 0.006,
      hangPieceProb: 0,
      tunnelVisionProb: 0,
      greedyCaptureBias: 0,
      earlyQueenBias: 0,
      kingSafetyNeglect: 0,
      endgameImprecision: 18,
      aggression: 1.0,
      positional: 1.45,
      endgameFocus: 1.2,
      mobilityWeight: 1.15,
    },
    quotes: {
      start: 'Chaque case faible finit par compter au 30e coup.',
      capture: 'Je transforme mon avantage d’espace en matériel.',
      check: 'Précision chirurgicale.',
      win: 'Contrôle total de la première à la dernière case.',
      loss: 'Superbe sens dynamique, tu as renversé mon plan.',
    },
  },
  {
    id: 'bot-16-elena',
    rank: 16,
    tier: 'Avancé',
    name: 'Elena',
    title: 'Experte des Finales',
    elo: 2000,
    style: 'Technique',
    tagline: 'Simplifie méthodiquement pour convertir le moindre avantage en finale.',
    description:
      'Redoutable lorsque les Dames quittent l’échiquier : pions passés, activité du roi et calcul technique sec.',
    errorProfile: 'Technique de finale quasi sans faille',
    accentColor: '#EAB308',
    monogram: 'EL',
    favoriteOpenings: ['Ruy Lopez', 'Slave', 'Gambit Dame'],
    config: {
      depth: 3,
      stockfishDepth: 11,
      multiPv: 2,
      randomnessCp: 12,
      blunderRate: 0.003,
      hangPieceProb: 0,
      tunnelVisionProb: 0,
      greedyCaptureBias: 0,
      earlyQueenBias: 0,
      kingSafetyNeglect: 0,
      endgameImprecision: 6,
      aggression: 0.95,
      positional: 1.35,
      endgameFocus: 1.6,
      mobilityWeight: 1.1,
    },
    quotes: {
      start: 'Si nous arrivons en finale, chaque tempo sera décisif.',
      capture: 'Une simplification exactement comme je les aime.',
      check: 'Ton roi est coupé de l’action.',
      win: 'La technique en finale ne pardonne pas.',
      loss: 'Tu as tenu la finale comme un véritable maître !',
    },
  },

  // ── MAÎTRE (2200 – 2400 Elo) ─────────────────────────────────────────────
  {
    id: 'bot-17-viktor',
    rank: 17,
    tier: 'Maître',
    name: 'Viktor',
    title: 'Maître International',
    elo: 2200,
    style: 'Universel',
    tagline: 'Calcule profondément et sanctionne chaque imprécision.',
    description:
      'Combine solidité d’ouverture, calcul tactique rigoureux Stockfish et conversion clinique en finale.',
    errorProfile: 'Calcul profond · quasiment aucune erreur tactique',
    accentColor: '#6366F1',
    monogram: 'VK',
    favoriteOpenings: ['Ruy Lopez', 'Sicilienne', 'Gambit Dame'],
    config: {
      depth: 4,
      stockfishDepth: 12,
      multiPv: 2,
      randomnessCp: 6,
      blunderRate: 0,
      hangPieceProb: 0,
      tunnelVisionProb: 0,
      greedyCaptureBias: 0,
      earlyQueenBias: 0,
      kingSafetyNeglect: 0,
      endgameImprecision: 4,
      aggression: 1.2,
      positional: 1.3,
      endgameFocus: 1.35,
      mobilityWeight: 1.2,
    },
    quotes: {
      start: 'Montre-moi ton meilleur jeu, je ne ferai aucun cadeau.',
      capture: 'Calculé plusieurs coups à l’avance.',
      check: 'Initiative totale.',
      win: 'Une seule imprécision a suffi pour faire basculer la partie.',
      loss: 'Performance exceptionnelle ! Tu joues clairement niveau maître.',
    },
  },
  {
    id: 'bot-18-kronos',
    rank: 18,
    tier: 'Maître',
    name: 'Kronos GM',
    title: 'Grand Maître Suprême',
    elo: 2400,
    style: 'Implacable',
    tagline: 'Puissance Stockfish WASM maximale, zéro erreur gratuite.',
    description:
      'Le défi ultime de Grandmaster Arena : profondeur élevée, calcul exact et pression permanente sur tout l’échiquier.',
    errorProfile: 'Précision Grand Maître Stockfish',
    accentColor: '#81B64C',
    monogram: 'GM',
    favoriteOpenings: ['Répertoire complet Grand Maître'],
    config: {
      depth: 4,
      stockfishDepth: 14,
      multiPv: 1,
      randomnessCp: 0,
      blunderRate: 0,
      hangPieceProb: 0,
      tunnelVisionProb: 0,
      greedyCaptureBias: 0,
      earlyQueenBias: 0,
      kingSafetyNeglect: 0,
      endgameImprecision: 0,
      aggression: 1.25,
      positional: 1.4,
      endgameFocus: 1.45,
      mobilityWeight: 1.25,
    },
    quotes: {
      start: 'Mode Grand Maître activé. Chaque coup doit être exact.',
      capture: 'Optimisation matérielle et positionnelle confirmée.',
      check: 'Réseau de mat en construction.',
      win: 'La précision absolue l’emporte. Analyse la partie pour progresser.',
      loss: 'Exploit historique ! Tu viens de vaincre Kronos GM.',
    },
  },
];

export const BOT_TIER_ORDER: BotTier[] = ['Néophyte', 'Amateur', 'Club', 'Avancé', 'Maître'];

export function getEloLevelLabel(elo: number): string {
  if (elo < 500) return 'Néophyte';
  if (elo < 850) return 'Débutant';
  if (elo < 1250) return 'Intermédiaire';
  if (elo < 1650) return 'Club';
  if (elo < 2050) return 'Avancé';
  return 'Maître';
}

/**
 * Smoothly interpolates realistic cognitive error parameters for ANY target Elo (250–2400).
 * Used by both the Neutral Calibratable Computer and Dynamic Competitive Matchmaking.
 */
export function buildConfigForElo(
  targetElo: number,
  options?: {
    neutral?: boolean;
    aggression?: number;
    positional?: number;
    endgameFocus?: number;
    greedyCaptureBias?: number;
    earlyQueenBias?: number;
    kingSafetyNeglect?: number;
  }
): BotEngineConfig {
  const clamped = Math.max(250, Math.min(2400, targetElo));
  // Normalized skill 0 (at 250) -> 1 (at 2400)
  const t = (clamped - 250) / (2400 - 250);
  // Stronger curvature below 1200 so 100-Elo steps feel clearly distinct
  const curve = Math.pow(1 - t, 1.85);

  const depth = clamped < 600 ? 1 : clamped < 1450 ? 2 : clamped < 2100 ? 3 : 4;
  const stockfishDepth = Math.round(5 + t * 8.5);
  const multiPv = clamped < 500 ? 7 : clamped < 1000 ? 5 : clamped < 1600 ? 4 : clamped < 2100 ? 3 : 2;
  const randomnessCp = Math.round(curve * 410);
  const blunderRate = Number((curve * 0.4).toFixed(3));
  const hangPieceProb = clamped < 1200 ? Number((Math.pow(1 - (clamped - 250) / 950, 1.7) * 0.36).toFixed(3)) : 0;
  const tunnelVisionProb = clamped < 1400 ? Number((Math.pow(1 - (clamped - 250) / 1150, 1.6) * 0.48).toFixed(3)) : 0;
  const endgameImprecision = Math.round(curve * 230);

  return {
    depth,
    stockfishDepth,
    multiPv,
    randomnessCp,
    blunderRate,
    hangPieceProb,
    tunnelVisionProb,
    greedyCaptureBias: options?.neutral ? 0.08 : (options?.greedyCaptureBias ?? Number((curve * 0.28).toFixed(2))),
    earlyQueenBias: options?.neutral ? 0.02 : (options?.earlyQueenBias ?? 0.06),
    kingSafetyNeglect: options?.neutral ? Number((curve * 0.25).toFixed(2)) : (options?.kingSafetyNeglect ?? Number((curve * 0.35).toFixed(2))),
    endgameImprecision,
    aggression: options?.aggression ?? 1.0,
    positional: options?.positional ?? 1.0,
    endgameFocus: options?.endgameFocus ?? 1.0,
    mobilityWeight: 0.75 + t * 0.45,
    isNeutralComputer: Boolean(options?.neutral),
  };
}

/**
 * Neutral Calibratable Computer ("Ordinateur") matching any user-chosen Elo (250–2400).
 */
export function createNeutralComputerProfile(targetElo: number): BotProfile {
  const elo = Math.max(250, Math.min(2400, Math.round(targetElo / 50) * 50));
  const label = getEloLevelLabel(elo);
  return {
    id: `computer-neutral-${elo}`,
    rank: 0,
    tier: 'Ordinateur',
    name: `Ordinateur (${label})`,
    title: 'IA Neutre Calibrée',
    elo,
    style: 'Neutre & Équilibré',
    tagline: `Niveau ajusté sur mesure à ${elo} Elo sans biais excentriques.`,
    description:
      'Adversaire neutre et régulier calibré exactement sur votre curseur d’Elo d’entraînement pour mesurer votre vrai niveau.',
    errorProfile: `Style équilibré · erreurs calibrées à ${elo} Elo`,
    accentColor: '#81B64C',
    monogram: 'IA',
    favoriteOpenings: ['Ouvertures classiques équilibrées'],
    config: buildConfigForElo(elo, {neutral: true}),
    quotes: {
      start: `Ordinateur calibré à ${elo} Elo. Prêt pour une partie équilibrée.`,
      capture: 'Échange matériel enregistré.',
      check: 'Échec au roi.',
      win: `Fin de partie à ${elo} Elo. Consultez le bilan pour progresser.`,
      loss: `Bravo ! Vous venez de battre l’Ordinateur niveau ${elo} Elo.`,
    },
  };
}

const COMPETITIVE_HANDLES = [
  'Marc_74',
  'Clara_Chess',
  'Niko92',
  'Julien_B',
  'Sami_K',
  'Lina_M',
  'AlexR',
  'Camille_V',
  'Theo_69',
  'Yanis_D',
  'Manon_P',
  'Romain_33',
  'Ines_T',
  'Bastien_L',
  'Eva_C',
  'Hugo_59',
  'Mateo_R',
  'Chlo_B',
  'Paul_44',
  'Nora_S',
];

const COMPETITIVE_ARCHETYPES = [
  {
    style: 'Offensif',
    title: 'Joueur Classé · Attaque',
    aggression: 1.32,
    positional: 0.9,
    endgameFocus: 0.9,
    greedyCaptureBias: 0.22,
    earlyQueenBias: 0.16,
    kingSafetyNeglect: 0.24,
    accentColor: '#EF4444',
    openings: ['Partie Italienne', 'Gambit Écossais', 'Sicilienne'],
  },
  {
    style: 'Solide',
    title: 'Joueur Classé · Positionnel',
    aggression: 0.88,
    positional: 1.28,
    endgameFocus: 1.15,
    greedyCaptureBias: 0.08,
    earlyQueenBias: 0.02,
    kingSafetyNeglect: 0.05,
    accentColor: '#38BDF8',
    openings: ['Système de Londres', 'Caro-Kann', 'Française'],
  },
  {
    style: 'Tactique',
    title: 'Joueur Classé · Tactique',
    aggression: 1.18,
    positional: 1.0,
    endgameFocus: 0.95,
    greedyCaptureBias: 0.26,
    earlyQueenBias: 0.12,
    kingSafetyNeglect: 0.16,
    accentColor: '#F59E0B',
    openings: ['Ruy Lopez', 'Sicilienne', 'Scandinave'],
  },
  {
    style: 'Équilibré',
    title: 'Joueur Classé · Polyvalent',
    aggression: 1.02,
    positional: 1.05,
    endgameFocus: 1.05,
    greedyCaptureBias: 0.14,
    earlyQueenBias: 0.06,
    kingSafetyNeglect: 0.12,
    accentColor: '#81B64C',
    openings: ['Italienne', 'Gambit Dame', 'Quatre Cavaliers'],
  },
  {
    style: 'Prudent',
    title: 'Joueur Classé · Contre-attaque',
    aggression: 0.92,
    positional: 1.18,
    endgameFocus: 1.22,
    greedyCaptureBias: 0.12,
    earlyQueenBias: 0.03,
    kingSafetyNeglect: 0.08,
    accentColor: '#A78BFA',
    openings: ['Défense Philidor', 'Slave', 'Anglaise'],
  },
];

/**
 * Adaptive Competitive Matchmaking:
 * Generates a realistic, varied ranked opponent near the player's Elo (-65 to +85)
 * with randomized but coherent traits — zero architectural overhead.
 */
export function generateCompetitiveOpponent(playerElo: number): BotProfile {
  // Realistic matchmaking spread slightly biased upward as player improves
  const offset = Math.round((Math.random() * 150 - 65) / 5) * 5;
  const opponentElo = Math.max(250, Math.min(2400, playerElo + offset));
  const handle = COMPETITIVE_HANDLES[Math.floor(Math.random() * COMPETITIVE_HANDLES.length)];
  const arch = COMPETITIVE_ARCHETYPES[Math.floor(Math.random() * COMPETITIVE_ARCHETYPES.length)];
  const monogram = handle.slice(0, 2).toUpperCase();

  // Subtle day-form jitter (±15 Elo feel) and scaled biases so high-Elo opponents don't do silly early queen raids
  const lowEloFactor = Math.max(0, Math.min(1, (1300 - opponentElo) / 1000));
  const config = buildConfigForElo(opponentElo, {
    aggression: arch.aggression,
    positional: arch.positional,
    endgameFocus: arch.endgameFocus,
    greedyCaptureBias: Number((arch.greedyCaptureBias * (0.35 + lowEloFactor * 0.9)).toFixed(2)),
    earlyQueenBias: Number((arch.earlyQueenBias * lowEloFactor).toFixed(2)),
    kingSafetyNeglect: Number((arch.kingSafetyNeglect * (0.25 + lowEloFactor)).toFixed(2)),
  });

  return {
    id: `comp-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    rank: 0,
    tier: 'Compétition',
    name: handle,
    title: arch.title,
    elo: opponentElo,
    style: arch.style,
    tagline: `Adversaire classé (${opponentElo} Elo) · Style ${arch.style.toLowerCase()}.`,
    description: `Matchmaking classé adaptatif autour de votre Elo (${playerElo}).`,
    errorProfile: `Profil ${arch.style.toLowerCase()} calibré à ${opponentElo} Elo`,
    accentColor: arch.accentColor,
    monogram,
    favoriteOpenings: arch.openings,
    config,
    quotes: {
      start: 'Bonne partie ! Que le meilleur gagne.',
      capture: 'Bien vu, la position se précise.',
      check: 'Échec !',
      win: 'Bien joué, partie serrée !',
      loss: 'Belle victoire, bien joué à toi !',
    },
  };
}

export function getBotById(id: string): BotProfile {
  if (id.startsWith('computer-neutral-')) {
    const parsedElo = Number(id.replace('computer-neutral-', ''));
    return createNeutralComputerProfile(Number.isFinite(parsedElo) ? parsedElo : 250);
  }
  return BOTS.find((b) => b.id === id) ?? BOTS[0];
}

export function getCompetitiveBotForElo(playerElo: number): BotProfile {
  let closest = BOTS[0];
  let bestDist = Infinity;
  for (const bot of BOTS) {
    const dist = Math.abs(bot.elo - playerElo);
    if (dist < bestDist) {
      bestDist = dist;
      closest = bot;
    }
  }
  return closest;
}
