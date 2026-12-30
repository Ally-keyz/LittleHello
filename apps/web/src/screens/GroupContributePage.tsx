import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useParams } from "react-router";
import {
  findMelody,
  GIFT_TEMPLATE_META,
  LIMITS,
  OCCASION_META,
  resolveGiftTemplate,
} from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { Envelope } from "../components/Envelope/Envelope.js";
import { CheckIcon, CloseIcon, PauseIcon, PlayIcon, UploadIcon } from "../components/Icons.js";
import { Recorder } from "../components/Recorder/Recorder.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  loadGroupInvite,
  submitGroupContribution,
  type GiftImageUpload,
} from "../lib/api.js";
import { useMelodyAudition } from "../lib/audio/useMelodyAudition.js";
import type { GroupSurprise } from "../lib/models.js";
import type { RecordedAudio } from "../lib/useRecorder.js";

const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_IMAGE_MB = Math.round(LIMITS.giftImageBytesMax / (1024 * 1024));

function formatDeadline(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function GroupContributePage() {
  const { inviteToken = "" } = useParams<{ inviteToken: string }>();
  useDocumentMeta("Add your voice · Group Surprise · LittleHello", true);

  const [group, setGroup] = useState<GroupSurprise | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [dedication, setDedication] = useState("");
  const [audio, setAudio] = useState<RecordedAudio | null>(null);
  const [photo, setPhoto] = useState<(GiftImageUpload & { previewUrl: string }) | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const audition = useMelodyAudition();

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadGroupInvite(inviteToken)
      .then((result) => {
        if (active) {
          setGroup(result);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setGroup(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [inviteToken]);

  useEffect(() => {
    return () => {
      if (photo?.previewUrl) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
  }, [photo]);

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setError("Choose a JPG, PNG, WebP, GIF, or AVIF image.");
      return;
    }
    if (file.size > LIMITS.giftImageBytesMax) {
      setError(`Your photo must be ${MAX_IMAGE_MB} MB or smaller.`);
      return;
    }
    if (photo?.previewUrl) {
      URL.revokeObjectURL(photo.previewUrl);
    }
    setPhoto({
      blob: file,
      mimeType: file.type,
      fileName: file.name || "photo",
      previewUrl: URL.createObjectURL(file),
    });
    setError(null);
  };

  const clearPhoto = (): void => {
    if (photo?.previewUrl) {
      URL.revokeObjectURL(photo.previewUrl);
    }
    setPhoto(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submitting || !group) {
      return;
    }
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError("Add your display name so the recipient knows who this is from.");
      return;
    }
    if (!audio) {
      setError("Record or upload a voice note first.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await submitGroupContribution({
        inviteToken,
        displayName: trimmedName,
        dedication: dedication.trim() || undefined,
        audio,
        image: photo
          ? { blob: photo.blob, mimeType: photo.mimeType, fileName: photo.fileName }
          : null,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your voice note.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div
          className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-2.5 text-center text-[0.82rem] font-medium text-ink-muted"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-2.5 w-2.5 animate-gift-loader rounded-full bg-accent-fill"
            aria-hidden="true"
          />
          Opening invitation…
        </div>
      </ScreenLayout>
    );
  }

  if (!group) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <Envelope floating={false} className="w-[min(46vw,150px)] opacity-90" />
          <h1 className="max-w-[14em] text-[clamp(1.6rem,6vw,2rem)] font-bold tracking-[-0.04em] text-ink">
            This invitation isn’t available.
          </h1>
          <p className="max-w-[28em] text-sm text-ink-muted">
            The link may be incomplete or the group surprise may have expired.
          </p>
          <Button to="/">Go to LittleHello</Button>
        </div>
      </ScreenLayout>
    );
  }

  if (submitted) {
    return (
      <ScreenLayout id="main-content" theme={group.occasion} header={<Wordmark />}>
        <div className="mx-auto flex max-w-[480px] flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent-fill text-on-accent [&_svg]:h-7 [&_svg]:w-7">
            <CheckIcon />
          </span>
          <h1 className="text-[clamp(1.7rem,6vw,2.2rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
            Your voice is in!
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            Thank you, <strong className="text-ink">{displayName.trim()}</strong>.{" "}
            {group.senderName} will include your message in the surprise for{" "}
            <strong className="text-ink">{group.recipientName}</strong>. You can close this page
            now — no account needed.
          </p>
          <Button to="/" variant="secondary">
            Make your own LittleHello
          </Button>
        </div>
      </ScreenLayout>
    );
  }

  const occasionLabel = OCCASION_META[group.occasion].label;
  const templateMeta = GIFT_TEMPLATE_META[resolveGiftTemplate(group.template)];
  const groupMelody =
    group.melodySlug && group.melodySlug !== "none" ? findMelody(group.melodySlug) ?? null : null;
  const isAuditioning = Boolean(groupMelody && audition.playingSlug === groupMelody.slug);

  return (
    <ScreenLayout
      id="main-content"
      theme={group.occasion}
      header={
        <div className="flex min-h-8 w-full items-center justify-between gap-4">
          <Wordmark />
          <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-accent">
            Group Surprise
          </span>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-[600px] flex-col gap-5 pb-10">
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 md:p-5">
          <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-accent">
            {occasionLabel} · Organized by {group.senderName}
          </span>
          <h1 className="text-[clamp(1.55rem,6vw,2.15rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
            Add your voice for {group.recipientName}
          </h1>
          <p className="text-sm leading-snug text-ink-muted">“{group.dedication}”</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-2.5 font-mono text-[0.65rem] text-ink-muted">
            <span>
              {group.contributionCount} / {group.maxContributors} joined
            </span>
            <span>Due {formatDeadline(group.invitationDeadline)}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">
              Style: {templateMeta.label}
            </span>
            {groupMelody ? (
              <button
                type="button"
                onClick={() => {
                  if (isAuditioning) {
                    audition.stop();
                  } else {
                    audition.play(groupMelody);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-bg px-2.5 py-0.5 font-semibold text-ink transition-colors hover:border-accent hover:text-accent"
              >
                {isAuditioning ? <PauseIcon size={11} /> : <PlayIcon size={11} />}
                {isAuditioning ? "Stop melody" : `Preview: ${groupMelody.title}`}
              </button>
            ) : (
              <span>Voice only (no melody)</span>
            )}
          </div>
        </div>

        {group.isClosed ? (
          <div className="rounded-xl border border-border bg-surface p-5 text-center">
            <h2 className="font-display text-lg font-semibold text-ink">
              {group.status === "PUBLISHED"
                ? "This surprise has already been published"
                : group.isFull
                  ? "All contributor spots are filled"
                  : "The deadline for this surprise has passed"}
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              No new voice notes can be added right now. Thank you for checking in!
            </p>
            <div className="mt-4">
              <Button to="/" variant="secondary">
                Visit LittleHello
              </Button>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface p-4">
              <label
                htmlFor="contributor-name"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                Your display name
              </label>
              <input
                id="contributor-name"
                type="text"
                maxLength={LIMITS.nameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.currentTarget.value)}
                placeholder="e.g. Maya"
                className="h-11 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
              <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
                Your voice message (up to {LIMITS.groupContributionSecondsMax}s)
              </span>
              <Recorder
                maxSeconds={LIMITS.groupContributionSecondsMax}
                allowUpload
                compact
                initialAsset={audio}
                onAssetChange={setAudio}
              />
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="contributor-dedication"
                  className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
                >
                  Short dedication (optional)
                </label>
                <textarea
                  id="contributor-dedication"
                  rows={2}
                  maxLength={LIMITS.dedicationMax}
                  value={dedication}
                  onChange={(e) => setDedication(e.currentTarget.value)}
                  placeholder="Write a quick note to appear beside your recording…"
                  className="rounded-xl border-[1.5px] border-border-strong bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
                  Photo (optional)
                </span>
                <input
                  ref={photoInputRef}
                  id="contributor-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  className="sr-only"
                  onChange={handlePhotoChange}
                />
                {photo ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={photo.previewUrl}
                      alt="Selected photo preview"
                      className="h-14 w-14 rounded-xl border border-border object-cover"
                    />
                    <button
                      type="button"
                      onClick={clearPhoto}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:border-danger hover:text-danger"
                    >
                      <CloseIcon size={12} />
                      Remove photo
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="contributor-photo"
                    className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-border-strong bg-bg px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:bg-accent-soft"
                  >
                    <UploadIcon size={16} />
                    Add a photo ({MAX_IMAGE_MB} MB max)
                  </label>
                )}
              </div>
            </div>

            {error ? (
              <p
                className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm font-semibold text-danger"
                role="alert"
              >
                {error}
              </p>
            ) : null}

            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? "Sending your voice…" : "Submit my voice note"}
            </Button>
          </form>
        )}
      </div>
    </ScreenLayout>
  );
}
