import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link } from "react-router";
import { OCCASION_META, resolveGiftTemplate, showsBranding, type GiftTemplate } from "@littlehello/shared";
import {
  giftImageUrl,
  loadGiftContributionAudio,
  type PinVerificationResult,
} from "../../lib/api.js";
import type { GiftMixController } from "../../lib/audio/useGiftMix.js";
import { cx } from "../../lib/cx.js";
import { formatClock } from "../../lib/format.js";
import { GIFT_PIN_LENGTH, normalisePin } from "../../lib/giftPin.js";
import type { Gift, GroupContribution } from "../../lib/models.js";
import { occasionMoodStyle } from "../../lib/occasionMood.js";
import { Button } from "../Button/Button.js";
import { Envelope } from "../Envelope/Envelope.js";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  SoundOnIcon,
} from "../Icons.js";
import { LottieConfetti } from "../LottieConfetti/LottieConfetti.js";
import { LottieGiftBox } from "../LottieGiftBox/LottieGiftBox.js";
import { Wordmark } from "../Wordmark/Wordmark.js";
import { CelebrationTemplate } from "./templates/CelebrationTemplate.js";
import { LoveLetterTemplate } from "./templates/LoveLetterTemplate.js";
import { LuxuryGiftTemplate } from "./templates/LuxuryGiftTemplate.js";
import { MemoryScrapbookTemplate } from "./templates/MemoryScrapbookTemplate.js";
import { MusicPlayerTemplate } from "./templates/MusicPlayerTemplate.js";

export interface GroupListenMomentProps {
  gift: Gift;
  id?: string;
  /** "preview" opens straight to the listening view without requiring a PIN. */
  mode?: "live" | "preview";
  /** Optional custom audio loader (used by creator preview before publishing). */
  loadAudioOverride?: (contributionId: string) => Promise<Blob | null>;
  onVerifyPin?: (pin: string) => Promise<PinVerificationResult>;
}

/**
 * Recipient experience for a published Group Voice Surprise.
 *
 * Reuses LittleHello's arrival envelope, optional PIN check, and Lottie
 * gift-box transition, then reveals a continuous "Play all" listening player
 * alongside individual contributor cards with optional photos & dedications.
 */
export function GroupListenMoment({
  gift,
  id,
  mode = "live",
  loadAudioOverride,
  onVerifyPin,
}: GroupListenMomentProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const contributions: GroupContribution[] = gift.contributions ?? [];
  const occasionLabel = OCCASION_META[gift.occasion].label;
  const branded = showsBranding(gift.plan);
  const templateId: GiftTemplate = resolveGiftTemplate(gift.template);
  const pinRequired = mode === "live" && gift.pinRequired !== false;

  const isDark = templateId === "music_player" || templateId === "luxury_gift";
  const theme = {
    love_letter: {
      page: "bg-[#fbf4e9] text-[#2d1e17]",
      card: "border-[#e3d2bc] bg-[#fffaf2] text-[#2d1e17]",
      item: "border-[#e3d2bc] bg-[#fffaf2] hover:border-[#c2410c]",
      itemActive: "border-[#c2410c] bg-[#fff1e8]",
      accentText: "text-[#c2410c]",
      mutedText: "text-[#7a6051]",
      barBg: "bg-[#eadbc9]",
      barFill: "bg-[#c2410c]",
      avatarBg: "bg-[#fff1e8] text-[#c2410c]",
      headingFont: "font-serif italic",
      glow: "bg-[radial-gradient(600px_360px_at_6%_-8%,rgba(194,65,12,0.12)_0%,transparent_60%)]",
    },
    music_player: {
      page: "bg-[#141110] text-[#faf7f4]",
      card: "border-white/10 bg-[#1e1a18] text-[#faf7f4]",
      item: "border-white/10 bg-[#1e1a18] hover:border-[#f25a1c]",
      itemActive: "border-[#f25a1c] bg-[#f25a1c]/15",
      accentText: "text-[#f25a1c]",
      mutedText: "text-white/65",
      barBg: "bg-white/10",
      barFill: "bg-[#f25a1c]",
      avatarBg: "bg-[#f25a1c]/20 text-[#f25a1c]",
      headingFont: "font-display",
      glow: "bg-[radial-gradient(600px_360px_at_15%_5%,rgba(242,90,28,0.22)_0%,transparent_62%)]",
    },
    memory_scrapbook: {
      page: "bg-[#f5ede2] text-[#1c1612]",
      card: "border-[#dfd2c0] bg-white text-[#1c1612] shadow-[0_12px_28px_rgba(28,22,18,0.1)]",
      item: "border-[#dfd2c0] bg-white hover:border-[#e0531f]",
      itemActive: "border-[#e0531f] bg-[#fff4c9]",
      accentText: "text-[#e0531f]",
      mutedText: "text-[#6e5a4b]",
      barBg: "bg-[#efe5d8]",
      barFill: "bg-[#e0531f]",
      avatarBg: "bg-[#fff4c9] text-[#75622a]",
      headingFont: "font-display",
      glow: "bg-[radial-gradient(600px_360px_at_80%_0%,rgba(224,83,31,0.12)_0%,transparent_60%)]",
    },
    luxury_gift: {
      page: "bg-[#0e0c0a] text-[#f9f3e3]",
      card: "border-[#d4af37]/45 bg-[#15120e] text-[#f9f3e3] shadow-[0_20px_50px_rgba(0,0,0,0.45)]",
      item: "border-[#d4af37]/25 bg-[#15120e] hover:border-[#d4af37]",
      itemActive: "border-[#d4af37] bg-[#d4af37]/15",
      accentText: "text-[#d4af37]",
      mutedText: "text-[#c7b892]",
      barBg: "bg-white/10",
      barFill: "bg-gradient-to-r from-[#b89225] via-[#f1d57d] to-[#d4af37]",
      avatarBg: "bg-[#d4af37]/20 text-[#d4af37]",
      headingFont: "font-serif",
      glow: "bg-[radial-gradient(640px_380px_at_50%_0%,rgba(212,175,55,0.16)_0%,transparent_65%)]",
    },
    celebration: {
      page: "bg-[#fff8f1] text-[#14100d]",
      card: "border-2 border-[#f25a1c]/30 bg-white text-[#14100d] shadow-[0_14px_34px_rgba(242,90,28,0.12)]",
      item: "border-[#fde1c8] bg-white hover:border-[#f25a1c]",
      itemActive: "border-[#f25a1c] bg-[#fff5eb]",
      accentText: "text-[#f25a1c]",
      mutedText: "text-[#785c4b]",
      barBg: "bg-[#f6e0cc]",
      barFill: "bg-gradient-to-r from-[#f25a1c] via-[#f59e0b] to-[#ec4899]",
      avatarBg: "bg-[#fef3c7] text-[#92400e]",
      headingFont: "font-display",
      glow: "bg-[radial-gradient(500px_300px_at_88%_12%,rgba(242,90,28,0.18)_0%,transparent_65%)]",
    },
    classic: {
      page: "bg-bg text-ink",
      card: "border-border bg-surface text-ink",
      item: "border-border bg-surface hover:border-accent/60",
      itemActive: "border-accent-fill bg-accent-soft",
      accentText: "text-accent",
      mutedText: "text-ink-muted",
      barBg: "bg-bg",
      barFill: "bg-accent-fill",
      avatarBg: "bg-accent-soft text-accent",
      headingFont: "font-display",
      glow: "bg-[radial-gradient(600px_360px_at_6%_-8%,var(--mood-glow-soft)_0%,transparent_60%)]",
    },
  }[templateId];

  const [stage, setStage] = useState<"arrival" | "box" | "listen">(
    mode === "preview" ? "listen" : "arrival",
  );
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinChecking, setPinChecking] = useState(false);
  const [openingWithoutPin, setOpeningWithoutPin] = useState(false);
  const [audioToken, setAudioToken] = useState<string | null>(null);

  // Playback state
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [continuousMode, setContinuousMode] = useState(true);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [loadingTrackId, setLoadingTrackId] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const [endedAll, setEndedAll] = useState(false);
  const [confettiVisible, setConfettiVisible] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const continuousRef = useRef(continuousMode);
  continuousRef.current = continuousMode;

  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      audioRef.current?.pause();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (stage === "box") {
      const timer = window.setTimeout(() => setStage("listen"), reduceMotion ? 500 : 2800);
      return () => window.clearTimeout(timer);
    }
    return;
  }, [stage, reduceMotion]);

  const handleBoxComplete = useCallback((): void => {
    setStage((prev) => (prev === "box" ? "listen" : prev));
  }, []);

  const loadTrackUrl = useCallback(
    async (contributionId: string): Promise<string> => {
      const cached = urlCacheRef.current.get(contributionId);
      if (cached) {
        return cached;
      }
      const blob = loadAudioOverride
        ? await loadAudioOverride(contributionId)
        : await loadGiftContributionAudio(gift.id, contributionId, { audioToken });
      if (!blob) {
        throw new Error("Voice recording not found.");
      }
      const url = URL.createObjectURL(blob);
      urlCacheRef.current.set(contributionId, url);
      return url;
    },
    [gift.id, audioToken, loadAudioOverride],
  );

  const playTrackAt = useCallback(
    async (index: number, autoContinuous: boolean): Promise<void> => {
      const target = contributions[index];
      if (!target) {
        return;
      }
      audioRef.current?.pause();
      setActiveIndex(index);
      setContinuousMode(autoContinuous);
      continuousRef.current = autoContinuous;
      setEndedAll(false);
      setPlayError(null);
      setCurrentTimeMs(0);
      setDurationMs(target.audioDurationMs);
      setLoadingTrackId(target.id);

      try {
        const url = await loadTrackUrl(target.id);
        const element = new Audio(url);
        audioRef.current = element;

        element.ontimeupdate = () => {
          setCurrentTimeMs(Math.round(element.currentTime * 1000));
        };
        element.onloadedmetadata = () => {
          if (Number.isFinite(element.duration) && element.duration > 0) {
            setDurationMs(Math.round(element.duration * 1000));
          }
        };
        element.onended = () => {
          if (continuousRef.current && index + 1 < contributions.length) {
            void playTrackAt(index + 1, true);
          } else {
            setPlaying(false);
            if (index + 1 >= contributions.length) {
              setEndedAll(true);
              if (!reduceMotion) {
                setConfettiVisible(true);
                window.setTimeout(() => setConfettiVisible(false), 2400);
              }
            }
          }
        };
        element.onerror = () => {
          setPlaying(false);
          setLoadingTrackId(null);
          setPlayError("We couldn’t play this recording right now.");
        };

        setLoadingTrackId(null);
        setPlaying(true);
        await element.play();
      } catch (err) {
        setLoadingTrackId(null);
        setPlaying(false);
        setPlayError(err instanceof Error ? err.message : "Could not load this recording.");
      }
    },
    [contributions, loadTrackUrl, reduceMotion],
  );

  const togglePlayPause = (): void => {
    if (playing) {
      audioRef.current?.pause();
      setPlaying(false);
      return;
    }
    if (audioRef.current && !endedAll && currentTimeMs > 0) {
      void audioRef.current.play();
      setPlaying(true);
      return;
    }
    void playTrackAt(endedAll ? 0 : activeIndex, true);
  };

  const handlePinSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (stage !== "arrival" || pinChecking) {
      return;
    }
    const entered = normalisePin(pin);
    if (entered.length !== GIFT_PIN_LENGTH) {
      setPinError(`Enter the ${GIFT_PIN_LENGTH}-digit PIN.`);
      pinInputRef.current?.focus();
      return;
    }
    if (!onVerifyPin) {
      setStage("box");
      return;
    }
    setPinChecking(true);
    setPinError(null);
    try {
      const result = await onVerifyPin(entered);
      if (!result.ok) {
        setPinError(result.message ?? "That PIN doesn’t match this gift.");
        pinInputRef.current?.focus();
        pinInputRef.current?.select();
        return;
      }
      setAudioToken(result.audioToken);
      setStage("box");
    } catch {
      setPinError("We couldn’t check that PIN right now. Please try again.");
    } finally {
      setPinChecking(false);
    }
  };

  const handleOpenWithoutPin = async (): Promise<void> => {
    if (stage !== "arrival" || openingWithoutPin) {
      return;
    }
    if (!onVerifyPin) {
      setStage("box");
      return;
    }
    setOpeningWithoutPin(true);
    setPinError(null);
    try {
      const result = await onVerifyPin("");
      if (!result.ok) {
        setPinError(result.message ?? "We couldn’t open this gift right now.");
        return;
      }
      setAudioToken(result.audioToken);
      setStage("box");
    } catch {
      setPinError("We couldn’t open this gift right now. Please try again.");
    } finally {
      setOpeningWithoutPin(false);
    }
  };

  const active = contributions[activeIndex] ?? null;
  const effectiveDurationMs = durationMs || active?.audioDurationMs || 1;
  const progressPct = Math.min(100, Math.round((currentTimeMs / effectiveDurationMs) * 100));
  const totalDurationMs = contributions.reduce((sum, item) => sum + item.audioDurationMs, 0);

  // Adapter so Group Voice Surprise reuses the exact same recipient template
  // components as "Make a little moment" (spinning vinyl, wax seal, Polaroids,
  // gold frame, confetti).
  const groupMix: GiftMixController = {
    playing,
    ended: endedAll,
    currentTimeMs,
    durationMs: effectiveDurationMs,
    levels: [],
    error: playError,
    unlock: () => {},
    play: async () => {
      if (playing) {
        return;
      }
      if (audioRef.current && !endedAll && currentTimeMs > 0) {
        await audioRef.current.play();
        setPlaying(true);
        return;
      }
      await playTrackAt(endedAll ? 0 : activeIndex, true);
    },
    pause: () => {
      audioRef.current?.pause();
      setPlaying(false);
    },
    toggle: async () => {
      togglePlayPause();
    },
  };

  const memoryImages = contributions
    .map((item) => item.imageUrl)
    .filter((url): url is string => Boolean(url));

  const templateHeader = (
    <div className="flex items-center justify-between gap-3">
      {branded ? (
        <Wordmark link={false} />
      ) : (
        <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em] text-accent">
          {occasionLabel} · Group Surprise
        </span>
      )}
      <span className="font-mono text-[0.625rem] uppercase tracking-[0.08em] opacity-75">
        {contributions.length} voice{contributions.length === 1 ? "" : "s"} ·{" "}
        {formatClock(totalDurationMs)}
      </span>
    </div>
  );

  const groupPlaylistPanel = (
    <section className="flex flex-col gap-2.5" aria-label="Individual voice recordings">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[0.625rem] font-semibold uppercase tracking-[0.11em] opacity-80">
          Voices in this surprise
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => void playTrackAt(activeIndex - 1, continuousMode)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-current/20 opacity-80 hover:opacity-100 disabled:opacity-30"
            aria-label="Previous voice"
          >
            <ArrowLeftIcon size={14} />
          </button>
          <button
            type="button"
            disabled={activeIndex + 1 >= contributions.length}
            onClick={() => void playTrackAt(activeIndex + 1, continuousMode)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-current/20 opacity-80 hover:opacity-100 disabled:opacity-30"
            aria-label="Next voice"
          >
            <ArrowRightIcon size={14} />
          </button>
        </div>
      </div>
      <ol className="flex flex-col gap-2">
        {contributions.map((item, idx) => {
          const isActive = idx === activeIndex;
          const isPlayingThis = isActive && playing;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  if (isPlayingThis) {
                    audioRef.current?.pause();
                    setPlaying(false);
                  } else {
                    void playTrackAt(idx, false);
                  }
                }}
                className={cx(
                  "flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                  isActive
                    ? "border-[#f25a1c] bg-[#f25a1c]/12"
                    : "border-current/15 bg-current/[0.03] hover:border-[#f25a1c]/60",
                )}
              >
                {item.imageUrl ? (
                  <img
                    src={giftImageUrl(item.imageUrl, 120)}
                    alt={item.displayName}
                    className="h-9 w-9 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f25a1c]/20 font-display text-xs font-bold text-[#f25a1c]">
                    {item.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-xs font-semibold">
                      {idx + 1}. {item.displayName}
                    </span>
                    <span className="shrink-0 font-mono text-[0.58rem] tabular-nums opacity-70">
                      {formatClock(item.audioDurationMs)}
                    </span>
                  </div>
                  {item.dedication ? (
                    <p className="truncate text-[0.68rem] opacity-75">“{item.dedication}”</p>
                  ) : null}
                </div>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f25a1c] text-white">
                  {isPlayingThis ? <PauseIcon size={11} /> : <PlayIcon size={11} />}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );

  const makeOneLink = (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[0.8125rem] font-semibold no-underline transition-colors hover:bg-accent-soft [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-accent"
    >
      Make one for someone
      <ArrowRightIcon aria-hidden="true" />
    </Link>
  );

  const templateProps = {
    gift,
    mix: groupMix,
    embedded: mode === "preview",
    live: mode === "live",
    branded,
    occasionLabel,
    Heading: "h1" as const,
    memoryImages,
    memoryVisible: true,
    reduceMotion,
    header: templateHeader,
    replyContent: groupPlaylistPanel,
    makeOneLink,
    panelOpen: false,
  };

  return (
    <main
      id={id}
      tabIndex={id ? -1 : undefined}
      className={cx("relative min-h-dvh w-full outline-none", theme.page)}
      style={occasionMoodStyle(gift.occasion)}
      data-occasion={gift.occasion}
      data-template={templateId}
      data-kind="GROUP"
    >
      <AnimatePresence mode="wait" initial={false}>
        {stage === "arrival" ? (
          <motion.div
            key="arrival"
            className="flex min-h-dvh w-full flex-col bg-[radial-gradient(540px_340px_at_85%_32%,var(--mood-glow)_0%,transparent_64%)]"
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.15 : 0.3 }}
          >
            <div className="mx-auto grid w-full max-w-[480px] flex-1 grid-cols-1 content-center gap-4 px-4 py-6 md:max-w-none md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] md:gap-x-8 md:px-10 lg:px-16">
              <div className="flex flex-col gap-3 md:justify-center">
                {branded ? (
                  <Wordmark link={false} />
                ) : (
                  <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em] text-accent">
                    {occasionLabel} · Group Voice Surprise
                  </span>
                )}
                <h1 className="max-w-[12ch] text-[clamp(1.75rem,8vw,2.4rem)] font-bold leading-[1.02] tracking-[-0.04em] text-ink md:text-[clamp(2.4rem,4.6vw,4.3rem)] md:leading-[0.95]">
                  {gift.recipientName}, {contributions.length}{" "}
                  {contributions.length === 1 ? "person" : "people"} recorded a surprise for you.
                </h1>
                <p className="inline-flex items-center gap-2 font-mono text-[0.72rem] text-ink-muted [&_svg]:text-accent">
                  <SoundOnIcon size={16} />
                  Turn your sound on
                </p>

                <div className="mt-2 w-full max-w-[300px]">
                  {pinRequired ? (
                    <form
                      className="flex flex-col gap-2"
                      onSubmit={(e) => void handlePinSubmit(e)}
                      noValidate
                    >
                      <label
                        htmlFor="group-gift-pin"
                        className="font-mono text-[0.58rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
                      >
                        PIN to open
                      </label>
                      <input
                        ref={pinInputRef}
                        id="group-gift-pin"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={GIFT_PIN_LENGTH}
                        value={pin}
                        onChange={(e) => {
                          setPin(normalisePin(e.currentTarget.value));
                          if (pinError) {
                            setPinError(null);
                          }
                        }}
                        placeholder="••••"
                        className="h-11 w-full rounded-xl border-[1.5px] border-border-strong bg-surface px-3 text-center font-mono text-[1.05rem] font-semibold tracking-[0.35em] text-ink focus:border-accent"
                      />
                      {pinError ? (
                        <p className="text-xs font-semibold text-danger" role="alert">
                          {pinError}
                        </p>
                      ) : null}
                      <Button
                        type="submit"
                        fullWidth
                        disabled={pinChecking || pin.length !== GIFT_PIN_LENGTH}
                        trailingIcon={<ArrowRightIcon />}
                      >
                        {pinChecking ? "Checking…" : "Open your surprise"}
                      </Button>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <Button
                        type="button"
                        fullWidth
                        disabled={openingWithoutPin}
                        onClick={() => void handleOpenWithoutPin()}
                        trailingIcon={<ArrowRightIcon />}
                      >
                        {openingWithoutPin ? "Opening…" : "Open your surprise"}
                      </Button>
                      {pinError ? (
                        <p className="text-xs font-semibold text-danger" role="alert">
                          {pinError}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center">
                <Envelope stage="closed" floating className="w-[min(52vw,200px)] md:max-w-[340px]" />
              </div>
            </div>
          </motion.div>
        ) : stage === "box" ? (
          <motion.div
            key="box"
            className="flex min-h-dvh w-full flex-col items-center justify-center bg-[radial-gradient(540px_340px_at_50%_45%,var(--mood-glow)_0%,transparent_68%)] px-4 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <LottieGiftBox
              size={210}
              onComplete={reduceMotion ? undefined : handleBoxComplete}
            />
            <p className="mt-3 font-mono text-[0.65rem] font-medium uppercase tracking-[0.12em] text-ink-muted">
              Opening everyone’s voices…
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="listen"
            className={cx("relative flex min-h-dvh w-full flex-col", templateId === "classic" && theme.glow)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {confettiVisible && !reduceMotion ? <LottieConfetti /> : null}
            {templateId === "love_letter" ? (
              <LoveLetterTemplate {...templateProps} />
            ) : templateId === "music_player" ? (
              <MusicPlayerTemplate {...templateProps} />
            ) : templateId === "memory_scrapbook" ? (
              <MemoryScrapbookTemplate {...templateProps} />
            ) : templateId === "luxury_gift" ? (
              <LuxuryGiftTemplate {...templateProps} />
            ) : templateId === "celebration" ? (
              <CelebrationTemplate {...templateProps} />
            ) : (
            <div className="mx-auto flex w-full max-w-[920px] flex-1 flex-col gap-5 px-4 py-5 md:px-10 md:py-7">
              <div className="flex items-center justify-between gap-3">
                <div className={cx(isDark && "[&_*]:text-[#faf7f4]")}>
                  {branded ? (
                    <Wordmark link={false} />
                  ) : (
                    <span className={cx("font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em]", theme.accentText)}>
                      {occasionLabel} · Group Surprise
                    </span>
                  )}
                </div>
                <span className={cx("font-mono text-[0.625rem] uppercase tracking-[0.08em]", theme.mutedText)}>
                  {contributions.length} voice{contributions.length === 1 ? "" : "s"} ·{" "}
                  {formatClock(totalDurationMs)}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h1 className={cx("text-[clamp(1.65rem,6.5vw,2.6rem)] font-bold leading-tight tracking-[-0.03em]", theme.headingFont)}>
                  For {gift.recipientName}, from everyone
                </h1>
                <p className={cx("max-w-[44em] text-sm", theme.mutedText)}>
                  “{gift.dedication}” — organized by {gift.senderName}
                </p>
              </div>

              {/* Continuous player */}
              {active ? (
                <section
                  className={cx("flex flex-col gap-4 rounded-2xl border p-5 shadow-sm md:p-6", theme.card)}
                  aria-label="Continuous group listening player"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {active.imageUrl ? (
                      <img
                        src={giftImageUrl(active.imageUrl, 360)}
                        alt={active.displayName}
                        className="h-24 w-24 shrink-0 rounded-2xl border border-current/15 object-cover sm:h-28 sm:w-28"
                      />
                    ) : (
                      <div className={cx("flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl font-display text-2xl font-bold sm:h-24 sm:w-24", theme.avatarBg)}>
                        {active.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className={cx("font-mono text-[0.6rem] font-medium uppercase tracking-[0.11em]", theme.accentText)}>
                        Voice {activeIndex + 1} of {contributions.length}
                        {continuousMode ? " · Continuous play" : ""}
                      </span>
                      <h2 className={cx("mt-0.5 text-2xl font-bold leading-tight", theme.headingFont)}>
                        {active.displayName}
                      </h2>
                      {active.dedication ? (
                        <p className={cx("mt-1 text-sm leading-snug", theme.mutedText)}>
                          “{active.dedication}”
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="flex flex-col gap-1.5">
                    <div className={cx("h-2 w-full overflow-hidden rounded-full", theme.barBg)}>
                      <div
                        className={cx("h-full rounded-full transition-[width] duration-150", theme.barFill)}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className={cx("flex justify-between font-mono text-[0.65rem] tabular-nums", theme.mutedText)}>
                      <span>{formatClock(currentTimeMs)}</span>
                      <span>{formatClock(effectiveDurationMs)}</span>
                    </div>
                  </div>

                  {playError ? (
                    <p className="text-xs font-semibold text-danger" role="alert">
                      {playError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
                    <button
                      type="button"
                      disabled={activeIndex === 0}
                      onClick={() => void playTrackAt(activeIndex - 1, continuousMode)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border-strong bg-bg text-ink disabled:opacity-35"
                      aria-label="Previous voice"
                    >
                      <ArrowLeftIcon size={18} />
                    </button>
                    <Button
                      type="button"
                      onClick={togglePlayPause}
                      leadingIcon={
                        endedAll ? (
                          <ReplayIcon size={18} />
                        ) : playing ? (
                          <PauseIcon size={18} />
                        ) : (
                          <PlayIcon size={18} />
                        )
                      }
                      className="min-w-[170px]"
                    >
                      {loadingTrackId
                        ? "Loading…"
                        : endedAll
                          ? "Play all again"
                          : playing
                            ? "Pause"
                            : "Play all voices"}
                    </Button>
                    <button
                      type="button"
                      disabled={activeIndex + 1 >= contributions.length}
                      onClick={() => void playTrackAt(activeIndex + 1, continuousMode)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border-strong bg-bg text-ink disabled:opacity-35"
                      aria-label="Next voice"
                    >
                      <ArrowRightIcon size={18} />
                    </button>
                  </div>
                </section>
              ) : null}

              {/* Individual recordings list */}
              <section className="flex flex-col gap-2.5" aria-label="Individual voice recordings">
                <h2 className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em] text-ink-muted">
                  Individual messages
                </h2>
                <ol className="grid gap-2.5 sm:grid-cols-2">
                  {contributions.map((item, idx) => {
                    const isActive = idx === activeIndex;
                    const isPlayingThis = isActive && playing;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (isPlayingThis) {
                              audioRef.current?.pause();
                              setPlaying(false);
                            } else {
                              void playTrackAt(idx, false);
                            }
                          }}
                          className={cx(
                            "flex w-full items-center gap-3 rounded-xl border-[1.5px] p-3 text-left transition-colors",
                            isActive ? theme.itemActive : theme.item,
                          )}
                        >
                          {item.imageUrl ? (
                            <img
                              src={giftImageUrl(item.imageUrl, 160)}
                              alt={item.displayName}
                              className="h-12 w-12 shrink-0 rounded-xl border border-border object-cover"
                            />
                          ) : (
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bg font-display text-base font-bold text-accent">
                              {item.displayName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-display text-sm font-semibold text-ink">
                                {idx + 1}. {item.displayName}
                              </span>
                              <span className="shrink-0 font-mono text-[0.62rem] tabular-nums text-ink-muted">
                                {formatClock(item.audioDurationMs)}
                              </span>
                            </div>
                            {item.dedication ? (
                              <p className="truncate text-xs text-ink-muted">“{item.dedication}”</p>
                            ) : (
                              <p className="text-[0.7rem] text-ink-muted">Tap to listen</p>
                            )}
                          </div>
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
                            {isPlayingThis ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <div className="mt-auto flex justify-center pt-3">
                <Link
                  to="/"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[0.8125rem] font-semibold text-ink no-underline transition-colors hover:bg-accent-soft hover:text-accent-strong [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-accent"
                >
                  Make one for someone
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </div>
            </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
