// Procedural offline Web Audio API sound effects for crisp chess tactile feel
class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playMove() {
    this.tone(190, 0.065, 'triangle', 0.14);
    this.tone(120, 0.05, 'sine', 0.10, 0.01);
  }

  public playCapture() {
    this.tone(280, 0.06, 'sawtooth', 0.09);
    this.tone(140, 0.09, 'triangle', 0.16, 0.015);
  }

  public playCastle() {
    this.tone(210, 0.06, 'triangle', 0.13);
    this.tone(260, 0.07, 'triangle', 0.13, 0.08);
  }

  public playCheck() {
    this.tone(540, 0.09, 'sine', 0.14);
    this.tone(720, 0.11, 'triangle', 0.12, 0.07);
  }

  public playError() {
    this.tone(180, 0.12, 'sawtooth', 0.08);
    this.tone(140, 0.16, 'sawtooth', 0.08, 0.09);
  }

  public playSuccess() {
    this.tone(523.25, 0.10, 'sine', 0.11);
    this.tone(659.25, 0.12, 'sine', 0.11, 0.08);
    this.tone(783.99, 0.18, 'triangle', 0.12, 0.16);
  }

  public playVictory() {
    this.tone(440, 0.12, 'triangle', 0.12);
    this.tone(554.37, 0.12, 'triangle', 0.12, 0.1);
    this.tone(659.25, 0.16, 'triangle', 0.13, 0.2);
    this.tone(880, 0.28, 'sine', 0.13, 0.3);
  }

  public playDefeat() {
    this.tone(330, 0.16, 'triangle', 0.1);
    this.tone(277, 0.18, 'triangle', 0.1, 0.14);
    this.tone(220, 0.26, 'sine', 0.11, 0.28);
  }

  public playPremove() {
    this.tone(310, 0.04, 'sine', 0.08);
  }

  public playLowTime() {
    this.tone(880, 0.045, 'sine', 0.09);
    this.tone(660, 0.055, 'triangle', 0.08, 0.06);
  }

  public playGameStart() {
    this.tone(392, 0.08, 'triangle', 0.1);
    this.tone(523.25, 0.12, 'sine', 0.11, 0.08);
  }
}

export const soundFX = new ChessSoundEngine();
