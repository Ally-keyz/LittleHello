import { OCCASION_META, type Occasion } from "@littlehello/shared";
import { cx } from "../../lib/cx.js";

export interface OccasionIconProps {
  occasion: Occasion;
  size?: number;
  className?: string;
}

/** Face emoji for each mood; decorative because the label sits beside it. */
export function OccasionIcon({ occasion, size = 24, className }: OccasionIconProps) {
  return (
    <span
      className={cx("inline-flex items-center justify-center leading-none select-none font-emoji", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.95),
        lineHeight: 1,
      }}
      aria-hidden="true"
    >
      {OCCASION_META[occasion].emoji}
    </span>
  );
}
