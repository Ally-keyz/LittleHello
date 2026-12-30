import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CloseIcon, UploadIcon } from "../components/Icons.js";
import { MelodyPicker } from "../components/MelodyPicker/MelodyPicker.js";
import { OccasionIcon } from "../components/OccasionIcon/OccasionIcon.js";
import { GroupListenMoment } from "../components/RecipientMoment/GroupListenContent.js";
import { Recorder } from "../components/Recorder/Recorder.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { TemplatePicker } from "../components/TemplatePicker/TemplatePicker.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { createGroupSurprise, submitGroupContribution, type GiftImageUpload } from "../lib/api.js";
import { useMelodyAudition } from "../lib/audio/useMelodyAudition.js";
import { saveGiftToCreatorPass } from "../lib/creatorPass.js";
import { cx } from "../lib/cx.js";
import { NO_MELODY_OPTION, NO_MELODY_SLUG, type MelodyOption } from "../lib/melodyCatalog.js";
import type { Gift } from "../lib/models.js";
import { occasionMoodStyle } from "../lib/occasionMood.js";
import type { RecordedAudio } from "../lib/useRecorder.js";

function defaultDeadlineLocal(): string {
  const date = new Date(Date.now() + 3 * 86_400_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

const TOTAL_STEPS = 4;

const STEP_META: readonly { title: string; subtitle: string }[] = [
  {
    title: "What’s the moment?",
    subtitle: "Choose an occasion — it sets the mood and suggested melodies.",
  },
  {
    title: "Who is this surprise for?",
    subtitle: "Set the names, shared dedication, deadline and max contributors.",
  },
  {
    title: "Voice & background melody",
    subtitle: "Record your optional intro voice and choose the melody for the group.",
  },
  {
    title: "Style, preview & create",
    subtitle: "Pick how the recipient sees the surprise and preview it live before creating.",
  },
];

export function GroupCreatePage() {
  useDocumentMeta("Create a Group Surprise · LittleHello");
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion() ?? false;
  const [showIntro, setShowIntro] = useState(true);
  const [step, setStep] = useState(1);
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
  const [organizerPhoto, setOrganizerPhoto] = useState<(GiftImageUpload & { previewUrl: string }) | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audition = useMelodyAudition();

  useEffect(() => {
    return () => {
      if (organizerPhoto?.previewUrl) {
        URL.revokeObjectURL(organizerPhoto.previewUrl);
      }
    };
  }, [organizerPhoto]);

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    const accepted = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
    if (!accepted.has(file.type)) {
      setError("Choose a JPG, PNG, WebP, GIF, or AVIF image.");
      return;
    }
    if (file.size > LIMITS.giftImageBytesMax) {
      const maxMb = Math.round(LIMITS.giftImageBytesMax / (1024 * 1024));
      setError(`Your photo must be ${maxMb} MB or smaller.`);
      return;
    }
    if (organizerPhoto?.previewUrl) {
      URL.revokeObjectURL(organizerPhoto.previewUrl);
    }
    setOrganizerPhoto({
      blob: file,
      mimeType: file.type,
      fileName: file.name || "photo",
      previewUrl: URL.createObjectURL(file),
    });
    setError(null);
  };

  const clearPhoto = (): void => {
    if (organizerPhoto?.previewUrl) {
      URL.revokeObjectURL(organizerPhoto.previewUrl);
    }
    setOrganizerPhoto(null);
  };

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

  const previewGift = useMemo<Gift>(() => {
    const now = new Date().toISOString();
    const senderLabel = senderName.trim() || "You";
    const recipientLabel = recipientName.trim() || "Your Friend";
    const dedicationLabel = dedication.trim() || "A voice surprise from everyone who loves you!";
    return {
      id: "group-preview",
      managementToken: "",
      pin: "",
      pinRequired: false,
      occasion,
      plan: "FREE",
      recipientName: recipientLabel,
      senderName: senderLabel,
      dedication: dedicationLabel,
      senderEmail: "",
      melodySlug,
      melodyExternal: null,
      musicVolume: 0.35,
      voiceVolume: 1,
      createdAt: now,
      publishedAt: now,
      expiresAt: now,
      firstOpenedAt: null,
      lastOpenedAt: null,
      openCount: 0,
      upgradedAt: null,
      voiceDurationMs: organizerAudio?.durationMs ?? 12_000,
      hasStoredVoice: Boolean(organizerAudio),
      template,
      kind: "GROUP",
      contributions: organizerAudio
        ? [
            {
              id: "intro",
              order: 0,
              displayName: senderLabel,
              dedication: dedicationLabel,
              audioDurationMs: organizerAudio.durationMs,
              imageUrl: organizerPhoto?.previewUrl ?? null,
              createdAt: now,
            },
          ]
        : [
            {
              id: "sample-1",
              order: 0,
              displayName: "Maya",
              dedication: "So happy to celebrate you!",
              audioDurationMs: 14_000,
              imageUrl: organizerPhoto?.previewUrl ?? null,
              createdAt: now,
            },
            {
              id: "sample-2",
              order: 1,
              displayName: "Tariq",
              dedication: "Sending big love from afar!",
              audioDurationMs: 11_000,
              imageUrl: null,
              createdAt: now,
            },
          ],
    };
  }, [occasion, recipientName, senderName, dedication, melodySlug, organizerAudio, organizerPhoto, template]);

  const validateStep2 = (): boolean => {
    if (!recipientName.trim()) {
      setError("Add the recipient’s name.");
      return false;
    }
    if (!senderName.trim()) {
      setError("Add your name so contributors know who organized this.");
      return false;
    }
    if (!dedication.trim()) {
      setError("Write a short shared dedication for the group.");
      return false;
    }
    const parsedDeadline = new Date(deadlineLocal);
    if (Number.isNaN(parsedDeadline.getTime())) {
      setError("Choose a valid invitation deadline.");
      return false;
    }
    return true;
  };

  const handleNext = (): void => {
    setError(null);
    if (step === 2 && !validateStep2()) {
      return;
    }
    if (step < TOTAL_STEPS) {
      audition.stop();
      setStep((s) => s + 1);
    }
  };

  const handleBack = (): void => {
    setError(null);
    audition.stop();
    if (step > 1) {
      setStep((s) => s - 1);
    } else {
      navigate("/");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (step < TOTAL_STEPS) {
      handleNext();
      return;
    }
    if (submitting) {
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    const trimmedRecipient = recipientName.trim();
    const trimmedSender = senderName.trim();
    const trimmedDedication = dedication.trim();
    const parsedDeadline = new Date(deadlineLocal);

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
            image: organizerPhoto
              ? {
                  blob: organizerPhoto.blob,
                  mimeType: organizerPhoto.mimeType,
                  fileName: organizerPhoto.fileName,
                }
              : null,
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

  const currentMeta = STEP_META[step - 1] ?? STEP_META[0]!;

  return (
    <AnimatePresence mode="wait" initial={false}>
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
              <div className="flex min-h-11 w-full items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleBack}
                  className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-xl px-1.5 py-1 text-[0.8125rem] font-medium text-ink-muted transition-colors hover:bg-accent-soft hover:text-ink"
                >
                  <ArrowLeftIcon aria-hidden="true" />
                  <span>{step === 1 ? "Home" : "Back"}</span>
                </button>
                <span className="whitespace-nowrap font-mono text-[0.625rem] font-medium uppercase leading-none tracking-[0.1em] text-ink-muted">
                  Step {step} of {TOTAL_STEPS}
                </span>
              </div>
            }
            footer={
              <div className="flex w-full items-center justify-between gap-3">
                {step > 1 ? (
                  <Button type="button" variant="secondary" onClick={handleBack}>
                    Back
                  </Button>
                ) : (
                  <span className="hidden sm:block" />
                )}
                {step < TOTAL_STEPS ? (
                  <Button
                    type="button"
                    onClick={handleNext}
                    trailingIcon={<ArrowRightIcon />}
                    className="flex-1 sm:flex-none sm:min-w-[200px]"
                  >
                    Continue
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    form="group-create-form"
                    disabled={submitting}
                    trailingIcon={<ArrowRightIcon />}
                    className="flex-1 sm:flex-none sm:min-w-[240px]"
                  >
                    {submitting ? "Creating invite link…" : "Create Group Surprise"}
                  </Button>
                )}
              </div>
            }
          >
            <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col gap-5">
              {/* Progress bar */}
              <div className="flex gap-1.5" aria-hidden="true">
                {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
                  <span
                    key={idx}
                    className={cx(
                      "h-1.5 flex-1 rounded-full transition-colors duration-300",
                      idx + 1 <= step ? "bg-accent-fill" : "bg-border",
                    )}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <p className="inline-flex items-center gap-2 font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent before:block before:h-0.5 before:w-4 before:rounded-xl before:bg-accent-fill before:content-['']">
                  Group Voice Surprise
                </p>
                <h1 className="text-[clamp(1.65rem,7vw,2.2rem)] font-bold leading-[1.04] tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,2.9rem)]">
                  {currentMeta.title}
                </h1>
                <p className="max-w-[40em] text-[0.84rem] leading-snug text-ink-muted md:text-sm">
                  {currentMeta.subtitle}
                </p>
              </div>

              <form
                id="group-create-form"
                className="flex flex-1 flex-col gap-4"
                onSubmit={(e) => void handleSubmit(e)}
                noValidate
              >
                <AnimatePresence mode="wait" initial={false}>
                  {step === 1 ? (
                    <motion.div
                      key="step-1"
                      initial={{ opacity: 0, x: reduceMotion ? 0 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
                      transition={{ duration: reduceMotion ? 0.14 : 0.24 }}
                      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-3"
                      role="radiogroup"
                      aria-label="Choose an occasion"
                    >
                      {OCCASIONS.map((item) => {
                        const meta = OCCASION_META[item];
                        const selected = occasion === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => {
                              handleOccasionChange(item);
                              setStep(2);
                            }}
                            className={cx(
                              "flex min-h-[112px] flex-col items-start gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3.5 text-left transition-[background-color,border-color] hover:border-accent-fill",
                              selected && "border-accent-fill bg-accent-soft",
                            )}
                            style={occasionMoodStyle(item, { glow: false })}
                            aria-pressed={selected}
                          >
                            <span className="flex w-full items-center justify-between">
                              <span
                                className={cx(
                                  "inline-flex h-9 w-9 items-center justify-center rounded-xl bg-bg transition-colors",
                                  selected && "bg-accent-fill",
                                )}
                              >
                                <OccasionIcon occasion={item} size={22} />
                              </span>
                              {selected ? (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-fill text-on-accent [&_svg]:h-3 [&_svg]:w-3">
                                  <CheckIcon />
                                </span>
                              ) : null}
                            </span>
                            <span className="flex flex-col gap-0.5">
                              <span className="font-display text-[0.95rem] font-semibold leading-tight text-ink">
                                {meta.label}
                              </span>
                              <span className="text-[0.7rem] leading-snug text-ink-muted">
                                {meta.blurb}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  ) : step === 2 ? (
                    <motion.div
                      key="step-2"
                      initial={{ opacity: 0, x: reduceMotion ? 0 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
                      transition={{ duration: reduceMotion ? 0.14 : 0.24 }}
                      className="grid gap-4 rounded-xl border border-border bg-surface p-4 md:grid-cols-2 md:p-5"
                    >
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
                            Contributors never need a PIN — only the recipient when opening the
                            surprise.
                          </span>
                        </span>
                      </label>
                    </motion.div>
                  ) : step === 3 ? (
                    <motion.div
                      key="step-3"
                      initial={{ opacity: 0, x: reduceMotion ? 0 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
                      transition={{ duration: reduceMotion ? 0.14 : 0.24 }}
                      className="grid gap-4 lg:grid-cols-2"
                    >
                      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:p-5">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-accent">
                            Your voice intro (optional)
                          </span>
                          <span className="text-xs text-ink-muted">
                            Record or upload up to {LIMITS.groupContributionSecondsMax}s — added as
                            the first voice in the group.
                          </span>
                        </div>
                        <Recorder
                          maxSeconds={LIMITS.groupContributionSecondsMax}
                          allowUpload
                          compact
                          initialAsset={organizerAudio}
                          onAssetChange={setOrganizerAudio}
                        />

                        <div className="mt-1 flex flex-col gap-1.5 border-t border-border pt-3">
                          <span className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
                            Photo (optional)
                          </span>
                          <input
                            ref={photoInputRef}
                            id="group-organizer-photo"
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                            className="sr-only"
                            onChange={handlePhotoChange}
                          />
                          {organizerPhoto ? (
                            <div className="flex items-center gap-3">
                              <img
                                src={organizerPhoto.previewUrl}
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
                              htmlFor="group-organizer-photo"
                              className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-border-strong bg-bg px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:bg-accent-soft"
                            >
                              <UploadIcon size={16} />
                              Add a photo ({Math.round(LIMITS.giftImageBytesMax / (1024 * 1024))} MB max)
                            </label>
                          )}
                        </div>
                      </section>

                      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:p-5">
                        <div className="flex flex-col gap-0.5">
                          <span
                            id="group-melody-heading"
                            className="font-mono text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-accent"
                          >
                            Background melody
                          </span>
                          <span className="text-xs text-ink-muted">
                            Plays gently beneath the surprise, or keep it voice only.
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
                    </motion.div>
                  ) : (
                    <motion.div
                      key="step-4"
                      initial={{ opacity: 0, x: reduceMotion ? 0 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
                      transition={{ duration: reduceMotion ? 0.14 : 0.24 }}
                      className="flex flex-col gap-4"
                    >
                      <div className="rounded-xl border border-border bg-surface p-4 md:p-5">
                        <TemplatePicker value={template} onChange={setTemplate} />
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg px-4 py-2.5 text-xs text-ink-muted">
                          <span className="font-mono text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-accent">
                            Live Recipient Preview
                          </span>
                          <div className="flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                              <strong className="text-ink">For:</strong> {recipientName || "—"}
                            </span>
                            <span>
                              <strong className="text-ink">Max:</strong> {maxContributors} people
                            </span>
                            <span>
                              <strong className="text-ink">Intro:</strong>{" "}
                              {organizerAudio ? "Included" : "Skipped"}
                            </span>
                          </div>
                        </div>
                        <div className="max-h-[420px] overflow-y-auto">
                          <GroupListenMoment
                            key={`preview-${template}-${occasion}`}
                            gift={previewGift}
                            mode="preview"
                            loadAudioOverride={
                              organizerAudio
                                ? async () => organizerAudio.blob
                                : async () => null
                            }
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {error ? (
                  <p
                    className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm font-semibold text-danger"
                    role="alert"
                  >
                    {error}
                  </p>
                ) : null}
              </form>
            </div>
          </ScreenLayout>
        </motion.div>

    </AnimatePresence>
  );
}
