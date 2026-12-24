import { useReducedMotion } from "motion/react";
import { restingLevels, WAVEFORM_BARS } from "../../lib/audio/analyser.js";
import { cx } from "../../lib/cx.js";

export interface WaveformProps {
  /** Live or frozen bar heights, each 0..1. Missing values fall back to a still contour. */
  levels?: readonly number[] | null;
  /** True while audio is actively playing or recording. */
  active?: boolean;
  bars?: number;
  tone?: "accent" | "ivory" | "muted";
  seed?: number;
  /** Shorter waveform for dense cards. */
  dense?: boolean;
  className?: string;
}

/**
 * Voice-reactive waveform. It is always paired with visible/announced state
 * elsewhere, so the bars themselves are decorative to assistive tech.
 */
export function Waveform({
  levels,
  active = false,
  bars = WAVEFORM_BARS,
  tone = "accent",
  seed = 11,
  dense = false,
  className,
}: WaveformProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const showLive = active && !reduceMotion && levels !== null && levels !== undefined && levels.length > 0;
  const still = restingLevels(bars, seed);
  const values = showLive
    ? Array.from({ length: bars }, (_, index) => levels[index] ?? still[index] ?? 0.2)
    : still;

  return (
    <div
      className={cx(
        "flex w-full items-center gap-[2.5px]",
        dense ? "h-7 md:h-9" : "h-11 md:h-12",
        tone === "accent" && "text-accent-fill",
        tone === "ivory" && "text-ink",
        tone === "muted" && "text-border-strong",
        className,
      )}
      aria-hidden="true"
      data-active={showLive ? "true" : "false"}
    >
      {values.map((value, index) => (
        <span
          key={index}
          className={cx(
            "block max-w-[6px] min-w-[2px] flex-1 rounded-[2px] bg-current opacity-[0.88]",
            showLive ? "transition-[height] duration-75" : "opacity-[0.42]",
          )}
          style={{ height: `${Math.round(Math.min(1, Math.max(0.05, value)) * 100)}%` }}
        />
      ))}
    </div>
  );
}
