class GameAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.06,
    endFreq?: number,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public move(): void {
    this.playTone(210, 0.045, 'triangle', 0.03, 180);
  }

  public rotate(): void {
    this.playTone(320, 0.06, 'sine', 0.045, 420);
  }

  public hold(): void {
    this.playTone(260, 0.07, 'sine', 0.04, 340);
  }

  public softDrop(): void {
    this.playTone(150, 0.03, 'triangle', 0.02, 120);
  }

  public lock(): void {
    this.playTone(135, 0.08, 'triangle', 0.06, 72);
  }

  public hardDrop(): void {
    this.playTone(180, 0.11, 'triangle', 0.085, 65);
  }

  public lineClear(count: number): void {
    if (count >= 4) {
      // Warm ascending tetris chord
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        this.playTone(n, 0.24, 'triangle', 0.065, undefined, idx * 0.055);
      });
    } else if (count === 3) {
      [349.23, 440, 523.25].forEach((n, idx) => {
        this.playTone(n, 0.18, 'triangle', 0.055, undefined, idx * 0.045);
      });
    } else if (count === 2) {
      [329.63, 440].forEach((n, idx) => {
        this.playTone(n, 0.15, 'triangle', 0.05, undefined, idx * 0.045);
      });
    } else {
      this.playTone(392, 0.14, 'triangle', 0.045, 493.88);
    }
  }

  public levelUp(): void {
    [440, 554.37, 659.25].forEach((n, idx) => {
      this.playTone(n, 0.16, 'sine', 0.045, undefined, idx * 0.06);
    });
  }

  public gameOver(): void {
    [293.66, 261.63, 220, 174.61].forEach((n, idx) => {
      this.playTone(n, 0.26, 'triangle', 0.055, undefined, idx * 0.09);
    });
  }
}

export const gameAudio = new GameAudio();
