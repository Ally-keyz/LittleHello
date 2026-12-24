import { useCallback, useEffect, useRef, useState } from "react";
import type { MelodyDescriptor } from "@littlehello/shared";
import { WAVEFORM_BARS } from "../audio/analyser.js";
import {
  GiftMixEngine,
  type MixUiSnapshot,
  type VoiceSource,
} from "../audio/giftMixEngine.js";

export interface UseGiftMixOptions {
  melody: MelodyDescriptor;
  melodyAudioUrl?: string | null | undefined;
  /** False for voice-only gifts (no background melody). */
  musicEnabled?: boolean;
  voice: VoiceSource;
  /** 0..1 */
  voiceVolume: number;
  /** 0..1 */
  musicVolume: number;
  durationHintMs?: number;
  /** Seconds of melody-only lead-in before the voice begins (default 0). */
  voicePreludeSeconds?: number;
}

export interface GiftMixController {
  playing: boolean;
  ended: boolean;
  currentTimeMs: number;
  durationMs: number;
  levels: number[];
  error: string | null;
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => Promise<void>;
}

const IDLE_SNAPSHOT: MixUiSnapshot = {
  playing: false,
  ended: false,
  currentTimeMs: 0,
  durationMs: 0,
};

/**
 * React binding for GiftMixEngine. Playing always starts from an explicit
 * user action; nothing autoplays on mount.
 */
export function useGiftMix({
  melody,
  melodyAudioUrl,
  musicEnabled = true,
  voice,
  voiceVolume,
  musicVolume,
  durationHintMs,
  voicePreludeSeconds = 0,
}: UseGiftMixOptions): GiftMixController {
  const engineRef = useRef<GiftMixEngine | null>(null);
  const volumesRef = useRef({ voiceVolume, musicVolume });
  const [snapshot, setSnapshot] = useState<MixUiSnapshot>({
    ...IDLE_SNAPSHOT,
    durationMs: durationHintMs ?? 0,
  });
  const [levels, setLevels] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const voiceBlob = voice.kind === "blob" ? voice.blob : null;
  const placeholderSeconds = voice.kind === "placeholder" ? (voice.durationSec ?? 11) : null;
  const voiceRef = useRef<VoiceSource>(voice);
  voiceRef.current = voice;

  // Keep the latest volumes available when a new engine is constructed.
  volumesRef.current = { voiceVolume, musicVolume };

  useEffect(() => {
    const engine = new GiftMixEngine({
      melody,
      melodyAudioUrl,
      musicEnabled,
      voice: voiceRef.current,
      voiceVolume: volumesRef.current.voiceVolume,
      musicVolume: volumesRef.current.musicVolume,
      durationHintMs,
      voicePreludeSeconds,
    });
    engineRef.current = engine;
    setSnapshot({ ...IDLE_SNAPSHOT, durationMs: durationHintMs ?? 0 });
    setLevels([]);
    setError(null);

    return () => {
      engine.destroy();
      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
  }, [melody, melodyAudioUrl, musicEnabled, durationHintMs, voicePreludeSeconds]);

  // A late-arriving voice recording (e.g. fetched after PIN verification) is
  // swapped into the running engine instead of rebuilding it, so playback
  // started inside the tap keeps going.
  useEffect(() => {
    const voiceSource: VoiceSource = voiceBlob
      ? { kind: "blob", blob: voiceBlob }
      : { kind: "placeholder", durationSec: placeholderSeconds ?? 11 };
    engineRef.current?.setVoice(voiceSource);
  }, [voiceBlob, placeholderSeconds]);

  useEffect(() => {
    engineRef.current?.setVolumes(voiceVolume, musicVolume);
  }, [voiceVolume, musicVolume]);

  // Poll time + levels only while audio is actually playing.
  useEffect(() => {
    if (!snapshot.playing) {
      return;
    }
    let frame = 0;
    const tick = (): void => {
      const engine = engineRef.current;
      if (!engine) {
        return;
      }
      const next = engine.getSnapshot();
      setSnapshot(next);
      if (next.playing) {
        setLevels(engine.getLevels(WAVEFORM_BARS));
        frame = window.requestAnimationFrame(tick);
      } else {
        setLevels([]);
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [snapshot.playing]);

  const play = useCallback(async (): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    setError(null);
    try {
      await engine.play();
      setSnapshot(engine.getSnapshot());
    } catch (cause) {
      setSnapshot((previous) => ({ ...previous, playing: false }));
      const friendly =
        cause instanceof Error && cause.message.startsWith("We couldn")
          ? cause.message
          : "We couldn’t play this right now. Please try again.";
      setError(friendly);
    }
  }, []);

  const pause = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    engine.pause();
    setSnapshot(engine.getSnapshot());
    setLevels([]);
  }, []);

  const toggle = useCallback(async (): Promise<void> => {
    if (engineRef.current?.isPlaying) {
      pause();
      return;
    }
    await play();
  }, [pause, play]);

  return {
    playing: snapshot.playing,
    ended: snapshot.ended,
    currentTimeMs: snapshot.currentTimeMs,
    durationMs: snapshot.durationMs,
    levels,
    error,
    play,
    pause,
    toggle,
  };
}
