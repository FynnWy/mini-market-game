type SoundName =
  'harvest' | 'stock' | 'money' | 'money-bundle' | 'checkout' | 'upgrade' | 'purchase' | 'discard';
const EFFECTS: Record<
  SoundName,
  { notes: number[]; spacing: number; length: number; volume: number }
> = {
  harvest: { notes: [659, 880], spacing: 0.038, length: 0.1, volume: 0.035 },
  stock: { notes: [523, 697], spacing: 0.046, length: 0.096, volume: 0.032 },
  money: { notes: [880, 1175, 1568], spacing: 0.05, length: 0.16, volume: 0.038 },
  'money-bundle': { notes: [659, 880, 1175, 1760], spacing: 0.042, length: 0.17, volume: 0.044 },
  checkout: { notes: [784, 1047, 1319], spacing: 0.051, length: 0.13, volume: 0.032 },
  upgrade: { notes: [523, 659, 784, 1047], spacing: 0.059, length: 0.18, volume: 0.033 },
  purchase: { notes: [587, 784], spacing: 0.065, length: 0.13, volume: 0.045 },
  discard: { notes: [294, 220], spacing: 0.065, length: 0.13, volume: 0.045 },
};
// Original 8-bar major-key tune with soft bass on alternate beats.
const MELODY = [
  72, 76, 79, 76, 74, 77, 81, 79, 76, 79, 84, 83, 81, 79, 76, 74, 72, 76, 79, 84, 81, 77, 74, 77,
  79, 76, 74, 71, 72, 76, 72, 0,
];

/** No downloads or continuous oscillators; bounded, cleaned-up Web Audio voices. */
export class AudioManager {
  private context: AudioContext | null = null;
  private effects: GainNode | null = null;
  private music: GainNode | null = null;
  private enabled = true;
  private paused = false;
  private effectsVolume = 0.7;
  private musicVolume = 0.35;
  private musicTimer = 0;
  private note = 0;
  private readonly voices = new Set<OscillatorNode>();
  private readonly lastPlayed = new Map<SoundName, number>();

  unlock(): void {
    if (!this.context) {
      try {
        this.context = new AudioContext();
        this.effects = this.context.createGain();
        this.music = this.context.createGain();
        this.effects.connect(this.context.destination);
        this.music.connect(this.context.destination);
        this.applyVolumes();
      } catch {
        return;
      }
    }
    void this.context.resume().catch(() => undefined);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.applyVolumes();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.musicTimer = 0;
    this.applyVolumes();
  }

  setVolumes(effects: number, music: number): void {
    this.effectsVolume = Number.isFinite(effects) ? Math.max(0, Math.min(1, effects)) : 0;
    this.musicVolume = Number.isFinite(music) ? Math.max(0, Math.min(1, music)) : 0;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    const audible = this.enabled && !this.paused;
    if (this.effects) this.effects.gain.value = audible ? this.effectsVolume : 0;
    if (this.music) this.music.gain.value = audible ? this.musicVolume : 0;
  }

  play(name: SoundName): void {
    if (
      !this.enabled ||
      this.paused ||
      !this.effectsVolume ||
      !this.context ||
      this.context.state !== 'running'
    )
      return;
    const now = this.context.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < 0.1) return;
    this.lastPlayed.set(name, now);
    const { notes, spacing, length, volume } = EFFECTS[name];
    notes.forEach((frequency, index) =>
      this.tone(frequency, index * spacing, length, volume, this.effects),
    );
  }

  update(delta: number): void {
    if (
      !this.enabled ||
      this.paused ||
      !this.musicVolume ||
      !this.context ||
      this.context.state !== 'running' ||
      !Number.isFinite(delta) ||
      delta <= 0
    )
      return;
    this.musicTimer += delta;
    if (this.musicTimer < 300) return;
    // Never schedule a catch-up burst after a suspended frame or tab.
    this.musicTimer %= 300;
    const beat = this.note++ % MELODY.length;
    const midi = MELODY[beat];
    if (midi) this.tone(440 * 2 ** ((midi - 69) / 12), 0, 0.24, 0.025, this.music);
    if (beat % 2 === 0) {
      const bass = [48, 53, 48, 55][Math.floor(beat / 8)];
      this.tone(440 * 2 ** ((bass - 69) / 12), 0, 0.45, 0.035, this.music);
    }
  }

  private tone(
    frequency: number,
    delay: number,
    duration: number,
    volume: number,
    bus: GainNode | null,
  ): void {
    if (!this.context || !bus || this.voices.size >= 20) return;
    const context = this.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(bus);
    this.voices.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      this.voices.delete(oscillator);
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  dispose(): void {
    for (const voice of this.voices) {
      voice.stop();
      voice.disconnect();
    }
    this.voices.clear();
    this.effects?.disconnect();
    this.music?.disconnect();
    void this.context?.close().catch(() => undefined);
    this.context = null;
  }
}
