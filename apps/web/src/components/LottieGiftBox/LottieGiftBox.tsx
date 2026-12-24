import { useEffect, useMemo, useState } from "react";
import { LottieLight } from "lottie-react";
import { cx } from "../../lib/cx.js";
import { GIFT_BOX_COLOR_MAP, recolorLottie } from "../../lib/lottie/recolor.js";

export interface LottieGiftBoxProps {
  size?: number;
  className?: string;
  /** Called when the one-shot reveal finishes (not fired while lazy-loading). */
  onComplete?: () => void;
}

/**
 * One-shot gift-box reveal for the "Your gift is ready to share" card. The
 * 368 kB JSON is split into its own chunk and only fetched when this mounts.
 */
export function LottieGiftBox({ size = 112, className, onComplete }: LottieGiftBoxProps) {
  const [data, setData] = useState<object | null>(null);
  const subscriptions = useMemo(
    () => (onComplete ? { complete: () => onComplete() } : undefined),
    [onComplete],
  );

  useEffect(() => {
    let active = true;
    import("../../assets/lottie/gift-box.json")
      .then((module) => {
        if (active) {
          setData(recolorLottie(module.default as object, GIFT_BOX_COLOR_MAP));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!data) {
    return (
      <span
        className={cx("pointer-events-none inline-block flex-none align-middle leading-none", className)}
        style={{ width: size, height: size }}
        data-lottie="gift-box-loading"
        aria-hidden="true"
      />
    );
  }

  return (
    <LottieLight
      as="span"
      src={data}
      autoplay
      loop={false}
      speed={1}
      subscriptions={subscriptions}
      className={cx("pointer-events-none inline-block flex-none align-middle leading-none", className)}
      style={{ width: size, height: size }}
      data-lottie="gift-box"
      aria-hidden="true"
    />
  );
}
