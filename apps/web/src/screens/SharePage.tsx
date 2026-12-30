import { useEffect, useRef, useState, type FormEvent } from "react";
import { useReducedMotion } from "motion/react";
import {
  emailSchema,
  formatPrice,
  OCCASION_META,
  PLAN_NAMES,
  storageDaysForPlan,
} from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { CreatorPassCard } from "../components/CreatorPassCard/CreatorPassCard.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import {
  CheckIcon,
  CopyIcon,
  LockIcon,
  MessageIcon,
  PlayIcon,
} from "../components/Icons.js";
import { LottieGiftBox } from "../components/LottieGiftBox/LottieGiftBox.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { FULL_MOMENT_PRICE } from "../lib/config.js";
import { cx } from "../lib/cx.js";
import { publishGift } from "../lib/api.js";
import { saveGiftToCreatorPass, type CreatorPass } from "../lib/creatorPass.js";
import type { Gift } from "../lib/models.js";
import { displayNames } from "../state/draftDisplay.js";
import { useDraft } from "../state/useDraft.js";

const ERROR_CLASS = "text-[0.72rem] font-semibold leading-snug text-danger";

async function copyToClipboard(text: string, fallbackInput: HTMLInputElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    if (fallbackInput) {
      fallbackInput.focus();
      fallbackInput.select();
      return document.execCommand("copy");
    }
  } catch {
    // ignore
  }
  return false;
}

export function SharePage() {
  useDocumentMeta("Publish and share · LittleHello", true);
  const reduceMotion = useReducedMotion() ?? false;
  const { draft, updateDraft } = useDraft();
  const names = displayNames(draft);
  const fullPrice = formatPrice(FULL_MOMENT_PRICE);
  const occasionLabel = OCCASION_META[draft.occasion].label;
  const [email, setEmail] = useState(draft.senderEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [published, setPublished] = useState<Gift | null>(null);
  const [creatorPass, setCreatorPass] = useState<CreatorPass | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const successHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!published) {
      return;
    }
    successHeadingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [published, reduceMotion]);

  const handlePublish = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (publishing || published) {
      return;
    }
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      emailRef.current?.focus();
      return;
    }
    setEmailError(null);
    setPublishError(null);
    setPublishing(true);
    try {
      updateDraft({ senderEmail: parsed.data });
      const audio = draft.audio;
      const gift = await publishGift({
        occasion: draft.occasion,
        plan: draft.plan,
        recipientName: names.recipientName,
        senderName: names.senderName,
        dedication: names.dedication,
        senderEmail: parsed.data,
        melodySlug: draft.melodySlug,
        melodyExternal: draft.melodyExternal,
        musicVolume: draft.musicVolume,
        voiceVolume: draft.voiceVolume,
        voiceDurationMs: audio?.durationMs ?? 11_000,
        requirePin: draft.requirePin,
        template: draft.template,
        audio,
        images: draft.images,
      });
      setPublished(gift);
      const pass = saveGiftToCreatorPass(
        {
          kind: "SINGLE",
          id: gift.id,
          recipientName: names.recipientName,
          occasion: draft.occasion,
          manageUrl: `/manage/${gift.managementToken}`,
          shareUrl: `/gift/${gift.id}`,
          pin: gift.pin.length > 0 ? gift.pin : null,
          createdAt: gift.publishedAt,
        },
        names.senderName,
      );
      setCreatorPass(pass);
    } catch (error) {
      setPublishError(
        error instanceof Error && error.message.length > 0
          ? error.message
          : "We couldn’t publish your gift just now. Please try again.",
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleCopy = async (): Promise<void> => {
    if (!published) {
      return;
    }
    const link = `${window.location.origin}/gift/${published.id}`;
    const shareText =
      published.pin.length > 0
        ? `I made a little something for you: ${link}\nPIN: ${published.pin}`
        : `I made a little something for you: ${link}`;
    const ok = await copyToClipboard(shareText, linkInputRef.current);
    if (!ok) {
      setCopyError("We couldn’t copy automatically. Select the link above and copy it.");
      return;
    }
    setCopyError(null);
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2600);
  };

  if (published) {
    const giftLink = `${window.location.origin}/gift/${published.id}`;
    const hasPin = published.pin.length > 0;
    const whatsappText = hasPin
      ? `I made a little something for you: ${giftLink}\nPIN: ${published.pin}`
      : `I made a little something for you: ${giftLink}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;
    const planLabel =
      published.plan === "FULL_MOMENT" ? `${PLAN_NAMES.FULL_MOMENT} · ${fullPrice}` : PLAN_NAMES.FREE;

    return (
      <ScreenLayout
        id="main-content"
        theme={draft.occasion}
        header={<Wordmark />}
        footer={
          <div className="flex w-full flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-3 md:[&>p]:basis-full md:[&>p]:text-right">
            <Button
              fullWidth
              className="md:w-auto md:min-w-[180px]"
              leadingIcon={copied ? <CheckIcon /> : <CopyIcon />}
              onClick={() => void handleCopy()}
            >
              {hasPin
                ? copied
                  ? "Copied link & PIN"
                  : "Copy link & PIN"
                : copied
                  ? "Copied link"
                  : "Copy link"}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              className="md:w-auto md:min-w-[180px]"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              leadingIcon={<MessageIcon />}
            >
              Share on WhatsApp
            </Button>
            <span className="sr-only" role="status" aria-live="polite">
              {copied
                ? hasPin
                  ? "Gift link and PIN copied to clipboard"
                  : "Gift link copied to clipboard"
                : ""}
            </span>
            {copyError ? (
              <p className={ERROR_CLASS} role="alert">
                {copyError}
              </p>
            ) : null}
          </div>
        }
      >
        <div className="flex w-full flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] lg:items-start lg:gap-8">
          <div className="flex max-w-[640px] flex-col gap-1.5 lg:col-span-2 lg:max-w-[760px]">
            <h1
              className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink outline-none md:text-[clamp(2.2rem,3.6vw,3rem)]"
              tabIndex={-1}
              ref={successHeadingRef}
            >
              Your gift is ready to share.
            </h1>
            <p className="max-w-[34em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
              {hasPin
                ? "Send them the link and PIN. It opens once they enter it, and you’ll see when they do."
                : "Send them the link. It opens as soon as they tap, and you’ll see when they do."}
            </p>
          </div>

          <section
            className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface p-3 md:gap-4 md:p-5"
            aria-label="Share your gift"
          >
            <div className="flex items-center gap-2">
              <LottieGiftBox size={72} className="-my-3 -ml-2 shrink-0" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent">
                  Your gift link
                </span>
                <span className="break-words font-display text-[1.15rem] font-semibold leading-tight tracking-[-0.03em] text-ink md:text-[1.4rem]">
                  For {names.recipientName} · {occasionLabel}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[0.75rem] font-semibold leading-tight text-ink" htmlFor="gift-link">
                Private link
              </label>
              <input
                ref={linkInputRef}
                id="gift-link"
                className="h-11 w-full rounded-xl border-[1.5px] border-border-strong bg-surface-raised px-3 font-mono text-[0.7rem] font-medium tracking-[-0.01em] text-ink focus:border-accent focus:bg-surface md:h-12 md:text-[0.75rem]"
                type="text"
                readOnly
                value={giftLink}
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>

            {hasPin ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface-raised px-3 py-1.5 md:py-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.1em] text-ink-muted">
                    PIN to open
                  </span>
                  <span
                    className="font-mono text-[1.1rem] font-semibold leading-none tracking-[0.32em] text-ink"
                    data-gift-pin={published.pin}
                    aria-label={`Gift PIN ${published.pin}`}
                  >
                    {published.pin}
                  </span>
                </div>
                <span className="max-w-[11em] text-right text-[0.65rem] leading-snug text-ink-muted">
                  Share the link and this PIN together.
                </span>
              </div>
            ) : (
              <div
                className="flex items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface-raised px-3 py-1.5 md:py-2"
                data-no-pin="true"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.1em] text-ink-muted">
                    PIN to open
                  </span>
                  <span className="font-mono text-[1.05rem] font-semibold leading-none tracking-[-0.01em] text-ink">
                    No PIN needed
                  </span>
                </div>
                <span className="max-w-[11em] text-right text-[0.65rem] leading-snug text-ink-muted">
                  Anyone with the link can open it.
                </span>
              </div>
            )}

            <p className="text-[0.75rem] leading-snug text-ink-muted">
              {planLabel} · kept for {storageDaysForPlan(published.plan) === 365 ? "1 year" : "30 days"}.
              {hasPin
                ? ` Anyone with the link and PIN can open it, so share both only with ${names.recipientName}.`
                : ` Anyone with the link can open it, so share it only with ${names.recipientName}.`}
            </p>

            <div className="flex flex-col gap-2">
              <Button
                to={`/gift/${published.id}`}
                variant="ghost"
                size="md"
                className="self-start"
                leadingIcon={<PlayIcon />}
              >
                Open the gift as {names.recipientName}
              </Button>
            </div>
          </section>

          <section
            className="flex flex-col gap-2 rounded-xl border border-dashed border-border-strong bg-surface-raised p-3 md:p-5"
            aria-label="Private management link"
          >
            <span className="text-[0.8125rem] font-semibold leading-tight text-ink">
              Your private management link
            </span>
            <span className="text-[0.75rem] leading-snug text-ink-muted [overflow-wrap:anywhere]">
              {published.emailSent
                ? hasPin
                  ? `We emailed this private link and the PIN to ${published.senderEmail}. Keep this page too — use it to check opens, read replies and delete the gift.`
                  : `We emailed this private link and the gift link to ${published.senderEmail}. Keep this page too — use it to check opens, read replies and delete the gift.`
                : "Keep this private link somewhere safe — you can also email it to yourself from the management page. Use it to check opens, read replies and delete the gift."}
            </span>
            <Button
              to={`/manage/${published.managementToken}`}
              variant="secondary"
              size="md"
              className="mt-1 self-start"
              leadingIcon={<LockIcon />}
            >
              Open management
            </Button>
          </section>

          {creatorPass ? <CreatorPassCard pass={creatorPass} /> : null}

          <p className="text-center text-[0.65rem] leading-snug text-ink-muted lg:col-span-2 lg:text-left">
            Preview build — no payment was taken.
            {published.emailSent
              ? hasPin
                ? " A copy of the gift link, PIN and management link was emailed to you."
                : " A copy of the gift link and management link was emailed to you."
              : ""}
          </p>
        </div>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      header={<FlowHeader backTo="/create/plan" backLabel="Plan" step={6} />}
      footer={
        <>
          {publishError ? (
            <p className={cx(ERROR_CLASS, "md:mr-auto")} role="alert">
              {publishError}
            </p>
          ) : null}
          <Button type="submit" form="share-form" fullWidth disabled={publishing}>
            {publishing ? "Publishing…" : "Publish my gift"}
          </Button>
        </>
      }
    >
      <div className="flex w-full flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex max-w-[640px] flex-col gap-1.5">
            <h1 className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]">
              Ready when you are.
            </h1>
            <p className="max-w-[34em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
              Tell us where to send your private management link. No account, no password.
            </p>
          </div>

          <form
            id="share-form"
            className="flex flex-col gap-3 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-5"
            onSubmit={(event) => void handlePublish(event)}
            noValidate
          >
            <div className="flex flex-col gap-1.5">
              <label
                className="text-[0.8125rem] font-semibold leading-tight text-ink"
                htmlFor="sender-email"
              >
                Your email
              </label>
              <input
                ref={emailRef}
                id="sender-email"
                className="h-11 w-full rounded-xl border-[1.5px] border-border-strong bg-surface px-3.5 text-sm text-ink transition-colors placeholder:text-ink-muted/80 hover:border-accent focus:border-accent aria-[invalid=true]:border-danger lg:bg-surface-raised lg:focus:bg-surface"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.currentTarget.value);
                  updateDraft({ senderEmail: event.currentTarget.value });
                  if (emailError) {
                    setEmailError(null);
                  }
                }}
                aria-required="true"
                aria-invalid={emailError ? "true" : undefined}
                aria-describedby={
                  emailError ? "sender-email-error sender-email-helper" : "sender-email-helper"
                }
              />
              {emailError ? (
                <p id="sender-email-error" className={ERROR_CLASS} role="alert">
                  {emailError}
                </p>
              ) : null}
              <p id="sender-email-helper" className="text-[0.72rem] leading-snug text-ink-muted">
                We’ll send your private management link here. Only you can use it.
              </p>
            </div>
          </form>
        </div>

        <aside className="flex min-w-0 flex-col gap-2.5" aria-label="Gift summary">
          <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4 md:p-5">
            <span className="font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent">
              Your little moment
            </span>
            <span className="break-words font-display text-[1.45rem] font-semibold leading-tight tracking-[-0.04em] text-ink md:text-[1.75rem]">
              {names.recipientName}
            </span>
            <span className="text-[0.75rem] leading-snug text-ink-muted">
              {occasionLabel} · from {names.senderName}
            </span>
            <div className="mt-2 flex flex-col border-t border-border">
              <div className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 text-[0.75rem] leading-snug">
                <span className="text-ink-muted">Plan</span>
                <strong className="text-right font-semibold text-ink">
                  {draft.plan === "FULL_MOMENT"
                    ? `${PLAN_NAMES.FULL_MOMENT} · ${fullPrice}`
                    : PLAN_NAMES.FREE}
                </strong>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 text-[0.75rem] leading-snug">
                <span className="text-ink-muted">Keeps for</span>
                <strong className="text-right font-semibold text-ink">
                  {storageDaysForPlan(draft.plan) === 365 ? "1 year" : "30 days"}
                </strong>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.75rem] leading-snug">
                <span className="text-ink-muted">LittleHello branding</span>
                <strong className="text-right font-semibold text-ink">
                  {draft.plan === "FULL_MOMENT" ? "Removed" : "Shown"}
                </strong>
              </div>
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-border bg-surface-raised px-3 py-2.5 text-[0.72rem] leading-snug text-ink [&_svg]:mt-0.5 [&_svg]:shrink-0 [&_svg]:text-accent">
            <LockIcon size={16} aria-hidden="true" />
            <span>
              Anyone with the gift link can open it, so share it only with {names.recipientName}.
            </span>
          </p>

          {draft.plan === "FULL_MOMENT" ? (
            <p
              className="rounded-xl border border-dashed border-border-strong bg-surface px-3 py-2.5 text-[0.72rem] leading-snug text-ink-muted [&_strong]:font-semibold [&_strong]:text-ink"
              role="note"
            >
              <strong>Preview build:</strong> payments aren’t connected yet, so no {fullPrice} is
              taken. Choosing Full moment here only previews the unlocked experience in this
              browser.
            </p>
          ) : null}

          <p className="text-center text-[0.65rem] leading-snug text-ink-muted lg:text-left">
            Preview build — publishing saves this gift in this browser only. No real email is sent.
          </p>
        </aside>
      </div>
    </ScreenLayout>
  );
}
