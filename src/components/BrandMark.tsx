import React, {useState} from 'react';
import {Download, WifiOff, X} from 'lucide-react';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWA';

export const BrandMark: React.FC<{className?: string; size?: number}> = ({
  className = 'shrink-0',
  size = 30,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect
      width="40"
      height="40"
      rx="10"
      fill="var(--bg-elevated)"
      stroke="var(--accent)"
      strokeOpacity="0.4"
      strokeWidth="1.5"
    />
    <path d="M12 31H28V28H12V31Z" fill="var(--accent)" />
    <path d="M14 26H26L24.5 16H15.5L14 26Z" fill="var(--text-primary)" />
    <path
      d="M12.5 15H27.5V10H24V12.5H21.5V10H18.5V12.5H16V10H12.5V15Z"
      fill="var(--text-primary)"
    />
  </svg>
);

export const BrandLogo: React.FC<{compact?: boolean}> = ({compact = false}) => (
  <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
    <BrandMark size={compact ? 28 : 34} />
    <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
      Grandmaster Arena
    </span>
  </div>
);

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-fast"
        style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
      >
        <Download className="h-4 w-4" />
        <span>{compact ? 'Installer' : 'Installer l’App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSModal(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 hover:bg-[var(--bg-hover)] transition-fast"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Installer iOS</span>
        </button>

        {showIOSModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSModal(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  aria-label="Fermer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                1. Touchez le bouton <strong>Partager</strong> dans la barre Safari.<br />
                2. Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.<br />
                3. Lancez Grandmaster Arena en plein écran, même hors-ligne.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="mt-4 min-h-[44px] w-full rounded-lg text-sm font-semibold transition-fast"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)'}}
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 left-3 z-40 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1B160C]/95 px-3 py-2 text-xs font-medium text-amber-200 shadow-lg lg:bottom-4"
      role="status"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
      <span>Mode hors-ligne actif · Moteur local & sauvegardes disponibles</span>
    </div>
  );
};
