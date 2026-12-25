import { useMemo, useState } from "react";
import {
  OCCASION_META,
  PLAN_NAMES,
  PLACEHOLDER_MELODIES,
  REACTIONS,
} from "@littlehello/shared";
import { Button } from "../Button/Button.js";
import { GiftCard } from "../GiftCard/GiftCard.js";
import {
  CheckIcon,
  ClockIcon,
  LockIcon,
  MessageIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  TrashIcon,
} from "../Icons.js";
import { ScreenLayout } from "../ScreenLayout/ScreenLayout.js";
import { Waveform } from "../Waveform/Waveform.js";
import { Wordmark } from "../Wordmark/Wordmark.js";
import { deleteManagedGift, loadReplyAudio, sendManagementEmail } from "../../lib/api.js";
import { MELODY_PRELUDE_SECONDS, type VoiceSource } from "../../lib/audio/giftMixEngine.js";
import { loadSampleVoice } from "../../lib/audio/sampleVoice.js";
import { useGiftMix } from "../../lib/audio/useGiftMix.js";
import { cx } from "../../lib/cx.js";
import { formatClock, formatDate, formatDateTime } from "../../lib/format.js";
import { resolveGiftMelody } from "../../lib/melodyCatalog.js";
import type { Gift, Reply } from "../../lib/models.js";
import { useAudioBlob } from "../../lib/useAudioBlob.js";
import { DeletedMoment } from "./DeletedMoment.js";

const DEFAULT_VOICE_MS = 11_000;

const INLINE_ERROR =
  "rounded-xl bg-danger-soft px-3 py-2 text-[0.75rem] font-medium leading-snug text-danger";
const SECTION_TITLE =
  "font-display text-[1.05rem] font-semibold leading-tight tracking-[-0.03em] text-ink outline-none md:text-[1.45rem] lg:text-[1.65rem]";

export interface ManageGiftViewProps {
  initialGift: Gift;
  initialReplies: Reply[];
  manageToken: string;
  /** The real recording/mix blob, or null if it could not be loaded. */
  voice: VoiceSource | null;
  isDemo: boolean;
  /** Defined in live API mode: whether the realtime socket is connected. */
  liveConnected?: boolean;
  /** True when `voice` is a server-rendered final mix (prelude + ducking baked in). */
  premixed?: boolean;
}

/**
 * The sender's management view: status, PIN, replies, gift player, email
 * recovery and permanent deletion. Replies are free and visible on every
 * plan for now.
 */
export function ManageGiftView({
  initialGift,
  initialReplies,
  manageToken,
  voice,
  isDemo,
  liveConnected,
  premixed = false,
}: ManageGiftViewProps) {
  const gift = initialGift;
  const replies = initialReplies;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ kind: "sent" | "error"; message: string } | null>(
    null,
  );

  const occasionLabel = OCCASION_META[gift.occasion].label;

  const { melody, audioUrl: melodyAudioUrl, musicEnabled } = useMemo(
    () =>
      resolveGiftMelody({
        melodySlug: initialGift.melodySlug,
        melodyExternal: initialGift.melodyExternal,
      }),
    [initialGift.melodySlug, initialGift.melodyExternal],
  );

  const mix = useGiftMix({
    melody,
    melodyAudioUrl,
    musicEnabled: premixed ? false : musicEnabled,
    voice,
    voiceVolume: premixed ? 1 : gift.voiceVolume,
    musicVolume: premixed ? 0 : gift.musicVolume,
    durationHintMs:
      (gift.voiceDurationMs ?? DEFAULT_VOICE_MS) + (premixed ? 1200 : 0),
    voicePreludeSeconds: premixed ? 0 : MELODY_PRELUDE_SECONDS,
  });
  const hasVoice = voice !== null;

  const openDelete = (): void => {
    setDeleteOpen(true);
    setDeleteError(null);
    window.requestAnimationFrame(() => {
      document.getElementById("delete-heading")?.focus({ preventScroll: true });
    });
  };

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true);
    setDeleteError(null);
    try {
      if (!isDemo) {
        await deleteManagedGift(
          manageToken,
          gift.id,
          replies.map((reply) => reply.id),
        );
      }
      setDeleted(true);
    } catch {
      setDeleteError("We couldn’t delete this moment just now. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const resendEmail = async (): Promise<void> => {
    setEmailSending(true);
    setEmailStatus(null);
    try {
      const result = await sendManagementEmail(manageToken);
      setEmailStatus({
        kind: "sent",
        message: `Sent to ${result.sentTo || gift.senderEmail}.`,
      });
    } catch {
      setEmailStatus({
        kind: "error",
        message: "We couldn’t send the email right now. Please try again.",
      });
    } finally {
      setEmailSending(false);
    }
  };

  if (deleted) {
    return <DeletedMoment occasion={gift.occasion} />;
  }

  const opened = gift.firstOpenedAt !== null;

  return (
    <ScreenLayout
      id="main-content"
      theme={gift.occasion}
      header={
        <div className="flex min-h-8 items-center justify-between gap-3">
          <Wordmark />
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface-raised px-2.5 py-1 font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.06em] text-ink-muted [&_svg]:shrink-0 [&_svg]:text-accent"
            title={
              liveConnected === undefined
                ? undefined
                : liveConnected
                  ? "Live updates on"
                  : "Reconnecting to live updates"
            }
          >
            <LockIcon size={13} aria-hidden="true" />
            Private link
            {liveConnected === undefined ? null : (
              <span
                className={cx(
                  "h-1.5 w-1.5 rounded-full",
                  liveConnected ? "bg-success" : "bg-ink-muted/50",
                )}
                aria-hidden="true"
              />
            )}
          </span>
        </div>
      }
    >
      {liveConnected === undefined ? null : (
        <span className="sr-only" role="status" aria-live="polite">
          {liveConnected ? "Live updates on" : "Reconnecting to live updates"}
        </span>
      )}
      <div className="flex w-full flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(320px,0.88fr)] lg:items-start lg:gap-x-10 lg:gap-y-4">
        <div className="flex max-w-[720px] flex-col gap-0.5 lg:col-span-2">
          <h1 className="text-[clamp(1.45rem,6.2vw,1.8rem)] font-bold leading-none tracking-[-0.04em] text-ink [overflow-wrap:anywhere] md:text-[clamp(2.2rem,3.6vw,3rem)]">
            For {gift.recipientName}
          </h1>
          <p className="text-[0.78rem] leading-snug text-ink-muted md:text-sm">
            From {gift.senderName} · {occasionLabel}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center whitespace-nowrap rounded-xl bg-accent-soft px-2.5 py-1 font-mono text-[0.5625rem] font-medium leading-none text-accent-strong md:text-[0.625rem]">
              {gift.plan === "FULL_MOMENT" ? PLAN_NAMES.FULL_MOMENT : "Free plan"}
            </span>
            <span className="inline-flex items-center whitespace-nowrap rounded-xl border border-border bg-surface px-2.5 py-1 font-mono text-[0.5625rem] font-medium leading-none text-ink md:text-[0.625rem]">
              {gift.pin ? `PIN ${gift.pin}` : "No PIN"}
            </span>
            <span className="text-[0.7rem] leading-snug text-ink-muted md:text-[0.75rem]">
              Kept until {formatDate(gift.expiresAt)}
            </span>
            {!isDemo ? (
              <Button
                variant="secondary"
                size="md"
                leadingIcon={<MessageIcon />}
                onClick={() => void resendEmail()}
                disabled={emailSending}
              >
                {emailSending ? "Sending…" : "Email me the link again"}
              </Button>
            ) : null}
          </div>
          {emailStatus ? (
            <p
              className={emailStatus.kind === "error" ? INLINE_ERROR : "text-[0.72rem] font-medium leading-snug text-ink-muted"}
              role={emailStatus.kind === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {emailStatus.message}
            </p>
          ) : null}
        </div>

        <section
          className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2 md:gap-3 md:p-4 lg:col-start-2 lg:row-start-3"
          aria-labelledby="status-heading"
        >
          <span
            className={cx(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl md:h-10 md:w-10",
              opened ? "bg-success-soft text-success" : "bg-surface-soft text-ink-muted",
            )}
            aria-hidden="true"
          >
            {opened ? <CheckIcon size={16} /> : <ClockIcon size={16} />}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2
              id="status-heading"
              className="font-display text-[0.85rem] font-semibold leading-tight tracking-[-0.025em] text-ink md:text-[1rem]"
            >
              {opened ? "Opened" : "Not opened yet"}
            </h2>
            <p className="text-[0.66rem] leading-snug text-ink-muted md:text-[0.75rem]">
              {opened && gift.firstOpenedAt
                ? `${formatDateTime(gift.firstOpenedAt)}${
                    gift.openCount > 1 ? ` · opened ${gift.openCount} times` : ""
                  }`
                : `You’ll see it here the moment ${gift.recipientName} taps the envelope.`}
            </p>
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col gap-1.5 lg:col-start-1 lg:row-span-3 lg:row-start-3"
          aria-labelledby="replies-heading"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="replies-heading" className={SECTION_TITLE} tabIndex={-1}>
              Replies
            </h2>
            {replies.length > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-xl bg-accent-soft px-2 font-mono text-[0.5625rem] font-medium tabular-nums leading-none text-accent-strong md:h-6 md:min-w-6 md:text-[0.625rem]">
                {replies.length}
              </span>
            ) : null}
          </div>

          {replies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface-raised px-3 py-3 text-[0.75rem] leading-snug text-ink-muted md:px-4 md:py-4 md:text-[0.8rem]">
              No replies yet. When {gift.recipientName} replies or reacts, it will appear here.
            </div>
          ) : (
            <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0 lg:flex lg:flex-col lg:gap-2.5">
              {replies.map((reply) => (
                <ReplyItem
                  key={reply.id}
                  reply={reply}
                  isDemo={isDemo}
                  manageToken={manageToken}
                />
              ))}
            </ul>
          )}
        </section>

        <section
          className="flex min-w-0 flex-col gap-1.5 lg:col-start-2 lg:row-start-4"
          aria-labelledby="sent-heading"
        >
          <h2 id="sent-heading" className={SECTION_TITLE}>
            The moment you sent
          </h2>
          <GiftCard
            compact
            dedication={gift.dedication}
            playing={mix.playing}
            ended={mix.ended}
            currentTimeMs={mix.currentTimeMs}
            durationMs={mix.durationMs}
            levels={mix.levels}
            onToggle={() => {
              if (hasVoice) {
                void mix.toggle();
              }
            }}
            error={mix.error ?? (hasVoice ? null : "This recording couldn’t be loaded.")}
          />
        </section>

        <section
          className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-2.5 md:gap-2 md:p-4 lg:col-start-2 lg:row-start-5"
          aria-labelledby="danger-heading"
        >
          <h2
            id="danger-heading"
            className="font-display text-[0.85rem] font-semibold leading-tight tracking-[-0.02em] text-ink md:text-[1rem]"
          >
            Delete this moment
          </h2>
          <p className="text-[0.66rem] leading-snug text-ink-muted md:text-[0.75rem]">
            This removes the gift, its audio and every reply for good. Anyone with the gift link will
            no longer be able to open it.
          </p>
          {deleteOpen ? (
            <div className="mt-0.5 flex flex-col gap-2.5 rounded-xl border border-danger/25 bg-danger-soft p-3">
              <h3
                id="delete-heading"
                className="font-display text-[1.2rem] font-semibold leading-tight tracking-[-0.03em] text-danger outline-none"
                tabIndex={-1}
              >
                Delete for good?
              </h3>
              <p className="text-[0.75rem] leading-snug text-[#8f1f15]">
                This can’t be undone. {isDemo ? "This is the demo gift, so the sample link will still be here for review." : "The gift link will stop working immediately."}
              </p>
              {deleteError ? (
                <p className={INLINE_ERROR} role="alert">
                  {deleteError}
                </p>
              ) : null}
              <div className="flex flex-col gap-2">
                <Button
                  variant="dangerSolid"
                  fullWidth
                  onClick={() => void confirmDelete()}
                  disabled={deleting}
                >
                  {deleting ? "Deleting…" : "Yes, delete forever"}
                </Button>
                <Button
                  variant="ghost"
                  size="md"
                  fullWidth
                  onClick={() => setDeleteOpen(false)}
                  disabled={deleting}
                >
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="danger"
              size="md"
              fullWidth
              leadingIcon={<TrashIcon />}
              onClick={openDelete}
            >
              Delete this moment
            </Button>
          )}
        </section>
      </div>
    </ScreenLayout>
  );
}

function ReplyItem({
  reply,
  isDemo,
  manageToken,
}: {
  reply: Reply;
  isDemo: boolean;
  manageToken: string;
}) {
  const kindLabel = reply.kind === "TEXT" ? "Note" : reply.kind === "REACTION" ? "Reaction" : "Voice note";
  const reactionLabel =
    reply.kind === "REACTION"
      ? (REACTIONS.find((item) => item.emoji === reply.emoji)?.label ?? "Reaction")
      : "Reaction";

  return (
    <li
      className={cx(
        "flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-1.5 md:gap-2.5 md:p-4",
        reply.kind === "VOICE" && "col-span-2",
      )}
    >
      <div className="flex items-center gap-2 md:gap-2.5">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[0.85rem] leading-none text-accent-strong [&_svg]:h-3.5 [&_svg]:w-3.5 md:h-9 md:w-9 md:text-[1rem] md:[&_svg]:h-4 md:[&_svg]:w-4"
          aria-hidden="true"
        >
          {reply.kind === "REACTION" ? (
            reply.emoji
          ) : reply.kind === "VOICE" ? (
            <MicIcon />
          ) : (
            <MessageIcon />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[0.7rem] font-semibold leading-tight text-ink md:text-[0.78rem]">
            {kindLabel}
          </span>
          <span className="font-mono text-[0.5rem] font-medium leading-snug tracking-[0.02em] text-ink-muted md:text-[0.5625rem]">
            {formatDateTime(reply.createdAt)}
          </span>
        </div>
      </div>

      {reply.kind === "TEXT" ? (
        <p className="font-display text-[0.85rem] font-medium leading-tight tracking-[-0.02em] text-ink [overflow-wrap:anywhere] md:text-[1.3rem] md:leading-snug">
          {reply.text}
        </p>
      ) : null}

      {reply.kind === "REACTION" ? (
        <div className="flex items-center gap-1.5 md:gap-2.5">
          <span className="font-emoji text-[1.15rem] leading-none md:text-[1.6rem]" aria-hidden="true">
            {reply.emoji}
          </span>
          <span className="font-display text-[0.78rem] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[1.05rem]">
            Reacted with {reactionLabel.toLowerCase()}
          </span>
        </div>
      ) : null}

      {reply.kind === "VOICE" ? (
        <VoiceReply reply={reply} isDemo={isDemo} manageToken={manageToken} />
      ) : null}
    </li>
  );
}

function VoiceReply({
  reply,
  isDemo,
  manageToken,
}: {
  reply: Reply;
  isDemo: boolean;
  manageToken: string;
}) {
  const audio = useAudioBlob(reply.id, async (replyId) => {
    const stored = await loadReplyAudio(replyId, { isDemo, manageToken });
    if (stored) {
      return stored;
    }
    // Built-in demo voice replies have no stored audio: play the bundled real
    // sample clip. Missing real replies are reported as unavailable instead
    // of ever playing a synthetic dummy voice.
    return isDemo ? loadSampleVoice() : null;
  });

  if (audio.loading) {
    return (
      <div className="flex flex-col gap-1.5 md:gap-2" aria-busy="true">
        <Waveform active={false} bars={28} seed={21} dense />
        <div className="flex items-center gap-2.5 text-[0.7rem] text-ink-muted md:text-[0.75rem]" role="status">
          Loading voice reply…
        </div>
      </div>
    );
  }

  if (!audio.blob) {
    return (
      <div className="flex flex-col gap-1.5 md:gap-2">
        <Waveform active={false} bars={28} seed={21} dense />
        <p className="text-[0.7rem] leading-snug text-ink-muted md:text-[0.75rem]">
          This voice reply couldn’t be loaded.
        </p>
      </div>
    );
  }

  return <VoiceReplyPlayer reply={reply} voice={{ kind: "blob", blob: audio.blob }} />;
}

function VoiceReplyPlayer({ reply, voice }: { reply: Reply; voice: VoiceSource }) {
  const melody = useMemo(() => {
    const fallback = PLACEHOLDER_MELODIES[0];
    if (!fallback) {
      throw new Error("The placeholder melody catalogue is empty.");
    }
    return fallback;
  }, []);

  // musicVolume is 0, so only the reply voice is heard (with the same engine
  // and analyser-driven waveform used elsewhere).
  const mix = useGiftMix({
    melody,
    voice,
    voiceVolume: 1,
    musicVolume: 0,
    durationHintMs: reply.audioDurationMs ?? 9000,
  });

  const visibleLabel = mix.playing ? "Pause" : mix.ended ? "Play again" : "Play reply";
  const accessibleLabel = mix.playing
    ? "Pause voice reply"
    : mix.ended
      ? "Play voice reply again"
      : "Play voice reply";

  return (
    <div className="flex flex-col gap-1.5 md:gap-2">
      <Waveform
        className="text-accent-fill"
        levels={mix.levels}
        active={mix.playing}
        bars={28}
        seed={21}
        dense
      />
      <div className="flex items-center justify-between gap-2 md:gap-3">
        <Button
          variant="secondary"
          size="md"
          leadingIcon={mix.playing ? <PauseIcon /> : mix.ended ? <ReplayIcon /> : <PlayIcon />}
          onClick={() => void mix.toggle()}
          aria-label={accessibleLabel}
        >
          {visibleLabel}
        </Button>
        <span
          className="shrink-0 whitespace-nowrap font-mono text-[0.5rem] font-medium text-ink-muted md:text-[0.625rem]"
          aria-hidden="true"
        >
          {formatClock(mix.currentTimeMs)} / {formatClock(mix.durationMs)}
        </span>
      </div>
      {mix.error ? (
        <p className={INLINE_ERROR} role="alert">
          {mix.error}
        </p>
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">
        {mix.playing ? "Playing voice reply" : mix.ended ? "Voice reply finished" : "Voice reply ready"}
      </span>
    </div>
  );
}
