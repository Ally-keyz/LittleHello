import { useCallback, useEffect, useRef, useState } from "react";
import { isExternalMelody, isNoMelody, type MelodyOption } from "../melodyCatalog.js";
import { MelodySynth } from "./melodySynth.js";

const AUDITION_MS = 5200;

export interface MelodyAuditionController {
  playingSlug: string | null;
  error: string | null;
  /** Starts a preview (synth loop or 30 s song clip), replacing any current one. */
  play: (option: MelodyOption) => void;
  stop: () => void;
}

/** Short audition used by the melody picker before a melody is selected. */
export function useMelodyAudition(): MelodyAuditionController {
  const contextRef = useRef<AudioContext | null>(null);
  const synthRef = useRef<MelodySynth | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const [playingSlug, setPlayingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clearCurrent = useCallback((): void => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    synthRef.current?.dispose();
    synthRef.current = null;
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
  }, []);

  const stop = useCallback((): void => {
    clearCurrent();
    setPlayingSlug(null);
  }, [clearCurrent]);

  const play = useCallback(
    (option: MelodyOption): void => {
      clearCurrent();
      setError(null);

      if (isNoMelody(option)) {
        setPlayingSlug(null);
        return;
      }

      if (isExternalMelody(option)) {
        if (typeof Audio === "undefined") {
          setError("We couldn’t play that preview in this browser.");
          return;
        }
        const audio = new Audio(option.previewUrl);
        audio.preload = "auto";
        audioRef.current = audio;
        const finish = (): void => {
          if (audioRef.current === audio) {
            audioRef.current = null;
            setPlayingSlug(null);
          }
        };
        audio.addEventListener("ended", finish);
        audio.addEventListener("error", () => {
          finish();
          setError("We couldn’t play that song preview right now. Try another.");
        });
        setPlayingSlug(option.slug);
        void audio.play().catch(() => {
          if (audioRef.current === audio) {
            finish();
            setError("We couldn’t play that song preview right now. Try another.");
          }
        });
        return;
      }

      let context = contextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext({ latencyHint: "interactive" });
        contextRef.current = context;
      }
      void context.resume().catch(() => undefined);

      const synth = new MelodySynth(context, option, context.destination);
      synth.setVolume(0.68);
      synth.start();
      synthRef.current = synth;
      setPlayingSlug(option.slug);

      timeoutRef.current = window.setTimeout(() => {
        synthRef.current?.dispose();
        synthRef.current = null;
        timeoutRef.current = null;
        setPlayingSlug(null);
      }, AUDITION_MS);
    },
    [clearCurrent],
  );

  useEffect(() => {
    return () => {
      clearCurrent();
      const context = contextRef.current;
      if (context && context.state !== "closed") {
        void context.close().catch(() => undefined);
      }
    };
  }, [clearCurrent]);

  return { playingSlug, error, play, stop };
}
