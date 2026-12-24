import { useId, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cx } from "../../lib/cx.js";

export type EnvelopeStage = "closed" | "opening" | "open";

export interface EnvelopeProps {
  stage?: EnvelopeStage;
  /** Gentle 6 px float, 4 s loop. Automatically off when opening or reduced motion. */
  floating?: boolean;
  className?: string;
}

/**
 * SVG envelope. The flap lifts by scaling -1 around the fold line, the letter
 * rises from behind the front pocket, and the whole moment takes about 1.2 s.
 * No 3D transforms are used.
 */
export function Envelope({ stage = "closed", floating = true, className }: EnvelopeProps) {
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
  const bodyGradientId = `envelope-body-${uid}`;
  const flapGradientId = `envelope-flap-${uid}`;
  const clipId = `envelope-clip-${uid}`;
  const reduceMotion = useReducedMotion() ?? false;
  const isOpen = stage !== "closed";

  const flapTransition = {
    duration: reduceMotion ? 0.22 : 0.55,
    ease: [0.3, 0.86, 0.36, 1] as const,
  };
  const letterTransition = {
    duration: reduceMotion ? 0.26 : 0.72,
    delay: isOpen ? (reduceMotion ? 0.04 : 0.34) : 0,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  return (
    <div
      className={className}
      aria-hidden="true"
    >
      <div
        className={cx(
          floating && stage === "closed" && !reduceMotion
            ? "animate-envelope-float will-change-transform motion-reduce:animate-none"
            : "",
        )}
      >
        <svg
          className="block h-auto w-full overflow-visible"
          viewBox="0 0 280 232"
          role="presentation"
          focusable="false"
        >
          <defs>
            <linearGradient id={bodyGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#F86A2C" />
              <stop offset="1" stopColor="#F25A1C" />
            </linearGradient>
            <linearGradient id={flapGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FF8A55" />
              <stop offset="1" stopColor="#FF7B3D" />
            </linearGradient>
            <clipPath id={clipId}>
              <rect x="20" y="-40" width="240" height="244" rx="16" />
            </clipPath>
          </defs>

          {/* Back of the envelope (top corners match the front shoulders) */}
          <path
            d="M28 84 H252 Q260 84 260 92 V184 Q260 204 240 204 H40 Q20 204 20 184 V92 Q20 84 28 84 Z"
            fill={`url(#${bodyGradientId})`}
          />

          {/* Flap: one triangle flipped 180° around the fold line */}
          <motion.path
            d="M28 84 L252 84 L140 158 Z"
            fill={`url(#${flapGradientId})`}
            stroke="#D9521B"
            strokeWidth="1.4"
            strokeLinejoin="round"
            style={
              {
                transformBox: "view-box",
                transformOrigin: "140px 84px",
              } as CSSProperties
            }
            initial={false}
            animate={{ scaleY: isOpen ? -1 : 1 }}
            transition={flapTransition}
          />

          {/* Letter card, clipped to the envelope's interior until it rises */}
          <g clipPath={`url(#${clipId})`}>
            <motion.g
              initial={false}
              animate={{ y: isOpen ? -128 : 0 }}
              transition={letterTransition}
            >
              <rect
                x="46"
                y="150"
                width="188"
                height="122"
                rx="12"
                fill="#FFFDFB"
                stroke="#E7DCD5"
                strokeWidth="1.2"
              />
              <circle cx="140" cy="178" r="10.5" fill="#0B0908" />
              <path
                d="M140 183.6c-5.7-3.6-7.6-7.2-4.8-9.5 1.9-1.5 4-.7 4.8 1 0.8-1.7 2.9-2.5 4.8-1 2.8 2.3 0.9 5.9-4.8 9.5Z"
                fill="#F25A1C"
              />
              <path
                d="M78 208 H202 M94 220 H186 M112 232 H168"
                stroke="#E9DDD2"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
            </motion.g>
          </g>

          {/* Front pocket with a soft V opening */}
          <path
            d="M20 92 Q20 84 28 84 L140 150 L252 84 Q260 84 260 92 L260 184 Q260 204 240 204 L40 204 Q20 204 20 184 Z"
            fill={`url(#${bodyGradientId})`}
            stroke="#DA561F"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M20 94 L140 158 L260 94"
            fill="none"
            stroke="#C2410C"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {/* Wax seal: black with a white heart, on the deep-orange envelope */}
          <g>
            <circle cx="140" cy="149" r="16" fill="#0B0908" />
            <circle
              cx="140"
              cy="149"
              r="12.4"
              fill="none"
              stroke="rgba(255, 247, 241, 0.3)"
              strokeWidth="1"
            />
            <path
              d="M140 154.4c-6-3.8-8-7.6-5.1-10 2-1.6 4.2-.6 5.1 1.1 0.9-1.8 3.1-2.7 5.1-1.1 2.9 2.4 0.9 6.2-5.1 10Z"
              fill="#FFF7F1"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
