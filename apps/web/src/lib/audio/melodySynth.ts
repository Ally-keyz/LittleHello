import type { MelodyDescriptor, MelodyStyle } from "@littlehello/shared";

interface StyleConfig {
  wave: OscillatorType;
  gain: number;
  attack: number;
  /** Seconds a note rings for, regardless of the step length. */
  ring: number;
  harmonicRatio?: number;
  harmonicLevel?: number;
}

const STYLES: Record<MelodyStyle, StyleConfig> = {
  pluck: { wave: "triangle", gain: 0.3, attack: 0.006, ring: 1.0, harmonicRatio: 2, harmonicLevel: 0.14 },
  bell: { wave: "sine", gain: 0.3, attack: 0.004, ring: 2.2, harmonicRatio: 2.01, harmonicLevel: 0.26 },
  glass: { wave: "sine", gain: 0.26, attack: 0.012, ring: 1.7, harmonicRatio: 3.01, harmonicLevel: 0.12 },
  harp: { wave: "triangle", gain: 0.29, attack: 0.008, ring: 1.8, harmonicRatio: 2, harmonicLevel: 0.1 },
  soft: { wave: "sine", gain: 0.27, attack: 0.09, ring: 2.4, harmonicRatio: 2, harmonicLevel: 0.06 },
};

const SCHEDULE_AHEAD_SECONDS = 0.25;
const SCHEDULER_INTERVAL_MS = 80;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * A tiny Web Audio arpeggiator for the clearly-marked placeholder melodies.
 * It loops one bar of eighth notes with a soft, rounded timbre. It creates
 * no files and never loads any third-party music.
 */
export class MelodySynth {
  private readonly context: AudioContext;
  private readonly melody: MelodyDescriptor;
  private readonly output: GainNode;
  private readonly style: StyleConfig;
  private timer: number | null = null;
  private nextStepTime = 0;
  private step = 0;

  constructor(context: AudioContext, melody: MelodyDescriptor, destination: AudioNode) {
    this.context = context;
    this.melody = melody;
    this.style = STYLES[melody.style];
    this.output = context.createGain();
    this.output.gain.value = 1;
    this.output.connect(destination);
  }

  setVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    this.output.gain.setTargetAtTime(clamped, this.context.currentTime, 0.03);
  }

  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.step = 0;
    this.nextStepTime = this.context.currentTime + 0.06;
    const schedule = (): void => {
      const horizon = this.context.currentTime + SCHEDULE_AHEAD_SECONDS;
      const stepDuration = 60 / this.melody.bpm / 2;
      while (this.nextStepTime < horizon) {
        const pattern = this.melody.pattern;
        const offset = pattern[this.step % pattern.length] ?? 0;
        this.playNote(offset, this.nextStepTime, stepDuration);
        this.nextStepTime += stepDuration;
        this.step += 1;
      }
    };
    schedule();
    this.timer = window.setInterval(schedule, SCHEDULER_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  dispose(): void {
    this.stop();
    try {
      this.output.disconnect();
    } catch {
      // already disconnected
    }
  }

  private playNote(semitoneOffset: number, at: number, stepDuration: number): void {
    const { context, style, melody } = this;
    const frequency = midiToFrequency(melody.rootMidi + semitoneOffset);
    const ring = Math.max(style.ring, stepDuration * 1.4);
    const end = at + ring;
    const peak = style.gain;

    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.linearRampToValueAtTime(peak, at + style.attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    envelope.connect(this.output);

    const fundamental = context.createOscillator();
    fundamental.type = style.wave;
    fundamental.frequency.setValueAtTime(frequency, at);
    fundamental.connect(envelope);
    fundamental.start(at);
    fundamental.stop(end + 0.05);

    let harmonic: OscillatorNode | null = null;
    let harmonicGain: GainNode | null = null;
    if (style.harmonicRatio && style.harmonicLevel) {
      harmonic = context.createOscillator();
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(frequency * style.harmonicRatio, at);
      harmonic.detune.setValueAtTime(2, at);
      harmonicGain = context.createGain();
      harmonicGain.gain.value = style.harmonicLevel;
      harmonic.connect(harmonicGain);
      harmonicGain.connect(envelope);
      harmonic.start(at);
      harmonic.stop(end + 0.05);
    }

    fundamental.onended = () => {
      try {
        fundamental.disconnect();
        harmonic?.disconnect();
        harmonicGain?.disconnect();
        envelope.disconnect();
      } catch {
        // nodes may already be torn down
      }
    };
  }
}
