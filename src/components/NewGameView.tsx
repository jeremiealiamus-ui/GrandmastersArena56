import React, {useMemo, useState} from 'react';
import {Chess} from 'chess.js';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  Cpu,
  GraduationCap,
  Play,
  SlidersHorizontal,
  Swords,
  Timer,
} from 'lucide-react';
import {
  BOTS,
  createNeutralComputerProfile,
  generateCompetitiveOpponent,
  getCompetitiveBotForElo,
} from '../data/bots';
import {DEFAULT_TIME_CONTROL_ID, TIME_CONTROLS, getTimeControlById} from '../data/themes';
import type {AppView, BotProfile, GameMode, PieceColor, TimeControl} from '../types/chess';

type DropdownMode = 'bot' | 'competitive' | 'coach' | 'computer';

interface NewGameViewProps {
  playerElo: number;
  fictionalElo: number;
  defaultTimeControlId?: string;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  onStartGame: (params: {
    mode: GameMode;
    bot: BotProfile;
    color: PieceColor;
    timeControl: TimeControl;
    initialFen?: string;
  }) => void;
}

const MODE_OPTIONS: Array<{
  id: DropdownMode;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{className?: string}>;
  iconColor: string;
}> = [
  {
    id: 'bot',
    label: 'Mode Bot (Par défaut)',
    sublabel: 'Entraînement non classé contre nos 18 bots',
    icon: Bot,
    iconColor: 'text-sky-400',
  },
  {
    id: 'computer',
    label: 'Ordinateur (IA Neutre)',
    sublabel: 'Calibré sur votre curseur d’Elo fictif',
    icon: Cpu,
    iconColor: 'text-[var(--accent)]',
  },
  {
    id: 'competitive',
    label: 'Compétition (Classé Elo)',
    sublabel: 'Adversaire adaptatif · seul mode qui fait évoluer votre Elo',
    icon: Swords,
    iconColor: 'text-amber-400',
  },
  {
    id: 'coach',
    label: 'Jouer avec l’entraîneur',
    sublabel: 'Conseils pédagogiques & flèches optionnelles',
    icon: GraduationCap,
    iconColor: 'text-emerald-400',
  },
];

export const NewGameView: React.FC<NewGameViewProps> = ({
  playerElo,
  fictionalElo,
  defaultTimeControlId = DEFAULT_TIME_CONTROL_ID,
  onBack,
  onNavigate,
  onStartGame,
}) => {
  const [timeControlId, setTimeControlId] = useState<string>(defaultTimeControlId);
  const [timeMenuOpen, setTimeMenuOpen] = useState(false);

  // Mode dropdown defaults to Bot mode per user requirement
  const [selectedMode, setSelectedMode] = useState<DropdownMode>('bot');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);

  // Custom game expandable drawer
  const [showCustom, setShowCustom] = useState(false);
  const [customColor, setCustomColor] = useState<'w' | 'b' | 'random'>('w');
  const [customBotId, setCustomBotId] = useState<string>('computer');
  const [customFen, setCustomFen] = useState('');
  const [fenError, setFenError] = useState<string | null>(null);

  const timeControl = getTimeControlById(timeControlId);
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === selectedMode) ?? MODE_OPTIONS[0];
  const recommendedBot = useMemo(() => getCompetitiveBotForElo(fictionalElo), [fictionalElo]);

  const resolveColor = (choice: 'w' | 'b' | 'random'): PieceColor =>
    choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;

  const handlePrimaryStart = () => {
    setFenError(null);
    const trimmedFen = customFen.trim();
    if (showCustom && trimmedFen) {
      try {
        new Chess(trimmedFen);
      } catch {
        setFenError('Position FEN invalide. Vérifiez la syntaxe FEN complète.');
        return;
      }
    }

    const color = showCustom ? resolveColor(customColor) : resolveColor('random');
    const initialFen = showCustom && trimmedFen ? trimmedFen : undefined;

    if (selectedMode === 'competitive') {
      const opp = generateCompetitiveOpponent(playerElo);
      onStartGame({
        mode: 'competitive',
        bot: opp,
        color: resolveColor('random'),
        timeControl,
      });
      return;
    }

    if (selectedMode === 'coach') {
      const coachOpponent = createNeutralComputerProfile(Math.max(250, playerElo));
      onStartGame({
        mode: 'coach',
        bot: coachOpponent,
        color: showCustom ? color : 'w',
        timeControl,
        initialFen,
      });
      return;
    }

    if (selectedMode === 'computer') {
      onStartGame({
        mode: 'bot',
        bot: createNeutralComputerProfile(fictionalElo),
        color: showCustom ? color : 'w',
        timeControl,
        initialFen,
      });
      return;
    }

    // Default: Mode Bot
    const bot =
      showCustom && customBotId !== 'computer'
        ? BOTS.find((b) => b.id === customBotId) ?? recommendedBot
        : showCustom && customBotId === 'computer'
          ? createNeutralComputerProfile(fictionalElo)
          : recommendedBot;

    onStartGame({
      mode: 'bot',
      bot,
      color: showCustom ? color : 'w',
      timeControl,
      initialFen,
    });
  };

  const launchCompetitiveNow = () => {
    const opp = generateCompetitiveOpponent(playerElo);
    onStartGame({
      mode: 'competitive',
      bot: opp,
      color: Math.random() < 0.5 ? 'w' : 'b',
      timeControl,
    });
  };

  const launchCoachNow = () => {
    onStartGame({
      mode: 'coach',
      bot: createNeutralComputerProfile(Math.max(250, playerElo)),
      color: 'w',
      timeControl,
    });
  };

  const ActiveModeIcon = activeModeMeta.icon;

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-3 py-4 pb-24 sm:px-6 lg:py-8">
      {/* Header matching Screenshot 3 */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-fast"
          aria-label="Retour à l'accueil"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2">
          <Play className="h-5 w-5 fill-current text-[var(--accent)]" />
          <h1 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
            Nouvelle partie
          </h1>
        </div>

        <div className="w-11" aria-hidden="true" />
      </div>

      {/* 1. Cadence Dropdown (default 10 min) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setTimeMenuOpen((v) => !v);
            setModeMenuOpen(false);
          }}
          className="flex min-h-[54px] w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <div className="w-6" aria-hidden="true" />
          <div className="flex items-center gap-2.5">
            <Timer className="h-5 w-5 text-[var(--accent)]" />
            <span className="font-display text-base font-bold text-[var(--text-primary)]">
              {timeControl.label}
            </span>
            <span className="text-xs text-[var(--text-muted)]">({timeControl.category})</span>
          </div>
          {timeMenuOpen ? (
            <ChevronUp className="h-5 w-5 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="h-5 w-5 text-[var(--text-secondary)]" />
          )}
        </button>

        {timeMenuOpen && (
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-xl sm:grid-cols-3">
            {TIME_CONTROLS.map((tc) => (
              <button
                key={tc.id}
                type="button"
                onClick={() => {
                  setTimeControlId(tc.id);
                  setTimeMenuOpen(false);
                }}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-fast ${
                  timeControlId === tc.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="font-mono-num text-sm font-bold">{tc.label}</span>
                <span className="text-[10px] text-[var(--text-muted)]">{tc.category}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Mode Dropdown (defaults to Mode Bot per user specification) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setModeMenuOpen((v) => !v);
            setTimeMenuOpen(false);
          }}
          className="flex min-h-[54px] w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <div className="flex items-center gap-3 min-w-0">
            <ActiveModeIcon className={`h-5 w-5 shrink-0 ${activeModeMeta.iconColor}`} />
            <div className="text-left min-w-0">
              <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                {activeModeMeta.label}
              </p>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {selectedMode === 'bot'
                  ? `Adversaire suggéré : ${recommendedBot.name} (${recommendedBot.elo} Elo)`
                  : selectedMode === 'computer'
                    ? `IA neutre calibrée à ${fictionalElo} Elo`
                    : selectedMode === 'competitive'
                      ? `Matchmaking autour de votre Elo (${playerElo})`
                      : activeModeMeta.sublabel}
              </p>
            </div>
          </div>
          {modeMenuOpen ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          )}
        </button>

        {modeMenuOpen && (
          <div className="mt-2 space-y-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 shadow-xl">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectedMode(opt.id);
                    setModeMenuOpen(false);
                  }}
                  className={`flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-fast ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/60'
                      : 'hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${opt.iconColor}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{opt.label}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{opt.sublabel}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Big Classic Green CTA ("Commencer la partie") */}
      <button
        type="button"
        onClick={handlePrimaryStart}
        className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl text-base font-extrabold shadow-[0_4px_0_0_var(--accent-hover)] active:translate-y-[1px] transition-fast"
        style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
      >
        Commencer la partie
      </button>

      {/* 4. Quick Mode List (faithful to Screenshot 3 vertical rows) */}
      <div className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('bots')}
          className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <Bot className="h-5 w-5 text-sky-400" />
          <span>Jouer contre des bots & Ordinateur</span>
        </button>

        <button
          type="button"
          onClick={launchCompetitiveNow}
          className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-amber-400/50 hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <Swords className="h-5 w-5 text-amber-400" />
          <span>Compétition (Classé · {playerElo} Elo)</span>
        </button>

        <button
          type="button"
          onClick={launchCoachNow}
          className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-emerald-400/50 hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <GraduationCap className="h-5 w-5 text-emerald-400" />
          <span>Jouer avec l’entraîneur</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('repertoire')}
          className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <BookOpen className="h-5 w-5 text-violet-400" />
          <span>Ouvertures & Défenses</span>
        </button>
      </div>

      {/* 5. Expandable "Partie personnalisée" (Color, Specific Opponent, Optional FEN) */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
        >
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
          <span>Partie personnalisée</span>
          {showCustom ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          )}
        </button>

        {showCustom && (
          <div className="mt-2.5 space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
            {/* Color picker */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Votre camp
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {id: 'w', label: 'Blancs'},
                    {id: 'random', label: 'Aléatoire'},
                    {id: 'b', label: 'Noirs'},
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCustomColor(c.id)}
                    className={`min-h-[40px] rounded-lg border text-xs font-bold transition-fast ${
                      customColor === c.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Opponent select when in Bot/Custom */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Adversaire personnalisé
              </label>
              <select
                value={customBotId}
                onChange={(e) => setCustomBotId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="computer">
                  Ordinateur · IA Neutre ({fictionalElo} Elo)
                </option>
                {BOTS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.elo} Elo · {b.tier})
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Custom Starting FEN */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Position de départ FEN (optionnel)
              </label>
              <input
                type="text"
                value={customFen}
                onChange={(e) => {
                  setCustomFen(e.target.value);
                  setFenError(null);
                }}
                placeholder="Laisser vide pour la position initiale standard"
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono-num text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              {fenError && <p className="mt-1.5 text-xs text-red-400">{fenError}</p>}
            </div>

            <button
              type="button"
              onClick={handlePrimaryStart}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-xs font-extrabold transition-fast"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
            >
              Lancer cette partie personnalisée
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
