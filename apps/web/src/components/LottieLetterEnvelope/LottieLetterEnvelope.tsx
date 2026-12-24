import { useMemo, useRef } from "react";
import { LottieLight, type LottieHandle } from "lottie-react";
import { useReducedMotion } from "motion/react";
import rawAnimation from "../../assets/lottie/letter-envelope.json";
import { cx } from "../../lib/cx.js";

const LETTER_ENVELOPE_DATA: object = rawAnimation as object;
/** Frame 24 is the full closed envelope (frame 0 is only the unflapped front). */
const SEGMENT: readonly [number, number] = [24, 143];

export interface LottieLetterEnvelopeProps {
  className?: string;
}

/**
 * Landing hero animation ("letter envelope"): a closed envelope opens and a
 * letter turns into a paper plane that flies away. Plays exactly twice
 * (≈4 s), then settles back on the closed envelope. Holds the closed envelope
 * under reduced motion.
 */
export function LottieLetterEnvelope({ className }: LottieLetterEnvelopeProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const lottieRef = useRef<LottieHandle>(null);
  const subscriptions = useMemo(
    () => ({
      complete: () => {
        // After the second play, rest on the first frame of the segment.
        lottieRef.current?.seek(0);
      },
    }),
    [],
  );

  return (
    <div
      className={cx("pointer-events-none relative z-[1] aspect-square w-full", className)}
      data-lottie="letter-envelope"
      aria-hidden="true"
    >
      <LottieLight
        lottieRef={lottieRef}
        src={LETTER_ENVELOPE_DATA}
        segment={SEGMENT}
        autoplay={!reduceMotion}
        loop={reduceMotion ? false : 1}
        subscriptions={subscriptions}
        className="h-full w-full"
      />
    </div>
  );
}
