import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useReducedMotion } from "motion/react";
import {
  LIMITS,
  REACTIONS,
  replyTextSchema,
  type Plan,
  type ReactionEmoji,
} from "@littlehello/shared";
import { createReplyForGift, deleteReplyForGift } from "../../lib/api.js";
import { cx } from "../../lib/cx.js";
import type { MockReply } from "../../lib/mock/types.js";
import type { RecordedAudio } from "../../lib/useRecorder.js";
import { Button } from "../Button/Button.js";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  TrashIcon,
} from "../Icons.js";
import { PaperPlaneFold } from "../PaperPlaneFold/PaperPlaneFold.js";
import { Recorder } from "../Recorder/Recorder.js";

export type ReplyMode = "VOICE" | "TEXT" | "REACTION";

export interface ReplyPanelProps {
  giftId: string;
  senderName: string;
  /** PIN the recipient entered, required by the API for real gifts. */
  recipientPin?: string;
  /** Kept for future payment gating; replies are free for everyone for now. */
  plan?: Plan;
  initialMode: ReplyMode;
  onClose: () => void;
  onSent?: (reply: MockReply) => void;
}

const MODES: Array<{ id: ReplyMode; label: string }> = [
  { id: "VOICE", label: "Voice" },
  { id: "TEXT", label: "Note" },
  { id: "REACTION", label: "Reaction" },
];

const ERROR_CLASS =
  "rounded-xl bg-danger-soft px-2.5 py-2 text-[0.75rem] font-medium leading-snug text-danger";

/**
 * Inline reply composer: voice note, text note or emoji reaction. Consent
 * (who receives it, and that Free gifts need an upgrade) is always visible
 * before sending. Sending folds the reply into a paper plane for one second.
 */
export function ReplyPanel({
  giftId,
  senderName,
  recipientPin,
  initialMode,
  onClose,
  onSent,
}: ReplyPanelProps) {
  const reactId = useId();
  const headingId = `${reactId}-heading`;
  const textId = `${reactId}-note`;
  const textErrorId = `${reactId}-note-error`;
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const reduceMotion = useReducedMotion() ?? false;

  const [mode, setMode] = useState<ReplyMode>(initialMode);
  const [voiceAsset, setVoiceAsset] = useState<RecordedAudio | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [reaction, setReaction] = useState<ReactionEmoji | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentReply, setSentReply] = useState<MockReply | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const selectMode = (next: ReplyMode): void => {
    if (sending) {
      return;
    }
    setMode(next);
    setSendError(null);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    const currentIndex = MODES.findIndex((item) => item.id === mode);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % MODES.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + MODES.length) % MODES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = MODES.length - 1;
    }
    const next = MODES[nextIndex];
    if (next) {
      selectMode(next.id);
      // Inactive tabs are tabIndex -1 but still programmatically focusable, so
      // focus can move immediately without waiting for the next render.
      document.getElementById(`${reactId}-tab-${next.id}`)?.focus();
    }
  };

  const sendVoice = async (): Promise<void> => {
    if (!voiceAsset) {
      setSendError("Record a voice reply first.");
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const reply = await createReplyForGift({
        giftId,
        pin: recipientPin,
        kind: "VOICE",
        audio: {
          blob: voiceAsset.blob,
          mimeType: voiceAsset.mimeType,
          fileName: voiceAsset.fileName,
        },
        audioDurationMs: voiceAsset.durationMs,
      });
      await new Promise((resolve) => window.setTimeout(resolve, reduceMotion ? 200 : 1000));
      setSentReply(reply);
      onSent?.(reply);
    } catch {
      setSendError("We couldn’t send that voice reply. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const sendNote = async (): Promise<void> => {
    const parsed = replyTextSchema.safeParse(noteText);
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message ?? "Write a few words first.");
      return;
    }
    setNoteError(null);
    setSending(true);
    setSendError(null);
    try {
      const reply = await createReplyForGift({
        giftId,
        pin: recipientPin,
        kind: "TEXT",
        text: parsed.data,
      });
      await new Promise((resolve) => window.setTimeout(resolve, reduceMotion ? 200 : 1000));
      setSentReply(reply);
      onSent?.(reply);
    } catch {
      setSendError("We couldn’t send that note. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const sendReaction = async (): Promise<void> => {
    if (!reaction) {
      setSendError("Choose a reaction first.");
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const reply = await createReplyForGift({
        giftId,
        pin: recipientPin,
        kind: "REACTION",
        emoji: reaction,
      });
      await new Promise((resolve) => window.setTimeout(resolve, reduceMotion ? 200 : 1000));
      setSentReply(reply);
      onSent?.(reply);
    } catch {
      setSendError("We couldn’t send that reaction. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!sentReply || sending) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReplyForGift(giftId, sentReply.id, sentReply.deleteToken);
      setDeleted(true);
    } catch {
      setDeleteError("We couldn’t delete that reply. Please try again.");
    } finally {
      setDeleting(false);
    }
  }, [giftId, sentReply, sending]);

  const body = (() => {
    if (sending) {
      return (
        <div
          className="flex min-h-[190px] flex-col items-center justify-center gap-2 text-center"
          role="status"
          aria-live="polite"
        >
          <PaperPlaneFold />
          <span className="text-[0.8125rem] font-medium text-ink-muted">Sending your reply…</span>
        </div>
      );
    }

    if (deleted) {
      return (
        <div
          className="flex flex-col items-center gap-2 px-1 py-1 text-center"
          role="status"
          aria-live="polite"
        >
          <span className="font-display text-[1.25rem] font-semibold leading-tight tracking-[-0.035em] text-ink">
            Your reply was deleted.
          </span>
          <span className="text-[0.8125rem] leading-snug text-ink-muted">
            It’s gone from {senderName}’s gift.
          </span>
          <div className="mt-1.5 flex w-full flex-col gap-2">
            <Button variant="secondary" size="md" fullWidth onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      );
    }

    if (sentReply) {
      return (
        <div
          className="flex flex-col items-center gap-2 px-1 py-1 text-center"
          role="status"
          aria-live="polite"
        >
          <PaperPlaneFold still />
          <span className="font-display text-[1.25rem] font-semibold leading-tight tracking-[-0.035em] text-ink">
            Your reply is on its way.
          </span>
          <span className="max-w-[29ch] text-[0.8125rem] leading-snug text-ink-muted">
            {senderName} can open it from their private link.
          </span>
          {deleteError ? (
            <span className={ERROR_CLASS} role="alert">
              {deleteError}
            </span>
          ) : null}
          <div className="mt-1.5 flex w-full flex-col gap-2">
            <Button
              variant="secondary"
              size="md"
              fullWidth
              leadingIcon={<TrashIcon />}
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete my reply"}
            </Button>
            <Button variant="ghost" size="md" fullWidth onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      );
    }

    return (
      <>
        {sendError ? (
          <p className={ERROR_CLASS} role="alert">
            {sendError}
          </p>
        ) : null}

        <div
          className="flex flex-col gap-3 outline-none"
          role="tabpanel"
          id={`${reactId}-panel-${mode}`}
          aria-labelledby={`${reactId}-tab-${mode}`}
        >
          {mode === "VOICE" ? (
            <>
              <Recorder
                maxSeconds={LIMITS.replySecondsMax}
                allowUpload={false}
                compact
                initialAsset={voiceAsset}
                onAssetChange={(asset) => setVoiceAsset(asset)}
              />
              <Button
                fullWidth
                leadingIcon={<ArrowRightIcon />}
                onClick={() => void sendVoice()}
                disabled={!voiceAsset || sending}
              >
                Send voice reply
              </Button>
            </>
          ) : null}

          {mode === "TEXT" ? (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <label
                    className="text-[0.8125rem] font-semibold leading-tight text-ink"
                    htmlFor={textId}
                  >
                    Your note
                  </label>
                  <span
                    className="font-mono text-[0.625rem] font-medium tabular-nums text-ink-muted"
                    aria-hidden="true"
                  >
                    {noteText.length} / {LIMITS.replyTextMax}
                  </span>
                </div>
                <textarea
                  id={textId}
                  className="min-h-[92px] w-full resize-y rounded-xl border-[1.5px] border-border-strong bg-surface px-3 py-2.5 text-sm leading-snug text-ink transition-colors placeholder:text-ink-muted/85 focus:border-accent aria-[invalid=true]:border-danger"
                  rows={4}
                  maxLength={LIMITS.replyTextMax}
                  placeholder="Write a few words…"
                  value={noteText}
                  onChange={(event) => {
                    setNoteText(event.currentTarget.value);
                    if (noteError) {
                      setNoteError(null);
                    }
                  }}
                  aria-invalid={noteError ? "true" : undefined}
                  aria-describedby={noteError ? textErrorId : undefined}
                />
                {noteError ? (
                  <p id={textErrorId} className={ERROR_CLASS} role="alert">
                    {noteError}
                  </p>
                ) : null}
              </div>
              <Button
                fullWidth
                leadingIcon={<ArrowRightIcon />}
                onClick={() => void sendNote()}
                disabled={sending || noteText.trim().length === 0}
              >
                Send note
              </Button>
            </>
          ) : null}

          {mode === "REACTION" ? (
            <>
              <div
                className="grid grid-cols-5 gap-1.5 rounded-xl border border-border bg-surface-raised p-1.5 min-[390px]:grid-cols-6 sm:grid-cols-8"
                role="group"
                aria-label="Choose a reaction"
              >
                {REACTIONS.map((item) => {
                  const selected = reaction === item.emoji;
                  return (
                    <button
                      key={item.emoji}
                      type="button"
                      className={cx(
                        "inline-flex aspect-square min-h-11 min-w-11 items-center justify-center rounded-xl border-[1.5px] border-transparent bg-surface p-0 text-center transition-[background-color,border-color,transform] hover:border-accent hover:bg-accent-soft active:scale-[0.96]",
                        selected && "border-accent-fill bg-accent-soft",
                      )}
                      aria-pressed={selected}
                      aria-label={item.label}
                      title={item.label}
                      onClick={() => setReaction(item.emoji)}
                    >
                      <span className="font-emoji text-[1.35rem] leading-none" aria-hidden="true">
                        {item.emoji}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="min-h-4 text-center font-mono text-[0.625rem] font-medium leading-none text-ink-muted">
                {reaction
                  ? `Selected: ${REACTIONS.find((item) => item.emoji === reaction)?.label ?? "Reaction"}`
                  : "Tap an emoji to choose it"}
              </p>
              <Button
                fullWidth
                leadingIcon={<ArrowRightIcon />}
                onClick={() => void sendReaction()}
                disabled={!reaction || sending}
              >
                Send reaction
              </Button>
            </>
          ) : null}
        </div>
      </>
    );
  })();

  const showComposer = !sentReply && !deleted && !sending;

  return (
    <section
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 md:gap-3 md:p-4"
      aria-labelledby={headingId}
      aria-busy={sending}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 font-mono text-[0.625rem] font-medium uppercase leading-none tracking-[0.12em] text-accent">
            Private reply
          </p>
          <h2
            id={headingId}
            className="font-display text-[1.25rem] font-semibold leading-tight tracking-[-0.035em] text-ink outline-none md:text-[1.45rem]"
            tabIndex={-1}
            ref={headingRef}
          >
            Reply to {senderName}
          </h2>
        </div>
        <button
          type="button"
          className="-mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-raised p-0 text-ink transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-45"
          aria-label="Close reply"
          onClick={onClose}
          disabled={sending}
        >
          <CloseIcon aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface-raised px-3 py-2.5">
        <div className="flex items-baseline gap-2 text-[0.8125rem] leading-snug text-ink">
          <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
            To
          </span>
          <strong className="break-words font-semibold">{senderName}</strong>
        </div>
        <p className="flex items-start gap-2 text-[0.75rem] leading-snug text-ink-muted [&_svg]:mt-0.5 [&_svg]:shrink-0 [&_svg]:text-accent">
          <CheckIcon size={16} aria-hidden="true" />
          <span>{senderName} will receive this as soon as you send it.</span>
        </p>
      </div>

      {showComposer ? (
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-surface-soft p-1"
          role="tablist"
          aria-label="Reply type"
        >
          {MODES.map((item) => {
            const selected = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`${reactId}-tab-${item.id}`}
                aria-selected={selected}
                aria-controls={selected ? `${reactId}-panel-${item.id}` : undefined}
                tabIndex={selected ? 0 : -1}
                className={cx(
                  "min-h-11 rounded-xl border-0 bg-transparent px-2 text-[0.78rem] font-semibold leading-tight text-ink-muted transition-colors hover:text-ink",
                  selected && "bg-surface text-ink",
                )}
                onClick={() => selectMode(item.id)}
                onKeyDown={handleTabKeyDown}
                disabled={sending}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {body}
    </section>
  );
}
