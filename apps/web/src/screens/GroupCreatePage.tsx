import { useCallback, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useNavigate } from "react-router";
import {
  getMelodiesForOccasion,
  LIMITS,
  OCCASION_META,
  OCCASIONS,
  type GiftTemplate,
  type Occasion,
} from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { GroupJoinIntro } from "../components/GroupJoinIntro/GroupJoinIntro.js";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "../components/Icons.js";
import { MelodyPicker } from "../components/MelodyPicker/MelodyPicker.js";
import { OccasionIcon } from "../components/OccasionIcon/OccasionIcon.js";
import { Recorder } from "../components/Recorder/Recorder.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { TemplatePicker } from "../components/TemplatePicker/TemplatePicker.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { createGroupSurprise, submitGroupContribution } from "../lib/api.js";
import { useMelodyAudition } from "../lib/audio/useMelodyAudition.js";
import { saveGiftToCreatorPass } from "../lib/creatorPass.js";
import { cx } from "../lib/cx.js";
import { NO_MELODY_OPTION, NO_MELODY_SLUG, type MelodyOption } from "../lib/melodyCatalog.js";
import { occasionMoodStyle } from "../lib/occasionMood.js";
import type { RecordedAudio } from "../lib/useRecorder.js";

function defaultDeadlineLocal(): string {
  const date = new Date(Date.now() + 3 * 86_400_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export function GroupCreatePage() {
  useDocumentMeta("Create a Group Surprise · LittleHello");
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion() ?? false;
  const [showIntro, setShowIntro] = useState(true);
  const handleIntroComplete = useCallback(() => setShowIntro(false), []);

  const [occasion, setOccasion] = useState<Occasion>("birthday");
  const [recipientName, setRecipientName] = useState("");
  const [senderName, setSenderName] = useState("");
  const [dedication, setDedication] = useState("");
  const [deadlineLocal, setDeadlineLocal] = useState(defaultDeadlineLocal);
  const [maxContributors, setMaxContributors] = useState(6);
  const [requirePin, setRequirePin] = useState(true);
  const [melodySlug, setMelodySlug] = useState(() => `placeholder-birthday-1`);
  const [template, setTemplate] = useState<GiftTemplate>("classic");
  const [organizerAudio, setOrganizerAudio] = useState<RecordedAudio | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audition = useMelodyAudition();

  const melodyOptions = useMemo<MelodyOption[]>(
    () => [NO_MELODY_OPTION, ...getMelodiesForOccasion(occasion)],
    [occasion],
  );

  const handleOccasionChange = (next: Occasion): void => {
    setOccasion(next);
    if (melodySlug !== NO_MELODY_SLUG) {
      setMelodySlug(getMelodiesForOccasion(next)[0]?.slug ?? `placeholder-${next.replaceAll("_", "-")}-1`);
    }
  };

  const handleToggleMelodyPlay = (option: MelodyOption): void => {
    if (audition.playingSlug === option.slug) {
      audition.stop();
    } else {
      audition.play(option);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const trimmedRecipient = recipientName.trim();
    const trimmedSender = senderName.trim();
    const trimmedDedication = dedication.trim();

    if (!trimmedRecipient) {
      setError("Add the recipient’s name.");
      return;
    }
    if (!trimmedSender) {
      setError("Add your name so contributors know who organized this.");
      return;
    }
    if (!trimmedDedication) {
      setError("Write a short shared dedication for the group.");
      return;
    }

    const parsedDeadline = new Date(deadlineLocal);
    if (Number.isNaN(parsedDeadline.getTime())) {
      setError("Choose a valid invitation deadline.");
      return;
    }

    setSubmitting(true);
    setError(null);
    audition.stop();
    try {
      const result = await createGroupSurprise({
        occasion,
        recipientName: trimmedRecipient,
        senderName: trimmedSender,
        dedication: trimmedDedication,
        invitationDeadline: parsedDeadline.toISOString(),
        maxContributors,
        requirePin,
        melodySlug,
        musicVolume: 0.35,
        voiceVolume: 1,
        template,
      });
      if (organizerAudio) {
        try {
          await submitGroupContribution({
            inviteToken: result.inviteToken,
            displayName: trimmedSender,
            dedication: trimmedDedication,
            audio: organizerAudio,
          });
        } catch {
          // Group was created; organizer can re-upload from the invite link if needed.
        }
      }
      saveGiftToCreatorPass(
        {
          kind: "GROUP",
          id: result.group.id,
          recipientName: trimmedRecipient,
          occasion,
          manageUrl: `/group/manage/${result.creatorToken}`,
          shareUrl: `/group/invite/${result.inviteToken}`,
          createdAt: result.group.createdAt,
        },
        trimmedSender,
      );
      navigate(`/group/manage/${encodeURIComponent(result.creatorToken)}`, {
        replace: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the group surprise.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {showIntro ? (
        <GroupJoinIntro key="intro" durationMs={5000} onComplete={handleIntroComplete} />
      ) : (
        <motion.div
          key="form"
          initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0.16 : 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
    <ScreenLayout
      id="main-content"
      theme={occasion}
      header={
        <div className="flex min-h-8 w-full items-center justify-between gap-4">
          <Wordmark />
          <Button
            to="/"
            variant="ghost"
            size="md"
            leadingIcon={<ArrowLeftIcon size={16} />}
          >
            Back
          </Button>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 pb-8">
        <div className="flex flex-col gap-1.5">
          <p className="inline-flex items-center gap-2 font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent before:block before:h-0.5 before:w-4 before:rounded-xl before:bg-accent-fill before:content-['']">
            Group Voice Surprise
          </p>
          <h1 className="text-[clamp(1.65rem,7vw,2.3rem)] font-bold leading-[1.02] tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]">
            Bring everyone’s voice together.
          </h1>
          <p className="max-w-[40em] text-[0.84rem] leading-snug text-ink-muted md:text-sm">
            Share one private invitation link so friends and family can add their voice notes — no
            accounts required. You preview, reorder, and publish when ready.
          </p>
        </div>

        <form className="flex flex-col gap-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
              1. Occasion
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {OCCASIONS.map((item) => {
                const meta = OCCASION_META[item];
                const selected = occasion === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleOccasionChange(item)}
                    className={cx(
                      "flex min-h-[82px] flex-col items-start gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3 text-left transition-[background-color,border-color] hover:border-accent-fill",
                      selected && "border-accent-fill bg-accent-soft",
                    )}
                    style={occasionMoodStyle(item, { glow: false })}
                    aria-pressed={selected}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span
                        className={cx(
                          "inline-flex h-8 w-8 items-center justify-center rounded-xl bg-bg transition-colors",
                          selected && "bg-accent-fill",
                        )}
                      >
                        <OccasionIcon occasion={item} size={20} />
                      </span>
                      {selected ? (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent-fill text-on-accent [&_svg]:h-2.5 [&_svg]:w-2.5">
                          <CheckIcon />
                        </span>
                      ) : null}
                    </span>
                    <span className="font-display text-[0.86rem] font-semibold leading-tight text-ink">
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 rounded-xl border border-border bg-surface p-4 md:grid-cols-2 md:p-5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="group-recipient"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                Recipient’s name
              </label>
              <input
                id="group-recipient"
                type="text"
                maxLength={LIMITS.nameMax}
                value={recipientName}
                onChange={(e) => setRecipientName(e.currentTarget.value)}
                placeholder="e.g. Amina"
                className="h-11 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="group-sender"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                Your name (organizer)
              </label>
              <input
                id="group-sender"
                type="text"
                maxLength={LIMITS.nameMax}
                value={senderName}
                onChange={(e) => setSenderName(e.currentTarget.value)}
                placeholder="e.g. Sam"
                className="h-11 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label
                htmlFor="group-dedication"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                Shared dedication
              </label>
              <textarea
                id="group-dedication"
                rows={2}
                maxLength={LIMITS.dedicationMax}
                value={dedication}
                onChange={(e) => setDedication(e.currentTarget.value)}
                placeholder="e.g. A birthday surprise from everyone who loves you!"
                className="rounded-xl border-[1.5px] border-border-strong bg-bg px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                required
              />
              <span className="self-end font-mono text-[0.6rem] text-ink-muted">
                {dedication.length} / {LIMITS.dedicationMax}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="group-deadline"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                Invitation deadline
              </label>
              <input
                id="group-deadline"
                type="datetime-local"
                value={deadlineLocal}
                onChange={(e) => setDeadlineLocal(e.currentTarget.value)}
                className="h-11 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 text-sm text-ink focus:border-accent focus:outline-none"
                required
              />
              <p className="text-[0.7rem] text-ink-muted">
                Between {LIMITS.groupInviteMinMinutes} minutes and {LIMITS.groupInviteMaxDays} days
                from now.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="group-max-contributors"
                  className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
                >
                  Maximum contributors
                </label>
                <span className="font-mono text-sm font-semibold tabular-nums text-accent">
                  {maxContributors} people
                </span>
              </div>
              <input
                id="group-max-contributors"
                type="range"
                min={LIMITS.groupMinContributors}
                max={LIMITS.groupMaxContributors}
                step={1}
                value={maxContributors}
                onChange={(e) => setMaxContributors(Number(e.currentTarget.value))}
                className="mt-2 h-2 w-full cursor-pointer accent-[#f25a1c]"
              />
              <div className="flex justify-between font-mono text-[0.6rem] text-ink-muted">
                <span>{LIMITS.groupMinContributors}</span>
                <span>{LIMITS.groupMaxContributors}</span>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-bg p-3 md:col-span-2">
              <input
                type="checkbox"
                checked={requirePin}
                onChange={(e) => setRequirePin(e.currentTarget.checked)}
                className="h-4 w-4 accent-[#f25a1c]"
              />
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-ink">
                  Protect the published gift with a 4-digit PIN
                </span>
                <span className="text-[0.72rem] text-ink-muted">
                  Recommended — contributors never need a PIN to record, only the recipient when
                  opening the final surprise.
                </span>
              </span>
            </label>
          </div>

          {/* Optional organizer voice message */}
          <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-4 md:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
                2. Your voice intro (optional)
              </span>
              <span className="text-[0.7rem] text-ink-muted">
                Up to {LIMITS.groupContributionSecondsMax}s — added as the first voice in the group
              </span>
            </div>
            <Recorder
              maxSeconds={LIMITS.groupContributionSecondsMax}
              allowUpload
              compact
              initialAsset={organizerAudio}
              onAssetChange={setOrganizerAudio}
            />
          </section>

          {/* Background melody picker */}
          <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-4 md:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span
                id="group-melody-heading"
                className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
              >
                3. Background melody
              </span>
              <span className="text-[0.7rem] text-ink-muted">
                Plays gently beneath the surprise
              </span>
            </div>
            <MelodyPicker
              options={melodyOptions}
              value={melodySlug}
              onSelect={(option) => setMelodySlug(option.slug)}
              onTogglePlay={handleToggleMelodyPlay}
              playingSlug={audition.playingSlug}
              labelledBy="group-melody-heading"
            />
            {audition.error ? (
              <p className="text-xs font-semibold text-danger" role="alert">
                {audition.error}
              </p>
            ) : null}
          </section>

          {/* Gift viewing template picker */}
          <section className="rounded-xl border border-border bg-surface p-4 md:p-5">
            <TemplatePicker value={template} onChange={setTemplate} />
          </section>

          {error ? (
            <p
              className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm font-semibold text-danger"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="submit"
              disabled={submitting}
              trailingIcon={<ArrowRightIcon />}
              className="w-full sm:w-auto sm:min-w-[240px]"
            >
              {submitting ? "Creating invite link…" : "Create Group Surprise"}
            </Button>
          </div>
        </form>
      </div>
    </ScreenLayout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
