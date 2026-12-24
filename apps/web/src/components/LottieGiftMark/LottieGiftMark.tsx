import { LottieLight } from "lottie-react";
import rawAnimation from "../../assets/lottie/gift-premium.json";
import { cx } from "../../lib/cx.js";
import { PREMIUM_COLOR_MAP, recolorLottie } from "../../lib/lottie/recolor.js";

const GIFT_MARK_DATA: object = recolorLottie(rawAnimation as object, PREMIUM_COLOR_MAP);

export interface LottieGiftMarkProps {
  size?: number;
  className?: string;
}

/**
 * Small animated gift for Full moment moments (plan card, upgrade sheet):
 * orange box, black ribbon and stars. Plays twice (≈3.3 s), then rests. Under
 * reduced motion the Lottie player holds on the first frame.
 */
export function LottieGiftMark({ size = 36, className }: LottieGiftMarkProps) {
  return (
    <LottieLight
      as="span"
      src={GIFT_MARK_DATA}
      autoplay
      loop={1}
      speed={1}
      className={cx("pointer-events-none inline-block flex-none align-middle leading-none", className)}
      style={{ width: size, height: size }}
      data-lottie="gift-premium"
      aria-hidden="true"
    />
  );
}
