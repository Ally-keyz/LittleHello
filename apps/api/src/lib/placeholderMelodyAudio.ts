import type { MelodyDescriptor, MelodyStyle } from "@littlehello/shared";

interface SynthStyle {
  wave: "sine" | "triangle";
  gain: number;
  attack: number;
  ring: number;
  harmonicRatio: number;
  harmonicLevel: number;
}

// Mirrors the browser's MelodySynth styles so placeholder tones sound the same
// when rendered server-side for the final mix.
const STYLES: Record<MelodyStyle, SynthStyle> = {
  pluck: { wave: "triangle", gain: 0.3, attack: 0.006, ring: 1.0, harmonicRatio: 2, harmonicLevel: 0.14 },
  bell: { wave: "sine", gain: 0.3, attack: 0.004, ring: 2.2, harmonicRatio: 2.01, harmonicLevel: 0.26 },
  glass: { wave: "sine", gain: 0.26, attack: 0.012, ring: 1.7, harmonicRatio: 3.01, harmonicLevel: 0.12 },
  harp: { wave: "triangle", gain: 0.29, attack: 0.008, ring: 1.8, harmonicRatio: 2, harmonicLevel: 0.1 },
  soft: { wave: "sine", gain: 0.27, attack: 0.09, ring: 2.4, harmonicRatio: 2, harmonicLevel: 0.06 },
};

const SAMPLE_RATE = 22_050;

function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function oscillator(wave: "sine" | "triangle", phase: number): number {
  return wave === "sine" ? Math.sin(phase) : (2 / Math.PI) * Math.asin(Math.sin(phase));
}

function addNote(
  target: Float32Array,
  frequency: number,
  startSeconds: number,
  noteSeconds: number,
  style: SynthStyle,
): void {
  const start = Math.round(startSeconds * SAMPLE_RATE);
  const noteSamples = Math.round(noteSeconds * SAMPLE_RATE);
  const end = Math.min(target.length, start + noteSamples);
  if (end <= start) {
    return;
  }
  const attackSamples = Math.max(1, Math.round(style.attack * SAMPLE_RATE));
  const decaySamples = Math.max(1, noteSamples - attackSamples);
  const floorRatio = 0.0001 / style.gain;
  const phaseStep = (2 * Math.PI * frequency) / SAMPLE_RATE;
  const harmonicStep = (2 * Math.PI * frequency * style.harmonicRatio) / SAMPLE_RATE;

  for (let i = start; i < end; i += 1) {
    const n = i - start;
    let envelope: number;
    if (n < attackSamples) {
      envelope = style.gain * (0.0001 + (1 - 0.0001) * (n / attackSamples));
    } else {
      const progress = Math.min(1, (n - attackSamples) / decaySamples);
      envelope = style.gain * floorRatio ** progress;
    }
    const fundamental = oscillator(style.wave, phaseStep * n);
    const harmonic = style.harmonicLevel * Math.sin(harmonicStep * n + 0.02);
    target[i] = (target[i] ?? 0) + envelope * (fundamental + harmonic);
  }
}

/** Renders a placeholder melody bar looped for `durationSeconds` as PCM16 WAV. */
export function synthesizePlaceholderMelody(
  melody: MelodyDescriptor,
  durationSeconds: number,
  sampleRate: number = SAMPLE_RATE,
): Buffer {
  const totalSamples = Math.max(1, Math.ceil(durationSeconds * sampleRate));
  const mix = new Float32Array(totalSamples);
  const style = STYLES[melody.style];
  const step = 60 / melody.bpm / 2;
  const noteLength = Math.max(style.ring, step * 1.4);
  const pattern = melody.pattern;

  if (sampleRate !== SAMPLE_RATE) {
    // The synthesizer is tuned for SAMPLE_RATE; render at the canonical rate.
    return synthesizePlaceholderMelody(melody, durationSeconds, SAMPLE_RATE);
  }

  let stepIndex = 0;
  for (let start = 0; start < durationSeconds; start += step, stepIndex += 1) {
    const offset = pattern[stepIndex % pattern.length] ?? 0;
    addNote(mix, midiToFrequency(melody.rootMidi + offset), start, noteLength, style);
  }

  return encodePcm16Wav(mix, sampleRate);
}

/** Encodes mono float samples (-1..1) as a 16-bit PCM WAV file. */
export function encodePcm16Wav(samples: Float32Array, sampleRate: number): Buffer {
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
}
