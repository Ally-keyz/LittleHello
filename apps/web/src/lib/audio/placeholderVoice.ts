function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A wordless, murmur-like synthetic voice used only where there is no real
 * recording available (landing sample, demo gift, direct preview links).
 * It is deliberately soft and clearly a placeholder — never a human voice.
 */
export function createPlaceholderVoiceBuffer(context: BaseAudioContext, durationSec = 11): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = context.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const random = mulberry32(20261224);

  const syllableDurations = [0.2, 0.16, 0.27, 0.14, 0.22, 0.18, 0.3, 0.15];
  const gaps = [0.06, 0.05, 0.08, 0.04, 0.07, 0.04, 0.3, 0.09];
  let cursor = 0.35;
  let index = 0;

  while (cursor < durationSec - 0.45) {
    const duration = syllableDurations[index % syllableDurations.length] ?? 0.2;
    const gap = gaps[index % gaps.length] ?? 0.06;
    const f0 = 122 + 20 * Math.sin(index * 1.37) + (random() - 0.5) * 12;
    const startSample = Math.floor(cursor * sampleRate);
    const count = Math.floor(duration * sampleRate);
    const phraseShift = index % 8 < 6 ? 1 : 0.82;

    for (let offset = 0; offset < count; offset += 1) {
      const sampleIndex = startSample + offset;
      if (sampleIndex >= length) {
        break;
      }
      const t = offset / count;
      const time = offset / sampleRate;
      const envelope = Math.pow(Math.sin(Math.PI * t), 1.25) * phraseShift;
      const vibrato = 1 + 0.012 * Math.sin(2 * Math.PI * 5.1 * time + index);
      const phase = 2 * Math.PI * f0 * vibrato * time;
      const sample =
        0.22 * Math.sin(phase) +
        0.11 * Math.sin(2 * phase + 0.3) +
        0.055 * Math.sin(3 * phase + 0.7) +
        0.03 * Math.sin(5 * phase + 1.1);
      data[sampleIndex] = (data[sampleIndex] ?? 0) + sample * envelope * 0.72;
    }

    cursor += duration + gap;
    index += 1;
  }

  return buffer;
}
