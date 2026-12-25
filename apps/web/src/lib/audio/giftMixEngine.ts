import type { MelodyDescriptor } from "@littlehello/shared";
import { readAnalyserLevels, readAnalyserRms, WAVEFORM_BARS } from "./analyser.js";
import { MelodySynth } from "./melodySynth.js";

/** Only a real recording can be played — there is no synthetic placeholder voice. */
export type VoiceSource = { kind: "blob"; blob: Blob };

export interface GiftMixOptions {
  melody: MelodyDescriptor;
  /** External song preview URL; falls back to the synthesized melody if it fails. */
  melodyAudioUrl?: string | null | undefined;
  /** False when the sender removed the background melody (voice only). */
  musicEnabled?: boolean;
  /** The real voice recording, or null while it is still loading. */
  voice: VoiceSource | null;
  /** 0..1 */
  voiceVolume: number;
  /** 0..1 */
  musicVolume: number;
  /** Length used before the audio buffer has been decoded (for the timer). */
  durationHintMs?: number;
  /** Seconds of melody-only intro before the voice enters (0 disables). */
  voicePreludeSeconds?: number;
}

export interface MixUiSnapshot {
  playing: boolean;
  ended: boolean;
  currentTimeMs: number;
  durationMs: number;
}

/** Melody-only lead-in before the voice enters on a gift's first play. */
export const MELODY_PRELUDE_SECONDS = 1.2;

const BASE_MUSIC_GAIN = 0.9;
const DUCK_FACTOR = 0.38;
const VOICE_RMS_TO_DUCK = 0.025;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Reads a blob into a fresh ArrayBuffer for decodeAudioData. */
function awaitBytes(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer();
}

/**
 * Plays the voice recording and its background melody together. Placeholder
 * melodies use a Web Audio arpeggiator; external song previews stream through
 * a looping HTMLAudioElement so they start immediately from the user's tap
 * (and don't depend on decoding a 1 MB file first). Music is ducked under the
 * voice using a live AnalyserNode on the voice path. Nothing starts until
 * `play()` is called from an explicit user action.
 */
export class GiftMixEngine {
  private readonly options: GiftMixOptions;
  private voice: VoiceSource | null;
  private context: AudioContext | null = null;
  private voiceBuffer: AudioBuffer | null = null;
  private voiceGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private musicGain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private musicAudio: HTMLAudioElement | null = null;
  private musicAudioFailed = false;
  private synth: MelodySynth | null = null;
  private playing = false;
  private ended = false;
  private offsetSeconds = 0;
  private voiceStartContextTime = 0;
  private voiceVolume: number;
  private musicVolume: number;
  private readonly preludeSeconds: number;
  private skipPrelude = false;
  private ducked = false;
  private frame: number | null = null;
  private destroyed = false;

  constructor(options: GiftMixOptions) {
    this.options = options;
    this.voice = options.voice;
    this.voiceVolume = clamp(options.voiceVolume, 0, 1);
    this.musicVolume = clamp(options.musicVolume, 0, 1);
    this.preludeSeconds = clamp(options.voicePreludeSeconds ?? 0, 0, 3);
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get hasEnded(): boolean {
    return this.ended;
  }

  getDurationMs(): number {
    if (this.voiceBuffer) {
      return Math.round(this.voiceBuffer.duration * 1000);
    }
    return this.options.durationHintMs ?? 0;
  }

  getCurrentTimeMs(): number {
    if (this.ended) {
      return this.getDurationMs();
    }
    if (!this.playing) {
      return Math.round(this.offsetSeconds * 1000);
    }
    const context = this.context;
    if (!context) {
      return Math.round(this.offsetSeconds * 1000);
    }
    // During the melody prelude the voice clock sits at 0:00; the voice enters
    // when the context reaches voiceStartContextTime.
    const elapsed = Math.max(0, context.currentTime - this.voiceStartContextTime);
    return Math.round(Math.min(this.getDurationMs(), (this.offsetSeconds + elapsed) * 1000));
  }

  getSnapshot(): MixUiSnapshot {
    return {
      playing: this.playing,
      ended: this.ended,
      currentTimeMs: this.getCurrentTimeMs(),
      durationMs: this.getDurationMs(),
    };
  }

  getLevels(bars = WAVEFORM_BARS): number[] {
    if (!this.playing || !this.analyser || !this.context) {
      return [];
    }
    // The voice path is silent during the melody prelude; show the still
    // contour until the voice actually begins.
    if (this.context.currentTime < this.voiceStartContextTime) {
      return [];
    }
    return readAnalyserLevels(this.analyser, bars);
  }

  setVolumes(voiceVolume: number, musicVolume: number): void {
    this.voiceVolume = clamp(voiceVolume, 0, 1);
    this.musicVolume = clamp(musicVolume, 0, 1);
    const context = this.context;
    if (!context) {
      return;
    }
    if (this.voiceGain) {
      this.voiceGain.gain.setTargetAtTime(this.voiceVolume, context.currentTime, 0.03);
    }
    this.applyMusicGain();
  }

  /**
   * Unlocks/resumes the AudioContext synchronously inside a user gesture so the
   * real recording can start as soon as it finishes loading (iOS Safari).
   * Never plays any audio by itself and never plays a synthetic placeholder.
   */
  unlock(): void {
    if (this.destroyed) {
      return;
    }
    try {
      const context = this.ensureContext();
      void context.resume().catch(() => undefined);
    } catch {
      // Audio isn't available in this environment; play() reports failures.
    }
  }

  async play(): Promise<void> {
    if (this.destroyed) {
      throw new Error("This player has been closed.");
    }
    if (this.playing) {
      return;
    }
    // Only the real recording is ever played. If it is still loading, stay
    // silent — callers start playback again once the blob arrives.
    if (!this.voice) {
      return;
    }
    // Start/resume the AudioContext and external preview synchronously inside
    // the user gesture, before any async voice decoding. iOS Safari is strict
    // about both Web Audio and HTMLAudioElement playback.
    const context = this.ensureContext();
    const resumePromise = context.resume().catch(() => undefined);
    const musicAudio = this.ensureMusicAudio();
    if (musicAudio) {
      musicAudio.volume = clamp(this.musicVolume * BASE_MUSIC_GAIN, 0, 1);
      this.seekMusicAudio(musicAudio, this.offsetSeconds);
      const playPromise = musicAudio.play();
      if (playPromise) {
        void playPromise.catch(() => {
          if (this.musicAudio === musicAudio) {
            this.handleMusicAudioFailure();
          }
        });
      }
    }

    await this.ensureVoiceBuffer();
    await resumePromise;
    if (this.destroyed) {
      musicAudio?.pause();
      return;
    }

    if (this.ended) {
      this.offsetSeconds = 0;
      this.ended = false;
      this.skipPrelude = false;
    }
    if (this.offsetSeconds >= this.getDurationMs() / 1000 - 0.02) {
      this.offsetSeconds = 0;
      this.skipPrelude = false;
    }

    const startAt = context.currentTime + 0.04;
    // The melody leads for a moment on the first play. Resuming after a pause
    // or replaying after the end does not repeat the intro unexpectedly.
    const prelude = this.offsetSeconds === 0 && !this.skipPrelude ? this.preludeSeconds : 0;
    const voiceStartAt = startAt + prelude;
    const source = context.createBufferSource();
    source.buffer = this.voiceBuffer;
    source.connect(this.voiceGain!);
    source.onended = () => {
      if (this.source === source) {
        this.finish();
      }
    };
    this.source = source;
    this.voiceStartContextTime = voiceStartAt;
    this.skipPrelude = false;
    this.playing = true;

    if (this.voiceGain) {
      this.voiceGain.gain.setValueAtTime(this.voiceVolume, context.currentTime);
    }
    this.ducked = false;
    this.setMusicGainNow(this.musicVolume * BASE_MUSIC_GAIN);

    this.synth = null;
    if (this.options.musicEnabled === false) {
      // Voice-only gift: no background melody source is created.
    } else if (this.musicAudio) {
      // External preview is already streaming through the audio element.
      this.musicAudio.volume = clamp(this.musicVolume * BASE_MUSIC_GAIN, 0, 1);
    } else if (this.musicGain) {
      // Placeholder tones (and external-preview fallback) use the synthesizer.
      this.synth = new MelodySynth(context, this.options.melody, this.musicGain);
      this.synth.start();
    }
    source.start(voiceStartAt, this.offsetSeconds);

    this.startDuckingLoop();
  }

  /**
   * Updates (or clears) the real voice recording. If a recording is already
   * playing, the new buffer is decoded and swapped in seamlessly; a null voice
   * pauses playback rather than ever falling back to synthetic audio.
   */
  setVoice(next: VoiceSource | null): void {
    if (this.destroyed) {
      return;
    }
    const same =
      this.voice === next ||
      (this.voice !== null &&
        next !== null &&
        this.voice.kind === next.kind &&
        this.voice.blob === next.blob);
    if (same) {
      return;
    }
    this.voice = next;
    if (!this.playing) {
      this.voiceBuffer = null;
      return;
    }
    if (!next) {
      this.pause();
      return;
    }
    const context = this.context;
    if (!context) {
      return;
    }
    const expected = next;
    void awaitBytes(next.blob)
      .then((bytes) => context.decodeAudioData(bytes))
      .then((decoded) => {
        if (this.destroyed || !this.playing || this.voice !== expected) {
          return;
        }
        this.replacePlayingVoice(decoded);
      })
      .catch(() => {
        // Keep playing silence instead of substituting any synthetic voice.
      });
  }

  private replacePlayingVoice(buffer: AudioBuffer): void {
    const context = this.context;
    const gain = this.voiceGain;
    if (!context || !gain) {
      return;
    }
    const previous = this.source;
    if (previous) {
      previous.onended = null;
      try {
        previous.stop();
      } catch {
        // already stopped
      }
      try {
        previous.disconnect();
      } catch {
        // already disconnected
      }
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => {
      if (this.source === source) {
        this.finish();
      }
    };
    this.source = source;
    this.voiceBuffer = buffer;
    if (context.currentTime < this.voiceStartContextTime) {
      // The melody prelude is still playing: keep the original voice entry time.
      source.start(this.voiceStartContextTime, 0);
      return;
    }
    const elapsed = Math.max(0, context.currentTime - this.voiceStartContextTime);
    const offset = Math.min(elapsed, Math.max(0, buffer.duration - 0.02));
    source.start(context.currentTime + 0.02, offset);
  }

  pause(): void {
    if (!this.playing) {
      return;
    }
    const elapsedMs = this.getCurrentTimeMs();
    const voiceAlreadyStarted =
      this.context !== null && this.context.currentTime >= this.voiceStartContextTime;
    this.playing = false;
    if (!voiceAlreadyStarted || elapsedMs === 0) {
      // Paused during the melody prelude: resume with the voice straight away.
      this.offsetSeconds = 0;
      this.skipPrelude = true;
    } else {
      this.offsetSeconds = Math.min(elapsedMs / 1000, this.getDurationMs() / 1000);
      this.skipPrelude = false;
    }
    this.stopSourceAndSynth();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.playing = false;
    this.stopSourceAndSynth();
    const musicAudio = this.musicAudio;
    this.musicAudio = null;
    if (musicAudio) {
      musicAudio.pause();
      musicAudio.removeAttribute("src");
      try {
        musicAudio.load();
      } catch {
        // ignore
      }
    }
    const context = this.context;
    this.context = null;
    this.voiceBuffer = null;
    this.analyser = null;
    this.voiceGain = null;
    this.musicGain = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
  }

  private ensureContext(): AudioContext {
    if (this.context) {
      return this.context;
    }
    const context = new AudioContext({ latencyHint: "interactive" });
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    const voiceGain = context.createGain();
    voiceGain.gain.value = this.voiceVolume;
    const musicGain = context.createGain();
    musicGain.gain.value = 0;
    voiceGain.connect(analyser);
    analyser.connect(context.destination);
    musicGain.connect(context.destination);

    this.context = context;
    this.analyser = analyser;
    this.voiceGain = voiceGain;
    this.musicGain = musicGain;
    return context;
  }

  private ensureMusicAudio(): HTMLAudioElement | null {
    if (this.options.musicEnabled === false || this.musicAudioFailed) {
      return null;
    }
    const url = this.options.melodyAudioUrl;
    if (!url || typeof Audio === "undefined") {
      return null;
    }
    if (this.musicAudio) {
      return this.musicAudio;
    }
    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = true;
    audio.addEventListener(
      "error",
      () => {
        if (this.musicAudio === audio) {
          this.handleMusicAudioFailure();
        }
      },
      { once: true },
    );
    audio.src = url;
    this.musicAudio = audio;
    return audio;
  }

  private seekMusicAudio(audio: HTMLAudioElement, offsetSeconds: number): void {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
    const target = offsetSeconds > 0 ? (duration ? offsetSeconds % duration : offsetSeconds) : 0;
    try {
      audio.currentTime = target;
    } catch {
      // Some browsers throw before metadata is available; it starts at 0.
    }
  }

  private handleMusicAudioFailure(): void {
    const audio = this.musicAudio;
    if (!audio) {
      return;
    }
    this.musicAudio = null;
    this.musicAudioFailed = true;
    audio.pause();
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      // ignore
    }
    if (
      this.playing &&
      !this.synth &&
      this.options.musicEnabled !== false &&
      this.context &&
      this.musicGain
    ) {
      this.synth = new MelodySynth(this.context, this.options.melody, this.musicGain);
      this.synth.start();
    }
  }

  private async ensureVoiceBuffer(): Promise<void> {
    if (this.voiceBuffer) {
      return;
    }
    const context = this.context;
    if (!context) {
      throw new Error("Audio is not ready.");
    }
    const voice = this.voice;
    if (!voice) {
      throw new Error("The recording isn’t ready yet.");
    }
    let decoded: AudioBuffer;
    try {
      decoded = await context.decodeAudioData(await awaitBytes(voice.blob));
    } catch {
      throw new Error("We couldn’t play that recording in this browser.");
    }
    this.voiceBuffer = decoded;
  }

  private applyMusicGain(): void {
    const context = this.context;
    const musicGain = this.musicGain;
    if (!context || !musicGain) {
      return;
    }
    if (!this.playing) {
      return;
    }
    const target = this.musicVolume * BASE_MUSIC_GAIN * (this.ducked ? DUCK_FACTOR : 1);
    musicGain.gain.setTargetAtTime(target, context.currentTime, this.ducked ? 0.07 : 0.22);
    if (this.musicAudio) {
      this.musicAudio.volume = clamp(target, 0, 1);
    }
  }

  private setMusicGainNow(value: number): void {
    if (this.musicGain && this.context) {
      this.musicGain.gain.cancelScheduledValues(this.context.currentTime);
      this.musicGain.gain.setValueAtTime(value, this.context.currentTime);
    }
    if (this.musicAudio) {
      this.musicAudio.volume = clamp(value, 0, 1);
    }
  }

  private startDuckingLoop(): void {
    if (this.frame !== null) {
      window.cancelAnimationFrame(this.frame);
    }
    const tick = (): void => {
      if (!this.playing || this.destroyed) {
        this.frame = null;
        return;
      }
      const context = this.context;
      const analyser = this.analyser;
      if (context && analyser) {
        const rms = readAnalyserRms(analyser);
        const shouldDuck = this.voiceVolume > 0.01 && rms > VOICE_RMS_TO_DUCK;
        if (shouldDuck !== this.ducked) {
          this.ducked = shouldDuck;
          this.applyMusicGain();
        }
      }
      this.frame = window.requestAnimationFrame(tick);
    };
    this.frame = window.requestAnimationFrame(tick);
  }

  private stopSourceAndSynth(): void {
    if (this.frame !== null) {
      window.cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    const source = this.source;
    this.source = null;
    if (source) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already stopped
      }
      try {
        source.disconnect();
      } catch {
        // already disconnected
      }
    }
    if (this.musicAudio) {
      this.musicAudio.pause();
    }
    if (this.synth) {
      this.synth.dispose();
      this.synth = null;
    }
  }

  private finish(): void {
    if (!this.playing) {
      return;
    }
    this.playing = false;
    this.ended = true;
    this.offsetSeconds = 0;
    this.skipPrelude = false;
    this.stopSourceAndSynth();
    if (this.musicAudio) {
      try {
        this.musicAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }
}
