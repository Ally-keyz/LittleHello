import { LottieLight } from "lottie-react";
import rawAnimation from "../../assets/lottie/confetti.json";
import { cx } from "../../lib/cx.js";
import { CONFETTI_COLOR_MAP, recolorLottie } from "../../lib/lottie/recolor.js";

const CONFETTI_DATA: object = recolorLottie(rawAnimation as object, CONFETTI_COLOR_MAP);

export interface LottieConfettiProps {
  /** Position inside the embedded preview instead of the whole viewport. */
  contained?: boolean;
  className?: string;
}

/**
 * A two-second ending after the voice finishes, in the LittleHello palette
 * (orange, deep orange, black and peach). Skipped for reduced motion.
 */
export function LottieConfetti({ contained = false, className }: LottieConfettiProps) {
  return (
    <div
      className={cx(
        "pointer-events-none flex items-center justify-center overflow-hidden animate-confetti-life motion-reduce:animate-none",
        contained ? "absolute inset-0 z-[5]" : "fixed inset-0 z-[60]",
        className,
      )}
      data-lottie="confetti"
      aria-hidden="true"
    >
      <LottieLight
        src={CONFETTI_DATA}
        autoplay
        loop={false}
        speed={1.6}
        segment={[0, 190]}
        rendererSettings={{ preserveAspectRatio: "xMidYMid slice" }}
        className="h-full w-full"
      />
    </div>
  );
}
