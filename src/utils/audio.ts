// Retro sound effects synthesizer using Web Audio API

class RetroAudio {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;

  constructor() {
    // AudioContext will be initialized on first user interaction
  }

  private init() {
    if (!this.ctx && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        this.ctx = new AudioCtx();
      } catch (e) {
        console.error("Web Audio API not supported", e);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleSound(forceState?: boolean): boolean {
    this.enabled = forceState !== undefined ? forceState : !this.enabled;
    return this.enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  // Laser shot sound (ascending pitch sweep)
  playLaser() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    
    // Laser type pitch sweep
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.15);

    // Laser volume decay
    gainNode.gain.setValueAtTime(0.12, now);
    gainNode.gain.linearRampToValueAtTime(0.01, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Laser sound for enemy (descending pitch sweep, slightly deeper)
  playEnemyLaser() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.2);

    gainNode.gain.setValueAtTime(0.08, now);
    gainNode.gain.linearRampToValueAtTime(0.01, now + 0.2);

    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Explosion sound (short white-noise buffer or low freq filter sweeps)
  playExplosion(isLarge: boolean = false) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = isLarge ? 0.6 : 0.35;

    // Create a noise-like synth using oscillator with low-pass filter
    const osc = this.ctx.createOscillator();
    const biquad = this.ctx.createBiquadFilter();
    const gainNode = this.ctx.createGain();

    osc.connect(biquad);
    biquad.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.type = 'sawtooth';
    biquad.type = 'lowpass';

    osc.frequency.setValueAtTime(isLarge ? 120 : 200, now);
    osc.frequency.linearRampToValueAtTime(40, now + duration);

    biquad.frequency.setValueAtTime(1000, now);
    biquad.frequency.exponentialRampToValueAtTime(isLarge ? 80 : 150, now + duration);

    gainNode.gain.setValueAtTime(isLarge ? 0.35 : 0.25, now);
    gainNode.gain.exponentialRampToValueAtTime(0.005, now + duration);

    osc.start(now);
    osc.stop(now + duration);
  }

  // Player gets hit sound
  playHurt() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.25);

    gainNode.gain.setValueAtTime(0.3, now);
    gainNode.gain.linearRampToValueAtTime(0.01, now + 0.25);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Power Up collected (chime sound effect)
  playPowerUp() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // Simple 3-step arpeggio
    const playTone = (freq: number, startTime: number, duration: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gainNode.gain.setValueAtTime(0.12, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.005, startTime + duration);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    playTone(330, now, 0.15); // E4
    playTone(440, now + 0.08, 0.15); // A4
    playTone(554, now + 0.16, 0.25); // C#5
    playTone(659, now + 0.24, 0.35); // E5
  }

  // Boss Warning alarm sound
  playBossAlert() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    const playAlarm = (offset: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, now + offset);
      osc.frequency.linearRampToValueAtTime(220, now + offset + 0.2);

      gainNode.gain.setValueAtTime(0.15, now + offset);
      gainNode.gain.linearRampToValueAtTime(0.01, now + offset + 0.2);

      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };

    playAlarm(0);
    playAlarm(0.25);
    playAlarm(0.5);
  }

  // Game over sound (depressed arpeggio)
  playGameOver() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    const playTone = (freq: number, startTime: number, duration: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      gainNode.gain.setValueAtTime(0.2, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.005, startTime + duration);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    playTone(261.6, now, 0.25); // C4
    playTone(246.9, now + 0.2, 0.25); // B3
    playTone(220.0, now + 0.4, 0.25); // A3
    playTone(196.0, now + 0.6, 0.45); // G3
  }
}

export const retroAudio = new RetroAudio();
