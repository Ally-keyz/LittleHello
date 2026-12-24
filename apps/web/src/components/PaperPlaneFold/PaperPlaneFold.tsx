import { motion, useReducedMotion } from "motion/react";

export interface PaperPlaneFoldProps {
  /** Render the resting plane without replaying the fold animation. */
  still?: boolean;
}

/**
 * A note folds into a paper plane over one second (SVG + Motion, no Lottie).
 * Under reduced motion, or with `still`, the plane simply rests on screen.
 */
export function PaperPlaneFold({ still = false }: PaperPlaneFoldProps) {
  const reduceMotion = useReducedMotion() ?? false;

  if (still || reduceMotion) {
    return (
      <div className="inline-flex h-[84px] w-[112px] items-center justify-center" aria-hidden="true">
        <svg className="h-full w-full overflow-visible" viewBox="0 0 160 120" role="presentation">
          <g>
            <path d="M146 18 18 66l66 4Z" fill="#fff1e8" stroke="#c2410c" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M146 18 84 70l20 34Z" fill="#ffffff" stroke="#c2410c" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M146 18 84 70" fill="none" stroke="#c2410c" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="inline-flex h-[84px] w-[112px] items-center justify-center" aria-hidden="true">
      <svg className="h-full w-full overflow-visible" viewBox="0 0 160 120" role="presentation">
        <motion.g
          initial={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
          animate={{ opacity: [1, 1, 0], scale: [1, 0.94, 0.55], rotate: [0, 2, -9], y: [0, 2, 9] }}
          transition={{ duration: 1, times: [0, 0.32, 0.64], ease: "easeInOut" }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          <rect x="48" y="14" width="64" height="82" rx="9" fill="#faf7f4" stroke="#8f8078" strokeWidth="2" />
          <path
            d="M61 36h38M61 49h38M61 62h25"
            fill="none"
            stroke="#8f8078"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity="0.62"
          />
          <circle cx="80" cy="80" r="4.5" fill="#c2410c" />
        </motion.g>

        <motion.g
          initial={{ opacity: 0, scale: 0.55, x: -10, y: 12 }}
          animate={{ opacity: [0, 1, 1, 0.95], scale: [0.55, 1, 1.07, 1], x: [-10, 0, 10, 18], y: [12, 0, -7, -11] }}
          transition={{ duration: 1, times: [0, 0.38, 0.82, 1], ease: "easeOut" }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          <path
            d="M146 18 18 66l66 4Z"
            fill="#fff1e8"
            stroke="#c2410c"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M146 18 84 70l20 34Z"
            fill="#ffffff"
            stroke="#c2410c"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M146 18 84 70"
            fill="none"
            stroke="#c2410c"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </motion.g>
      </svg>
    </div>
  );
}
