import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cx } from "../../lib/cx.js";
import { formatClock } from "../../lib/format.js";
import { splitMessageEmoji } from "../../lib/messageEmoji.js";
import { Button } from "../Button/Button.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../Icons.js";
import { Waveform } from "../Waveform/Waveform.js";


export interface GiftCardProps {
  dedication: string;
  playing: boolean;
  ended: boolean;
  currentTimeMs: number;
  durationMs: number;
  levels: readonly number[];
  onToggle: () => void;
  error?: string | null;
  /** Fade the dedication words in over 1.5 s (recipient experience). */
  revealDedication?: boolean;
  /** Tighter card used inside the management workspace. */
  compact?: boolean;
  className?: string;
}

type EmojiStage = "hidden" | "screen" | "inline";

/** White dedication card with waveform and one clear Play / Pause control. */
export function GiftCard({
  dedication,
  playing,
  ended,
  currentTimeMs,
  durationMs,
  levels,
  onToggle,
  error = null,
  revealDedication = false,
  compact = false,
  className,
}: GiftCardProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const playLabel = playing ? "Pause" : ended ? "Replay" : "Play message";
  const playIcon = playing ? <PauseIcon /> : ended ? <ReplayIcon /> : <PlayIcon />;
  const stateAnnouncement = playing
    ? "Playing message"
    : ended
      ? "Message finished"
      : currentTimeMs > 0
        ? "Message paused"
        : "Message ready to play";

  const dedicationClass = compact
    ? "font-display text-[0.95rem] font-semibold leading-[1.18] tracking-[-0.025em] text-ink md:text-[1.35rem]"
    : "font-display text-[1.25rem] font-semibold leading-[1.22] tracking-[-0.03em] text-ink md:text-[1.65rem]";
  const durationLabel = durationMs > 0 ? formatClock(durationMs) : "--:--";
  const { text: dedicationText, emojis: dedicationEmojis } = splitMessageEmoji(dedication);
  const emojiKey = dedicationEmojis.join("|");

  // Recipient view: the attached emoji pops large in the middle of the whole
  // screen first, then settles into the card right after the message.
  const [emojiStage, setEmojiStage] = useState<EmojiStage>(() =>
    revealDedication && dedicationEmojis.length > 0 && !reduceMotion ? "hidden" : "inline",
  );

  useEffect(() => {
    if (!revealDedication || emojiKey.length === 0 || reduceMotion) {
      setEmojiStage("inline");
      return;
    }
    setEmojiStage("hidden");
    const showTimer = window.setTimeout(() => setEmojiStage("screen"), 850);
    const inlineTimer = window.setTimeout(() => setEmojiStage("inline"), 2150);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(inlineTimer);
    };
  }, [revealDedication, reduceMotion, emojiKey]);

  const showInlineEmojis = !revealDedication || emojiStage === "inline";
  const inlineEmojis = dedicationEmojis.map((emoji, index) => {
    const className = "font-emoji ml-0.5 inline-block align-middle text-[1.35em] leading-none";
    if (!revealDedication) {
      return (
        <span
          key={`${emoji}-inline-${index}`}
          className={className}
          data-dedication-emoji="true"
        >
          {emoji}
        </span>
      );
    }
    return (
      <motion.span
        key={`${emoji}-inline-${index}`}
        className={className}
        data-dedication-emoji="true"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.5, y: 4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={
          reduceMotion
            ? { duration: 0.2 }
            : {
                delay: index * 0.06,
                type: "spring",
                stiffness: 460,
                damping: 16,
                mass: 0.6,
              }
        }
      >
        {emoji}
      </motion.span>
    );
  });

  const dedicationContent = (
    <>
      {dedicationText}
      {showInlineEmojis ? inlineEmojis : null}
    </>
  );

  const surprisePortal =
    revealDedication && !reduceMotion && typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {emojiStage === "screen" ? (
              <motion.div
                key="emoji-surprise"
                className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center px-6"
                data-emoji-surprise="true"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.28 } }}
              >
                <motion.div
                  className="flex items-center justify-center gap-2"
                  initial={{ scale: 0.4, y: 20, rotate: -6 }}
                  animate={{ scale: [0.4, 1.18, 1], y: [20, -8, 0], rotate: [-6, 4, 0] }}
                  exit={{
                    scale: 0.35,
                    y: 26,
                    opacity: 0,
                    transition: { duration: 0.28, ease: "easeIn" },
                  }}
                  transition={{ duration: 0.85, times: [0, 0.58, 1], ease: "easeOut" }}
                >
                  {dedicationEmojis.map((emoji, index) => (
                    <motion.span
                      key={`${emoji}-screen-${index}`}
                      className="font-emoji inline-block text-[clamp(5rem,24vw,11rem)] leading-none"
                      initial={{ scale: 0.2, opacity: 0, rotate: -18 }}
                      animate={{ scale: [0.2, 1.32, 1], opacity: 1, rotate: [-18, 7, 0] }}
                      transition={{
                        delay: index * 0.12,
                        duration: 0.72,
                        times: [0, 0.6, 1],
                        ease: "easeOut",
                      }}
                    >
                      {emoji}
                    </motion.span>
                  ))}
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <article
      className={cx(
        "relative z-10 flex flex-col rounded-xl border border-border bg-surface",
        compact ? "gap-1.5 p-2 md:gap-2.5 md:p-4" : "gap-2.5 p-3.5 md:gap-3.5 md:p-5",
        className,
      )}
    >
      {surprisePortal}

      {revealDedication ? (
        <motion.p
          className={dedicationClass}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduceMotion ? 0.3 : 1.5, ease: "easeOut" }}
        >
          {dedicationContent}
        </motion.p>
      ) : (
        <p className={dedicationClass}>{dedicationContent}</p>
      )}

      <span className="h-[3px] w-8 rounded-xl bg-accent-fill" aria-hidden="true" />

      <div className={cx("flex flex-col", compact ? "gap-1.5" : "gap-2")}>
        <Waveform
          className="text-accent-fill"
          levels={levels}
          active={playing}
          bars={36}
          seed={17}
          dense={compact}
        />
        <div className="flex items-center justify-between gap-3">
          <Button
            size="md"
            onClick={onToggle}
            leadingIcon={playIcon}
            aria-label={playing ? "Pause message" : ended ? "Replay message" : "Play message"}
          >
            {playLabel}
          </Button>
          <span
            className="shrink-0 whitespace-nowrap font-mono text-[0.6875rem] font-medium tabular-nums text-ink-muted md:text-xs"
            aria-hidden="true"
          >
            {formatClock(currentTimeMs)} / {durationLabel}
          </span>
        </div>
      </div>

      {error ? (
        <p
          className="rounded-xl bg-danger-soft px-3 py-2 text-[0.75rem] font-medium leading-snug text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <span className="sr-only" role="status" aria-live="polite">
        {stateAnnouncement}
      </span>
    </article>
  );
}
