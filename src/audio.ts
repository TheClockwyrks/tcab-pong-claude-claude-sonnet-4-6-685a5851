export class Audio {
  private ctx: AudioContext | null = null;
  private started = false;

  /** Call on first user interaction to unlock the AudioContext. */
  unlock(): void {
    if (this.started) return;
    try {
      this.ctx = new AudioContext();
      this.started = true;
    } catch { /* audio unavailable */ }
  }

  private play(freq: number, duration: number, gain: number, type: OscillatorType = 'sine'): void {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gainNode.gain.setValueAtTime(gain, this.ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + duration);
    } catch { /* ignore audio errors */ }
  }

  paddleHit(): void {
    this.play(880, 0.08, 0.3, 'square');
  }

  wallHit(): void {
    this.play(440, 0.07, 0.18, 'triangle');
  }

  obstacleHit(): void {
    this.play(660, 0.07, 0.2, 'triangle');
  }

  score(): void {
    if (!this.ctx) return;
    try {
      // Two-tone ascending blip
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.setValueAtTime(660, t + 0.1);
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.setValueAtTime(0.3, t + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.start(t);
      osc.stop(t + 0.35);
    } catch { /* ignore */ }
  }
}
