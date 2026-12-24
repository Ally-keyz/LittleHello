import { useRef, type ChangeEvent } from "react";
import { cx } from "../../lib/cx.js";
import { formatClock } from "../../lib/format.js";
import { useRecorder, type RecordedAudio } from "../../lib/useRecorder.js";
import { Button } from "../Button/Button.js";
import { CheckIcon, MicIcon, StopIcon, UploadIcon } from "../Icons.js";
import { Waveform } from "../Waveform/Waveform.js";

export interface RecorderProps {
  /** Maximum recording length in seconds (60 for gifts, 30 for voice replies). */
  maxSeconds: number;
  allowUpload?: boolean;
  compact?: boolean;
  initialAsset?: RecordedAudio | null;
  onAssetChange?: (asset: RecordedAudio | null) => void;
  className?: string;
}

/**
 * Record / upload control used by both the sender's "Say it in your voice"
 * step and the recipient's voice reply panel. States: ready, requesting,
 * recording, recorded, denied, error.
 */
export function Recorder({
  maxSeconds,
  allowUpload = true,
  compact = false,
  initialAsset = null,
  onAssetChange,
  className,
}: RecorderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorder = useRecorder({
    maxDurationSeconds: maxSeconds,
    allowUpload,
    initialAsset,
    onAssetChange,
    bars: compact ? 34 : 36,
  });

  const {
    status,
    errorMessage,
    levels,
    elapsedMs,
    isStopping,
    asset,
    startRecording,
    stopRecording,
    loadFile,
  } = recorder;

  const isRecording = status === "recording";
  const isBusy = status === "requesting" || isStopping;
  const maxMs = maxSeconds * 1000;
  const shownMs =
    status === "recorded" ? (asset?.durationMs ?? elapsedMs) : isRecording ? elapsedMs : 0;

  let statusLabel = "Ready when you are";
  if (isStopping) {
    statusLabel = "Saving your recording…";
  } else if (status === "requesting") {
    statusLabel = "Asking for microphone…";
  } else if (isRecording) {
    statusLabel = "Recording";
  } else if (status === "recorded") {
    statusLabel = "Voice note ready";
  } else if (status === "denied") {
    statusLabel = "Microphone is off";
  } else if (status === "error") {
    statusLabel = "Couldn’t use that audio";
  }

  const openFilePicker = (): void => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void loadFile(file);
    }
  };

  const assetLabel =
    asset?.source === "uploaded" && asset.fileName ? asset.fileName : "Your recorded voice note";

  const showUploadInput = allowUpload;
  const showBlockingProblem = status === "denied" || status === "error";

  return (
    <div className={cx("flex flex-col gap-2.5", className)} aria-busy={isBusy}>
      <div
        className={cx(
          "flex flex-col gap-1.5 rounded-xl border border-border bg-surface-raised",
          compact ? "p-2.5" : "p-3 md:p-3.5",
        )}
      >
        <Waveform
          levels={levels}
          active={isRecording}
          bars={compact ? 34 : 36}
          seed={compact ? 23 : 11}
        />
        <div className="flex min-h-5 items-center justify-between gap-3">
          <span
            className={cx(
              "inline-flex min-w-0 items-center gap-1.5 text-[0.75rem] font-semibold leading-tight",
              isRecording ? "text-ink" : "text-ink-muted",
            )}
            role="status"
            aria-live="polite"
          >
            {isRecording && !isStopping ? (
              <span
                className="inline-block h-2 w-2 shrink-0 animate-recorder-pulse rounded-full bg-accent"
                aria-hidden="true"
              />
            ) : null}
            {statusLabel}
          </span>
          <span
            className={cx(
              "shrink-0 whitespace-nowrap font-mono text-[0.6875rem] font-medium tabular-nums text-ink",
              status === "ready" && "text-ink-muted",
            )}
            aria-hidden="true"
          >
            {formatClock(shownMs)} / {formatClock(maxMs)}
          </span>
        </div>
      </div>

      {showBlockingProblem && errorMessage ? (
        <div
          className="flex flex-col gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-[0.78rem] leading-snug text-danger"
          role="alert"
        >
          <span className="font-semibold">
            {status === "denied" ? "Microphone access is blocked" : "That didn’t work"}
          </span>
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {!showBlockingProblem && errorMessage ? (
        <div
          className="rounded-xl bg-danger-soft px-3 py-2 text-[0.75rem] font-medium leading-snug text-danger"
          role="alert"
        >
          {errorMessage}
        </div>
      ) : null}

      {status === "ready" ? (
        <div className="flex flex-col gap-1.5">
          <Button
            fullWidth
            size={compact ? "md" : "lg"}
            leadingIcon={<MicIcon />}
            onClick={() => void startRecording()}
          >
            Start recording
          </Button>
          {allowUpload ? (
            <Button
              fullWidth
              variant="ghost"
              size="md"
              leadingIcon={<UploadIcon />}
              onClick={openFilePicker}
            >
              Upload audio instead
            </Button>
          ) : null}
        </div>
      ) : null}

      {status === "requesting" ? (
        <Button
          fullWidth
          size={compact ? "md" : "lg"}
          disabled
          leadingIcon={
            <span className="inline-block h-4 w-4 animate-recorder-spin rounded-full border-2 border-current/25 border-t-current" />
          }
        >
          Asking for microphone…
        </Button>
      ) : null}

      {isRecording ? (
        <div className="flex flex-col gap-1.5">
          <Button
            fullWidth
            size={compact ? "md" : "lg"}
            onClick={stopRecording}
            disabled={isStopping}
            leadingIcon={
              isStopping ? (
                <span className="inline-block h-4 w-4 animate-recorder-spin rounded-full border-2 border-current/25 border-t-current" />
              ) : (
                <StopIcon />
              )
            }
          >
            {isStopping ? "Saving…" : "Stop recording"}
          </Button>
          <p className="text-center text-[0.72rem] leading-snug text-ink-muted">
            {isStopping
              ? "One moment while we keep your note."
              : `Stops on its own at ${formatClock(maxMs)}.`}
          </p>
        </div>
      ) : null}

      {status === "recorded" ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[0.75rem] font-semibold leading-tight text-accent-strong [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
            <CheckIcon aria-hidden="true" />
            <span className="truncate">{assetLabel}</span>
          </div>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1 [&>*]:basis-[120px]">
            <Button
              variant="secondary"
              size="md"
              leadingIcon={<MicIcon />}
              onClick={() => void startRecording()}
            >
              Record again
            </Button>
            {allowUpload ? (
              <Button
                variant="ghost"
                size="md"
                leadingIcon={<UploadIcon />}
                onClick={openFilePicker}
              >
                Upload file
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {showBlockingProblem ? (
        <div className="flex flex-col gap-1.5">
          {allowUpload ? (
            <Button
              fullWidth
              variant="secondary"
              size={compact ? "md" : "lg"}
              leadingIcon={<UploadIcon />}
              onClick={openFilePicker}
            >
              Upload a recording
            </Button>
          ) : null}
          <Button
            fullWidth
            variant="ghost"
            size="md"
            leadingIcon={<MicIcon />}
            onClick={() => void startRecording()}
          >
            Try microphone again
          </Button>
        </div>
      ) : null}

      {showUploadInput ? (
        <input
          ref={fileInputRef}
          className="sr-only"
          type="file"
          accept="audio/*,.m4a,.mp3,.wav,.ogg,.oga,.webm,.aac,.mp4,.flac"
          onChange={handleFileChange}
          tabIndex={-1}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
