import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { OCCASION_META, showsBranding } from "@littlehello/shared";
import {
  MELODY_PRELUDE_SECONDS,
  type VoiceSource,
} from "../../lib/audio/giftMixEngine.js";
import { useGiftMix } from "../../lib/audio/useGiftMix.js";
import type { PinVerificationResult } from "../../lib/api.js";
import { cx } from "../../lib/cx.js";
import { GIFT_PIN_LENGTH, normalisePin } from "../../lib/giftPin.js";
import { resolveGiftMelody } from "../../lib/melodyCatalog.js";
import type { Gift } from "../../lib/models.js";
import { occasionMoodStyle } from "../../lib/occasionMood.js";
import { Button } from "../Button/Button.js";
import { Envelope, type EnvelopeStage } from "../Envelope/Envelope.js";
import { ArrowRightIcon, SoundOnIcon } from "../Icons.js";
import { LottieGiftBox } from "../LottieGiftBox/LottieGiftBox.js";
import { ListenContent } from "./ListenContent.js";
import { Wordmark } from "../Wordmark/Wordmark.js";

export interface RecipientMomentProps {
  gift: Gift;
  /** The real recording, or null while it is still loading (never a dummy voice). */
  voice: VoiceSource | null;
  durationHintMs?: number;
  /** True when `voice` is a server-rendered final mix (prelude + ducking baked in). */
  premixed?: boolean;
  /** Embedded in the sender's preview step rather than shown full-screen. */
  embedded?: boolean;
  /** "preview" keeps reply controls visible but non-interactive. */
  mode?: "live" | "preview";
  initialStage?: "arrival" | "listen";
  headingLevel?: 1 | 2;
  /** Optional id for the skip-link / route focus target. */
  id?: string;
  /** Fired on the envelope tap, before audio starts. Never fired by a link preview. */
  onOpen?: () => void;
  /** Server-side PIN verification for API gifts; omitted for demo/mock gifts. */
  onVerifyPin?: (pin: string) => Promise<PinVerificationResult>;
  onMakeOne?: () => void;
}

/**
 * The complete recipient experience. It is mobile-first and becomes a
 * full-width split layout on desktop. Live gifts ask for the 4-digit PIN,
 * play the gift-box Lottie, then cross-fade to listening; the sender preview
 * skips the PIN and opens on the envelope tap. Audio starts only from an
 * explicit tap/submit; nothing autoplays on load.
 */
export function RecipientMoment({
  gift,
  voice,
  durationHintMs,
  premixed = false,
  embedded = false,
  mode = "live",
  initialStage = "arrival",
  headingLevel = 1,
  id,
  onOpen,
  onVerifyPin,
  onMakeOne,
}: RecipientMomentProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const live = mode === "live";
  const [stage, setStage] = useState<"arrival" | "opening" | "box" | "listen">(initialStage);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinChecking, setPinChecking] = useState(false);
  const [openingWithoutPin, setOpeningWithoutPin] = useState(false);
  /** True once the PIN/open check accepted; waits for the real recording to start. */
  const [openAccepted, setOpenAccepted] = useState(false);
  const playedRef = useRef(false);
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const { melody, audioUrl: melodyAudioUrl, musicEnabled } = resolveGiftMelody(gift);
  const hintMs = durationHintMs ?? gift.voiceDurationMs ?? 11_000;
  // Live gifts require the 4-digit PIN unless the sender turned it off.
  const pinRequired = live && gift.pinRequired !== false;

  const mix = useGiftMix({
    melody,
    melodyAudioUrl,
    // A server final mix already contains the melody, prelude and ducking:
    // play it as a single voice track on the full analyser path.
    musicEnabled: premixed ? false : musicEnabled,
    voice,
    voiceVolume: premixed ? 1 : gift.voiceVolume,
    musicVolume: premixed ? 0 : gift.musicVolume,
    durationHintMs: hintMs,
    // The melody starts with the envelope opening, then the voice joins as
    // the card appears — "melody, then voice".
    voicePreludeSeconds: premixed ? 0 : MELODY_PRELUDE_SECONDS,
  });

  const voiceBlob = voice ? voice.blob : null;
  const { unlock: unlockMix, play: playMix } = mix;
  const startPlaybackIfReady = useCallback((): void => {
    if (playedRef.current || !voiceBlob) {
      return;
    }
    playedRef.current = true;
    unlockMix();
    void playMix();
  }, [playMix, unlockMix, voiceBlob]);

  // Live API gifts fetch the real recording only after /open issues an audio
  // token. Start playback the moment that real blob arrives — never before,
  // and never with a placeholder voice.
  useEffect(() => {
    if (openAccepted) {
      startPlaybackIfReady();
    }
  }, [openAccepted, startPlaybackIfReady]);

  useEffect(() => {
    if (stage === "opening") {
      const timer = window.setTimeout(() => setStage("listen"), reduceMotion ? 380 : 1200);
      return () => window.clearTimeout(timer);
    }
    if (stage === "box") {
      // Fallback in case the lazy-loaded box animation completes late or is
      // unavailable; reduced motion moves on quickly while showing the still.
      const timer = window.setTimeout(
        () => setStage("listen"),
        reduceMotion ? 650 : 3200,
      );
      return () => window.clearTimeout(timer);
    }
    return;
  }, [stage, reduceMotion]);

  const handleBoxComplete = useCallback((): void => {
    setStage((previous) => (previous === "box" ? "listen" : previous));
  }, []);

  const handleOpen = (): void => {
    if (stage !== "arrival" || live || !voiceBlob) {
      return;
    }
    // Preview recordings are already in memory: play the real audio inside
    // the tap (unlocking iOS Safari) and show the opening envelope transition.
    startPlaybackIfReady();
    setStage("opening");
    onOpen?.();
  };

  const handleOpenWithoutPin = async (): Promise<void> => {
    if (stage !== "arrival" || !live || openingWithoutPin) {
      return;
    }
    // Unlock the AudioContext synchronously inside the tap so the real
    // recording can play once it finishes loading (iOS Safari).
    unlockMix();
    if (!onVerifyPin) {
      // Local/demo gift without a server check: open straight away.
      setPinError(null);
      setOpenAccepted(true);
      startPlaybackIfReady();
      setStage("box");
      onOpen?.();
      return;
    }
    setOpeningWithoutPin(true);
    setPinError(null);
    try {
      const result = await onVerifyPin("");
      if (!result.ok) {
        setPinError(
          result.message ?? "We couldn’t open this gift right now. Please try again.",
        );
        return;
      }
    } catch {
      setPinError("We couldn’t open this gift right now. Please try again.");
      return;
    } finally {
      setOpeningWithoutPin(false);
    }
    setOpenAccepted(true);
    startPlaybackIfReady();
    setStage("box");
    onOpen?.();
  };

  const handlePinSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (stage !== "arrival" || !live || pinChecking) {
      return;
    }
    const entered = normalisePin(pin);
    if (entered.length !== GIFT_PIN_LENGTH) {
      setPinError(`Enter the ${GIFT_PIN_LENGTH}-digit PIN.`);
      pinInputRef.current?.focus();
      return;
    }
    // Unlock the AudioContext synchronously inside the submit gesture; the
    // real recording starts when its blob arrives, never a dummy voice.
    unlockMix();
    if (onVerifyPin) {
      setPinChecking(true);
      try {
        const result = await onVerifyPin(entered);
        if (!result.ok) {
          setPinError(
            result.message ?? "That PIN doesn’t match this gift. Check it and try again.",
          );
          pinInputRef.current?.focus();
          pinInputRef.current?.select();
          return;
        }
      } catch {
        setPinError("We couldn’t check that PIN right now. Please try again.");
        return;
      } finally {
        setPinChecking(false);
      }
    } else if (entered !== gift.pin) {
      setPinError("That PIN doesn’t match this gift. Check it and try again.");
      pinInputRef.current?.focus();
      pinInputRef.current?.select();
      return;
    }
    setPinError(null);
    setOpenAccepted(true);
    startPlaybackIfReady();
    setStage("box");
    onOpen?.();
  };

  const envelopeStage: EnvelopeStage =
    stage === "arrival" ? "closed" : stage === "opening" ? "opening" : "open";
  const branded = showsBranding(gift.plan);
  const occasionLabel = OCCASION_META[gift.occasion].label;
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const exitDuration = reduceMotion ? 0.16 : 0.34;
  const enterDuration = reduceMotion ? 0.2 : 0.46;
  const Host = embedded ? "div" : "main";

  const columnBase = embedded
    ? "mx-auto flex w-full flex-1 flex-col gap-1.5 px-3.5 py-2.5 md:gap-3 md:px-5 md:py-5"
    : "mx-auto flex w-full flex-1 flex-col gap-3 px-4 pt-3 pb-4 md:gap-4 md:px-10 md:pt-4 md:pb-5 lg:px-16";
  const stageSize = embedded ? "min-h-[360px] md:min-h-[430px]" : "min-h-dvh";

  return (
    <Host
      id={id}
      tabIndex={id ? -1 : undefined}
      className={cx(
        "relative w-full bg-bg text-ink outline-none",
        embedded
          ? "min-h-[360px] overflow-hidden rounded-xl border border-border bg-bg md:min-h-[430px]"
          : "min-h-dvh",
      )}
      style={occasionMoodStyle(gift.occasion)}
      data-occasion={gift.occasion}
      data-mood={gift.occasion}
      data-mode={mode}
      data-plan={gift.plan}
    >
      <AnimatePresence mode="wait" initial={false}>
        {stage !== "listen" ? (
          stage === "box" ? (
            <motion.div
              key="box"
              className={cx(
                "flex w-full flex-col items-center justify-center bg-[radial-gradient(540px_340px_at_50%_45%,var(--mood-glow)_0%,transparent_68%)] px-4 text-center text-ink",
                stageSize,
              )}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: enterDuration, ease: "easeOut" }}
            >
              <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6">
                <LottieGiftBox
                  size={embedded ? 160 : 216}
                  onComplete={reduceMotion ? undefined : handleBoxComplete}
                />
                <p className="font-mono text-[0.65rem] font-medium uppercase leading-none tracking-[0.12em] text-ink-muted">
                  Opening your little moment…
                </p>
              </div>
            </motion.div>
          ) : (
          <motion.div
            key="arrival"
            className={cx(
              "flex w-full flex-col bg-[radial-gradient(540px_340px_at_85%_32%,var(--mood-glow)_0%,transparent_64%)] text-ink",
              stageSize,
            )}
            exit={{ opacity: 0 }}
            transition={{ duration: exitDuration, ease: "easeOut" }}
          >
            <div
              className={cx(
                columnBase,
                embedded
                  ? "max-w-none"
                  : "max-w-[480px] md:max-w-none",
                "grid grid-cols-1 grid-rows-[auto_auto_auto_auto_minmax(20px,1fr)] content-start md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:grid-rows-[auto_auto_auto_auto] md:content-center md:gap-x-8 md:gap-y-0",
              )}
            >
              <div className="col-start-1 row-start-1 flex min-h-7 items-center md:mb-4">
                {branded ? (
                  <Wordmark link={false} />
                ) : (
                  <span className="font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent">
                    {occasionLabel} moment
                  </span>
                )}
              </div>

              <Heading
                className={cx(
                  "col-start-1 row-start-2 mx-auto mt-1 max-w-[13em] text-center font-display font-bold text-ink [overflow-wrap:anywhere] md:mx-0 md:mt-0 md:max-w-[11.5ch] md:justify-self-start md:text-left md:tracking-[-0.05em]",
                  embedded
                    ? "text-[1.45rem] leading-[1.05] tracking-[-0.035em] md:text-[clamp(1.9rem,3.2vw,2.9rem)] md:leading-[0.98]"
                    : "text-[clamp(1.7rem,7.9vw,2.25rem)] leading-[1.02] tracking-[-0.04em] md:text-[clamp(2.4rem,4.6vw,4.6rem)] md:leading-[0.95]",
                )}
              >
                {gift.recipientName}, someone made this for you.
              </Heading>

              <Envelope
                stage={envelopeStage}
                floating
                className={cx(
                  "col-start-1 row-start-3 mx-auto mt-1 md:col-start-2 md:row-span-3 md:row-start-2 md:mx-0 md:mt-0 md:w-full md:self-center md:justify-self-center",
                  embedded
                    ? "w-[min(42vw,140px)] md:max-w-[260px]"
                    : "w-[min(50vw,180px)] md:max-w-[360px]",
                )}
              />

              <p className="col-start-1 row-start-4 mx-auto mt-0.5 inline-flex items-center justify-center gap-2 font-mono text-[0.6875rem] font-medium leading-snug tracking-[0.02em] text-ink-muted [&_svg]:shrink-0 [&_svg]:text-accent md:row-start-3 md:mt-4 md:justify-self-start md:text-[0.75rem]">
                <SoundOnIcon size={16} />
                Turn your sound on
              </p>

              <div className="col-start-1 row-start-5 mt-2 w-full self-end pt-1 md:row-start-4 md:mt-4 md:max-w-[280px] md:self-start md:justify-self-start md:pt-0">
                {pinRequired ? (
                  <form
                    className="flex w-full flex-col gap-2"
                    onSubmit={(event) => void handlePinSubmit(event)}
                    noValidate
                  >
                    <div className="flex flex-col gap-1">
                      <label
                        className="font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.1em] text-ink-muted"
                        htmlFor="gift-pin"
                      >
                        PIN to open
                      </label>
                      <input
                        ref={pinInputRef}
                        id="gift-pin"
                        name="pin"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]*"
                        maxLength={GIFT_PIN_LENGTH}
                        value={pin}
                        onChange={(event) => {
                          setPin(normalisePin(event.currentTarget.value));
                          if (pinError) {
                            setPinError(null);
                          }
                        }}
                        placeholder="••••"
                        aria-required="true"
                        aria-invalid={pinError ? "true" : undefined}
                        aria-describedby={pinError ? "gift-pin-error gift-pin-helper" : "gift-pin-helper"}
                        className="h-11 w-full rounded-xl border-[1.5px] border-border-strong bg-surface px-3 text-center font-mono text-[1.05rem] font-semibold tracking-[0.35em] text-ink transition-colors placeholder:text-ink-muted/60 focus:border-accent aria-[invalid=true]:border-danger"
                      />
                      <p id="gift-pin-helper" className="text-[0.68rem] leading-snug text-ink-muted">
                        Enter the 4-digit PIN you were sent.
                      </p>
                    </div>
                    {pinError ? (
                      <p
                        id="gift-pin-error"
                        className="text-[0.72rem] font-semibold leading-snug text-danger"
                        role="alert"
                      >
                        {pinError}
                      </p>
                    ) : null}
                    <Button
                      type="submit"
                      fullWidth
                      disabled={pinChecking || pin.length !== GIFT_PIN_LENGTH}
                      trailingIcon={<ArrowRightIcon />}
                    >
                      {pinChecking ? "Checking…" : "Open your gift"}
                    </Button>
                  </form>
                ) : (
                  <div className="flex w-full flex-col gap-2">
                    <Button
                      type="button"
                      fullWidth
                      onClick={() => {
                        if (live) {
                          void handleOpenWithoutPin();
                        } else {
                          handleOpen();
                        }
                      }}
                      disabled={stage !== "arrival" || openingWithoutPin || (!live && !voiceBlob)}
                      trailingIcon={<ArrowRightIcon />}
                    >
                      {stage === "arrival" && !openingWithoutPin
                        ? "Open your gift"
                        : "Opening…"}
                    </Button>
                    {live ? (
                      <>
                        <p
                          id="gift-open-helper"
                          className="text-[0.68rem] leading-snug text-ink-muted"
                        >
                          No PIN needed for this gift.
                        </p>
                        {pinError ? (
                          <p
                            id="gift-pin-error"
                            className="text-[0.72rem] font-semibold leading-snug text-danger"
                            role="alert"
                          >
                            {pinError}
                          </p>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
          )
        ) : (
          <motion.div
            key="listen"
            className={cx(
              "flex w-full flex-col bg-[radial-gradient(600px_360px_at_6%_-8%,var(--mood-glow-soft)_0%,transparent_60%)] text-ink",
              stageSize,
            )}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: enterDuration, ease: "easeOut" }}
          >
            <ListenContent
              gift={gift}
              mix={mix}
              embedded={embedded}
              live={live}
              branded={branded}
              occasionLabel={occasionLabel}
              Heading={Heading}
              recipientPin={pin}
              onMakeOne={onMakeOne}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </Host>
  );
}

