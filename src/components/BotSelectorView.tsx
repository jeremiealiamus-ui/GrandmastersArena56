import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Crown,
  HelpCircle,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BOTS,
  BOT_TIER_ORDER,
  createNeutralComputerProfile,
  getEloLevelLabel,
} from '../data/bots';
import {DEFAULT_TIME_CONTROL_ID, TIME_CONTROLS, getTimeControlById} from '../data/themes';
import type {BotProfile, GameMode, PieceColor, TimeControl} from '../types/chess';

interface BotSelectorViewProps {
  playerElo: number;
  fictionalElo: number;
  defeatedBotIds: string[];
  defaultTimeControlId?: string;
  onUpdateFictionalElo: (elo: number) => void;
  onBack?: () => void;
  onStartGame: (params: {
    mode: GameMode;
    bot: BotProfile;
    color: PieceColor;
    timeControl: TimeControl;
  }) => void;
}

export const BotSelectorView: React.FC<BotSelectorViewProps> = ({
  playerElo,
  fictionalElo,
  defeatedBotIds,
  defaultTimeControlId = DEFAULT_TIME_CONTROL_ID,
  onUpdateFictionalElo,
  onBack,
  onStartGame,
}) => {
  const [selectionType, setSelectionType] = useState<'bot' | 'computer'>('bot');
  const [selectedBotId, setSelectedBotId] = useState<string>(() => {
    // Pick the bot closest to fictionalElo initially
    let best = BOTS[0];
    let dist = Infinity;
    for (const b of BOTS) {
      const d = Math.abs(b.elo - fictionalElo);
      if (d < dist) {
        dist = d;
        best = b;
      }
    }
    return best.id;
  });

  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [timeControlId, setTimeControlId] = useState<string>(defaultTimeControlId);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const neutralComputer = useMemo(
    () => createNeutralComputerProfile(fictionalElo),
    [fictionalElo]
  );

  const selectedOpponent: BotProfile = useMemo(() => {
    if (selectionType === 'computer') return neutralComputer;
    return BOTS.find((b) => b.id === selectedBotId) ?? BOTS[0];
  }, [selectionType, selectedBotId, neutralComputer]);

  const timeControl = getTimeControlById(timeControlId);
  const levelLabel = getEloLevelLabel(fictionalElo);

  const groupedBots = useMemo(
    () =>
      BOT_TIER_ORDER.map((tier) => ({
        tier,
        bots: BOTS.filter((b) => b.tier === tier),
      })),
    []
  );

  const launch = () => {
    const resolvedColor: PieceColor =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    // Always unranked ('bot') here: only Compétition updates official Elo
    onStartGame({
      mode: 'bot',
      bot: selectedOpponent,
      color: resolvedColor,
      timeControl,
    });
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 pb-52 sm:px-6 lg:pb-36">
      {/* Header matching Screenshot 4 */}
      <div className="flex items-center justify-between">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-fast"
            aria-label="Retour"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : (
          <div className="w-10" aria-hidden="true" />
        )}
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-sky-400" />
          <h1 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
            Bots & Ordinateur
          </h1>
        </div>
        <span className="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
          {defeatedBotIds.length}/18
        </span>
      </div>

      {/* Editable Fictional Training Elo Slider (Screenshot 4 Hero) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
              {levelLabel}
            </span>
            <span className="font-mono-num text-xl font-bold text-[var(--accent)]">
              {fictionalElo}
            </span>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Elo fictif d’entraînement (Compétition :{' '}
            <strong className="font-mono-num text-[var(--text-primary)]">{playerElo}</strong>)
          </span>
        </div>

        <div className="mt-3.5">
          <input
            type="range"
            min={250}
            max={2400}
            step={50}
            value={fictionalElo}
            onChange={(e) => onUpdateFictionalElo(Number(e.target.value))}
            aria-label="Curseur d'Elo fictif d'entraînement"
            className="h-2.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-elevated)] accent-[var(--accent)]"
          />
          <div className="mt-1.5 flex justify-between font-mono-num text-[10px] text-[var(--text-muted)]">
            <span>250</span>
            <span>800</span>
            <span>1250</span>
            <span>1800</span>
            <span>2400</span>
          </div>
        </div>

        {/* Selectable Neutral Calibratable Computer ("Ordinateur") synced to Slider */}
        <button
          type="button"
          onClick={() => setSelectionType('computer')}
          className={`mt-4 flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-fast ${
            selectionType === 'computer'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--accent)]/50 bg-[var(--bg-surface)] text-[var(--accent)]">
              <Cpu className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                  Ordinateur · IA Neutre
                </p>
                <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[var(--accent)]">
                  {fictionalElo} Elo
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                Style équilibré sans biais excentriques · suit votre curseur en direct
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
              selectionType === 'computer'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {selectionType === 'computer' ? 'Sélectionné' : 'Choisir'}
          </span>
        </button>
      </section>

      {/* Selected Opponent Compact Briefing Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-extrabold"
              style={{
                backgroundColor: `${selectedOpponent.accentColor}22`,
                color: selectedOpponent.accentColor,
                border: `1.5px solid ${selectedOpponent.accentColor}66`,
              }}
            >
              {selectedOpponent.monogram}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-base font-extrabold text-[var(--text-primary)]">
                  {selectedOpponent.name}
                </h2>
                <span className="font-mono-num text-sm font-bold text-[var(--accent)]">
                  {selectedOpponent.elo}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {selectedOpponent.title} · Style {selectedOpponent.style}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
            {selectedOpponent.tier}
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {selectedOpponent.description}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
          <span>Profil : {selectedOpponent.errorProfile}</span>
          <span>·</span>
          <span>Ouvertures : {selectedOpponent.favoriteOpenings.join(', ')}</span>
        </div>
      </section>

      {/* 18 Progressive Bots Grouped by Tier (Screenshot 4 Compact Tile Gallery) */}
      <div className="space-y-5">
        {groupedBots.map(({tier, bots}) => (
          <section key={tier} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">
                {tier}{' '}
                <span className="ml-1 font-mono-num text-xs font-normal text-[var(--text-muted)]">
                  {bots.length}
                </span>
              </h3>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {bots[0].elo} – {bots[bots.length - 1].elo} Elo
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {bots.map((bot) => {
                const isSelected = selectionType === 'bot' && selectedBotId === bot.id;
                const isDefeated = defeatedBotIds.includes(bot.id);
                const isNearFictional = Math.abs(bot.elo - fictionalElo) <= 100;

                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      setSelectionType('bot');
                      setSelectedBotId(bot.id);
                    }}
                    className={`relative flex flex-col items-center rounded-xl border p-2.5 text-center transition-fast ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                        : isNearFictional
                          ? 'border-[var(--accent)]/40 bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/70'
                    }`}
                  >
                    {isDefeated && (
                      <CheckCircle2
                        className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[var(--accent)]"
                        aria-label="Vaincu"
                      />
                    )}
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-xl font-display text-sm font-extrabold"
                      style={{
                        backgroundColor: `${bot.accentColor}22`,
                        color: bot.accentColor,
                        border: `1.5px solid ${bot.accentColor}55`,
                      }}
                    >
                      {bot.monogram}
                    </div>
                    <span className="mt-2 truncate w-full text-xs font-bold text-[var(--text-primary)]">
                      {bot.name}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
                      {bot.elo}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Fixed Bottom Action Dock (Options + Color [Blanc | ? | Noir] + Green Jouer, faithful to Screenshot 4) */}
      <div className="fixed inset-x-0 bottom-[56px] z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/96 px-3 py-2.5 backdrop-blur-md lg:bottom-0 lg:left-[210px] lg:px-6">
        <div className="mx-auto max-w-4xl space-y-2">
          {/* Expandable Cadence Options Drawer */}
          {optionsOpen && (
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-xl">
              <p className="mb-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                Cadence de la partie (entraînement non classé)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => {
                      setTimeControlId(tc.id);
                      setOptionsOpen(false);
                    }}
                    className={`min-h-[36px] rounded-lg border px-2.5 font-mono-num text-xs font-bold transition-fast ${
                      timeControlId === tc.id
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Row 1: Options + Color buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOptionsOpen((v) => !v)}
              className="flex min-h-[44px] flex-1 items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-fast"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
                Options · <span className="font-mono-num text-[var(--accent)]">{timeControl.label}</span>
              </span>
              {optionsOpen ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setColorChoice('w')}
                title="Jouer les Blancs"
                aria-label="Jouer les Blancs"
                className={`flex h-[44px] w-[44px] items-center justify-center rounded-xl border transition-fast ${
                  colorChoice === 'w'
                    ? 'border-[var(--accent)] bg-[#EEEED2] text-[#262421] ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Crown className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setColorChoice('random')}
                title="Couleur aléatoire"
                aria-label="Couleur aléatoire"
                className={`flex h-[44px] w-[44px] items-center justify-center rounded-xl border transition-fast ${
                  colorChoice === 'random'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <HelpCircle className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setColorChoice('b')}
                title="Jouer les Noirs"
                aria-label="Jouer les Noirs"
                className={`flex h-[44px] w-[44px] items-center justify-center rounded-xl border transition-fast ${
                  colorChoice === 'b'
                    ? 'border-[var(--accent)] bg-[#1B1917] text-white ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Crown className="h-5 w-5 fill-current" />
              </button>
            </div>
          </div>

          {/* Row 2: Green Jouer CTA */}
          <button
            type="button"
            onClick={launch}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl text-base font-extrabold shadow-[0_3px_0_0_var(--accent-hover)] active:translate-y-[1px] transition-fast"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
          >
            Jouer contre {selectedOpponent.name} ({selectedOpponent.elo})
          </button>
        </div>
      </div>
    </div>
  );
};
