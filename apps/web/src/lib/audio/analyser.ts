export const WAVEFORM_BARS = 36;

const MIN_LEVEL = 0.07;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readTimeDomain(analyser: AnalyserNode, samples: Float32Array<ArrayBuffer>): void {
  if (typeof analyser.getFloatTimeDomainData === "function") {
    analyser.getFloatTimeDomainData(samples);
    return;
  }
  // Fallback for older implementations.
  const bytes = new Uint8Array(samples.length);
  analyser.getByteTimeDomainData(bytes);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = ((bytes[index] ?? 128) - 128) / 128;
  }
}

/** Turn the current time-domain buffer into a small, good-looking bar set. */
export function readAnalyserLevels(analyser: AnalyserNode, bars = WAVEFORM_BARS): number[] {
  const samples = new Float32Array(analyser.fftSize);
  readTimeDomain(analyser, samples);
  const chunkSize = Math.max(1, Math.floor(samples.length / bars));
  const levels: number[] = [];

  for (let bar = 0; bar < bars; bar += 1) {
    const start = bar * chunkSize;
    const end = Math.min(samples.length, start + chunkSize);
    let sumSquares = 0;
    let peak = 0;
    let count = 0;
    for (let index = start; index < end; index += 1) {
      const sample = samples[index] ?? 0;
      sumSquares += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
      count += 1;
    }
    const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
    const shaped = Math.pow(rms * 4.2 + peak * 0.55, 0.72);
    levels.push(clamp(shaped, MIN_LEVEL, 1));
  }

  return levels;
}

/** Root-mean-square level, used to trigger ducking under the voice. */
export function readAnalyserRms(analyser: AnalyserNode): number {
  const samples = new Float32Array(analyser.fftSize);
  readTimeDomain(analyser, samples);
  let sumSquares = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index] ?? 0;
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/** A quiet, deterministic resting contour for the still waveform. */
export function restingLevels(bars = WAVEFORM_BARS, seed = 11): number[] {
  return Array.from({ length: bars }, (_, index) => {
    const center = 1 - Math.abs(index - (bars - 1) / 2) / ((bars - 1) / 2 + 3);
    const wave =
      0.5 + 0.24 * Math.sin(index * 0.83 + seed) + 0.16 * Math.sin(index * 0.37 + seed * 2.1);
    return clamp(0.18 + center * 0.5 * wave + 0.14 * wave, 0.14, 0.78);
  });
}
