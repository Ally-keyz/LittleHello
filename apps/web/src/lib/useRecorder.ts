import { useCallback, useEffect, useRef, useState } from "react";
import { LIMITS } from "@littlehello/shared";
import { readAnalyserLevels, WAVEFORM_BARS } from "./audio/analyser.js";
import { formatClock } from "./format.js";

export type RecorderStatus =
  | "ready"
  | "requesting"
  | "recording"
  | "recorded"
  | "denied"
  | "error";

export interface RecordedAudio {
  blob: Blob;
  /** Object URL for the blob. Owned by the recorder/draft until replaced. */
  url: string;
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
  source: "recorded" | "uploaded";
  fileName?: string;
}

export interface UseRecorderOptions {
  maxDurationSeconds: number;
  /** Upload size cap in bytes. Defaults to the shared 10 MB limit. */
  maxBytes?: number;
  bars?: number;
  /** Whether the surrounding UI offers file upload (affects error wording). */
  allowUpload?: boolean;
  /** Restore an asset kept in a parent draft when the component remounts. */
  initialAsset?: RecordedAudio | null;
  onAssetChange?: (asset: RecordedAudio | null) => void;
}

export interface RecorderController {
  status: RecorderStatus;
  errorMessage: string | null;
  levels: number[];
  elapsedMs: number;
  isStopping: boolean;
  asset: RecordedAudio | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  reset: () => void;
  loadFile: (file: File) => Promise<void>;
  clearError: () => void;
}

const MIME_PREFERENCE = [
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
];

function chooseMimeType(): string | null {
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return null;
  }
  for (const mimeType of MIME_PREFERENCE) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }
  return null;
}

function errorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) {
    return String((error as { name?: unknown }).name ?? "");
  }
  return "";
}

function classifyMicrophoneError(
  error: unknown,
  allowUpload: boolean,
): {
  status: "denied" | "error";
  message: string;
} {
  const uploadHint = allowUpload ? " You can also upload a recording instead." : "";
  const name = errorName(error);
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
    return {
      status: "denied",
      message: `Microphone access is off. Open your browser’s site settings or address-bar controls, allow the microphone, then try again.${uploadHint}`,
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      status: "error",
      message: `We couldn’t find a microphone.${uploadHint || " Try again on a device with a microphone."}`,
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      status: "error",
      message: `Your microphone seems to be busy in another app. Close it and try again.${uploadHint}`,
    };
  }
  return {
    status: "error",
    message: `We couldn’t start the microphone. Try again.${uploadHint}`,
  };
}

function readAudioDurationMs(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    let timer = 0;
    let settled = false;

    const cleanup = (): void => {
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
    };

    const finish = (error: Error | null, durationMs?: number): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error) {
        reject(error);
      } else {
        resolve(durationMs ?? 0);
      }
    };

    timer = window.setTimeout(() => {
      finish(new Error("We couldn’t read that audio file. It may be damaged or in an unsupported format."));
    }, 8000);

    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const seconds = audio.duration;
      if (Number.isFinite(seconds) && seconds > 0) {
        finish(null, seconds * 1000);
      } else {
        finish(
          new Error("We couldn’t read the length of that recording. Try exporting it as MP3 or M4A."),
        );
      }
    };
    audio.onerror = () => {
      finish(
        new Error(
          "We couldn’t open that audio file. It may be damaged or in a format this browser can’t read.",
        ),
      );
    };
    audio.src = url;
  });
}

/**
 * Microphone recording, uploaded-file validation, live analyser levels and
 * the ready/requesting/recording/recorded/denied/error state machine.
 * Recording starts only when `startRecording` is called from a user action.
 */
export function useRecorder(options: UseRecorderOptions): RecorderController {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const onAssetChangeRef = useRef(options.onAssetChange);
  useEffect(() => {
    onAssetChangeRef.current = options.onAssetChange;
  }, [options.onAssetChange]);

  const initialAsset = optionsRef.current.initialAsset ?? null;

  const [status, setStatus] = useState<RecorderStatus>(initialAsset ? "recorded" : "ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>([]);
  const [elapsedMs, setElapsedMs] = useState(initialAsset?.durationMs ?? 0);
  const [isStopping, setIsStopping] = useState(false);
  const [asset, setAsset] = useState<RecordedAudio | null>(initialAsset);

  const mountedRef = useRef(true);
  const assetRef = useRef<RecordedAudio | null>(initialAsset);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const stopRequestedRef = useRef(false);
  const discardRef = useRef(false);
  const requestingRef = useRef(false);
  const levelFrameRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  const commitAsset = useCallback((next: RecordedAudio | null): void => {
    const previous = assetRef.current;
    if (previous && previous !== next) {
      URL.revokeObjectURL(previous.url);
    }
    assetRef.current = next;
    setAsset(next);
    onAssetChangeRef.current?.(next);
  }, []);

  const releaseCapture = useCallback((): void => {
    if (levelFrameRef.current !== null) {
      window.cancelAnimationFrame(levelFrameRef.current);
      levelFrameRef.current = null;
    }
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    const context = audioContextRef.current;
    audioContextRef.current = null;
    analyserRef.current = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  }, []);

  const abortCapture = useCallback((): void => {
    discardRef.current = true;
    requestingRef.current = false;
    stopRequestedRef.current = false;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // already stopping
        }
      }
    }
    releaseCapture();
  }, [releaseCapture]);

  const finalizeRecording = useCallback((): void => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    const chunks = chunksRef.current;
    chunksRef.current = [];
    const maxDurationMs = optionsRef.current.maxDurationSeconds * 1000;
    const durationMs = Math.min(
      Math.max(0, performance.now() - startedAtRef.current),
      maxDurationMs,
    );
    const discarded = discardRef.current;
    const mimeType = recorder?.mimeType || chunks[0]?.type || "audio/webm";

    releaseCapture();
    stopRequestedRef.current = false;

    if (!mountedRef.current) {
      return;
    }
    setIsStopping(false);
    if (discarded) {
      return;
    }

    const blob = new Blob(chunks, { type: mimeType });
    if (blob.size === 0) {
      setLevels([]);
      setElapsedMs(0);
      setErrorMessage("That recording came back empty. Please try again.");
      setStatus("error");
      return;
    }
    if (durationMs < LIMITS.recordingSecondsMin * 1000) {
      setLevels([]);
      setElapsedMs(0);
      setErrorMessage("That was very quick — try recording at least a second.");
      setStatus("ready");
      return;
    }

    const url = URL.createObjectURL(blob);
    const nextAsset: RecordedAudio = {
      blob,
      url,
      durationMs: Math.round(durationMs),
      mimeType,
      sizeBytes: blob.size,
      source: "recorded",
    };
    commitAsset(nextAsset);
    setLevels([]);
    setElapsedMs(Math.round(durationMs));
    setErrorMessage(null);
    setStatus("recorded");
  }, [commitAsset, releaseCapture]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortCapture();
    };
  }, [abortCapture]);

  const startRecording = useCallback(async (): Promise<void> => {
    if (requestingRef.current) {
      return;
    }
    const active = recorderRef.current;
    if (active && active.state !== "inactive") {
      return;
    }

    abortCapture();
    requestingRef.current = true;
    commitAsset(null);
    if (mountedRef.current) {
      setErrorMessage(null);
      setElapsedMs(0);
      setLevels([]);
      setIsStopping(false);
      setStatus("requesting");
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      requestingRef.current = false;
      if (mountedRef.current) {
        setStatus("error");
        setErrorMessage(
          optionsRef.current.allowUpload === false
            ? "Recording isn’t available in this browser or connection."
            : "Recording isn’t available in this browser or connection. You can upload a recording instead.",
        );
      }
      return;
    }

    let audioContext: AudioContext | null = null;
    try {
      audioContext = new AudioContext({ latencyHint: "interactive" });
      // Resume inside the user gesture before awaiting permission. iOS Safari
      // needs this to keep the AudioContext unlocked for the live waveform.
      void audioContext.resume().catch(() => undefined);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      if (!mountedRef.current) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        void audioContext.close().catch(() => undefined);
        requestingRef.current = false;
        return;
      }

      const mimeType = chooseMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.55;
      const source = audioContext.createMediaStreamSource(stream);
      const silentSink = audioContext.createGain();
      silentSink.gain.value = 0;
      source.connect(analyser);
      analyser.connect(silentSink);
      silentSink.connect(audioContext.destination);

      streamRef.current = stream;
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;
      stopRequestedRef.current = false;
      startedAtRef.current = performance.now();

      const maxDurationMs = optionsRef.current.maxDurationSeconds * 1000;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onerror = () => {
        abortCapture();
        if (mountedRef.current) {
          setIsStopping(false);
          setLevels([]);
          setElapsedMs(0);
          setErrorMessage("The recording stopped unexpectedly. Please try again.");
          setStatus("error");
        }
      };
      recorder.onstop = () => {
        finalizeRecording();
      };

      recorder.start();
      requestingRef.current = false;
      setStatus("recording");

      tickRef.current = window.setInterval(() => {
        const elapsed = performance.now() - startedAtRef.current;
        setElapsedMs(Math.min(elapsed, maxDurationMs));
        if (elapsed >= maxDurationMs && !stopRequestedRef.current) {
          stopRequestedRef.current = true;
          setIsStopping(true);
          try {
            recorder.stop();
          } catch {
            // onstop/finalize still resolves the UI state
          }
        }
      }, 100);

      const draw = (): void => {
        if (!recorderRef.current) {
          levelFrameRef.current = null;
          return;
        }
        const currentAnalyser = analyserRef.current;
        if (currentAnalyser) {
          setLevels(readAnalyserLevels(currentAnalyser, optionsRef.current.bars ?? WAVEFORM_BARS));
        }
        levelFrameRef.current = window.requestAnimationFrame(draw);
      };
      levelFrameRef.current = window.requestAnimationFrame(draw);
    } catch (error) {
      requestingRef.current = false;
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch(() => undefined);
      }
      if (!mountedRef.current) {
        return;
      }
      const classified = classifyMicrophoneError(error, optionsRef.current.allowUpload !== false);
      setLevels([]);
      setElapsedMs(0);
      setIsStopping(false);
      setStatus(classified.status);
      setErrorMessage(classified.message);
    }
  }, [abortCapture, commitAsset, finalizeRecording]);

  const stopRecording = useCallback((): void => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || stopRequestedRef.current) {
      return;
    }
    stopRequestedRef.current = true;
    setIsStopping(true);
    try {
      recorder.stop();
    } catch {
      stopRequestedRef.current = false;
      setIsStopping(false);
    }
  }, []);

  const reset = useCallback((): void => {
    abortCapture();
    commitAsset(null);
    if (!mountedRef.current) {
      return;
    }
    setStatus("ready");
    setErrorMessage(null);
    setLevels([]);
    setElapsedMs(0);
    setIsStopping(false);
  }, [abortCapture, commitAsset]);

  const clearError = useCallback((): void => {
    setErrorMessage(null);
  }, []);

  const loadFile = useCallback(
    async (file: File): Promise<void> => {
      if (requestingRef.current) {
        return;
      }
      const active = recorderRef.current;
      if (active && active.state !== "inactive") {
        return;
      }

      setErrorMessage(null);

      const maxBytes = optionsRef.current.maxBytes ?? LIMITS.uploadBytesMax;
      const limitMegabytes = Math.max(1, Math.round(maxBytes / (1024 * 1024)));

      const rejectUpload = (message: string): void => {
        if (!mountedRef.current) {
          return;
        }
        setErrorMessage(message);
        if (!assetRef.current) {
          setStatus("error");
        }
      };

      if (file.size === 0) {
        rejectUpload("That file is empty. Choose another recording.");
        return;
      }
      if (file.size > maxBytes) {
        rejectUpload(
          `That file is larger than ${limitMegabytes} MB. Choose a shorter recording, or record your voice instead.`,
        );
        return;
      }

      const type = (file.type || "").toLowerCase();
      const looksLikeAudio =
        type.startsWith("audio/") ||
        (type === "" && /\.(m4a|mp3|wav|ogg|oga|webm|aac|mp4|flac)$/i.test(file.name));
      if (!looksLikeAudio) {
        rejectUpload(
          "That doesn’t look like an audio file. Choose an MP3, M4A, WAV, OGG or WebM recording.",
        );
        return;
      }

      const maxDurationMs = optionsRef.current.maxDurationSeconds * 1000;
      const url = URL.createObjectURL(file);
      try {
        const durationMs = await readAudioDurationMs(url);
        if (!mountedRef.current) {
          URL.revokeObjectURL(url);
          return;
        }
        if (durationMs > maxDurationMs + 400) {
          URL.revokeObjectURL(url);
          rejectUpload(
            `That recording is ${formatClock(durationMs)} — the limit is ${optionsRef.current.maxDurationSeconds} seconds. Choose a shorter clip.`,
          );
          return;
        }
        if (durationMs < LIMITS.recordingSecondsMin * 1000) {
          URL.revokeObjectURL(url);
          rejectUpload("That recording is very short. Choose one that is at least a second long.");
          return;
        }
        if (requestingRef.current || recorderRef.current) {
          URL.revokeObjectURL(url);
          return;
        }

        const nextAsset: RecordedAudio = {
          blob: file,
          url,
          durationMs: Math.round(durationMs),
          mimeType: type || "audio/mpeg",
          sizeBytes: file.size,
          source: "uploaded",
          fileName: file.name,
        };
        commitAsset(nextAsset);
        setElapsedMs(Math.round(durationMs));
        setLevels([]);
        setErrorMessage(null);
        setIsStopping(false);
        setStatus("recorded");
      } catch (error) {
        URL.revokeObjectURL(url);
        rejectUpload(
          error instanceof Error
            ? error.message
            : "We couldn’t read that audio file. Try another one.",
        );
      }
    },
    [commitAsset],
  );

  return {
    status,
    errorMessage,
    levels,
    elapsedMs,
    isStopping,
    asset,
    startRecording,
    stopRecording,
    reset,
    loadFile,
    clearError,
  };
}
