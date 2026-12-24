import { motion } from "motion/react";
import { giftImageUrl } from "../../lib/api.js";

/** Time between each photo's fade-in so all finish before the message ends. */
const MEMORY_STAGGER_SECONDS = 0.34;
const MEMORY_FADE_SECONDS = 0.9;
const TILTS = [-5, 4, -3, 3, -4, 5];

/**
 * Fixed orbit slots on the full-screen background. The first photo always sits
 * at the upper-right slot; 2–6 photos spread evenly around the entire screen.
 */
function orbitAngles(count: number): number[] {
  if (count <= 0) {
    return [];
  }
  return Array.from({ length: count }, (_, index) => -30 + (360 / count) * index);
}

export interface MemoryBackdropProps {
  images: readonly string[];
  /** False until 3 seconds before the voice message finishes. */
  visible: boolean;
  reduceMotion: boolean;
}

/**
 * Full-screen "flashback memory" background: large borderless photos float
 * around the voice message behind all content, fade in one by one in order
 * (opacity only — no pop, no overlay takeover), and stay in place once
 * revealed. Soft mood-coloured scrims keep the text and controls readable.
 */
export function MemoryBackdrop({ images, visible, reduceMotion }: MemoryBackdropProps) {
  const angles = orbitAngles(images.length);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      aria-hidden={!visible}
      data-memory-backdrop="true"
    >
      {images.map((url, index) => {
        const angle = ((angles[index] ?? -30) * Math.PI) / 180;
        const left = 50 + Math.cos(angle) * 44;
        const top = 50 + Math.sin(angle) * 34;
        const tilt = TILTS[index % TILTS.length] ?? 0;
        const delay = reduceMotion ? 0 : index * MEMORY_STAGGER_SECONDS;
        return (
          <div
            key={`${url}-${index}`}
            className="absolute"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              transform: `translate(-50%, -50%) rotate(${tilt}deg)`,
            }}
          >
            <motion.img
              src={giftImageUrl(url, 900)}
              alt={`Memory photo ${index + 1}`}
              data-memory-photo="true"
              data-memory-visible={visible ? "true" : "false"}
              className="block aspect-square w-[64vw] max-w-[320px] rounded-xl bg-surface-raised object-cover md:w-[clamp(240px,24vw,360px)] md:max-w-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: visible ? 0.66 : 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : {
                      duration: visible ? MEMORY_FADE_SECONDS : 0.25,
                      delay: visible ? delay : 0,
                      ease: "easeOut",
                    }
              }
              draggable={false}
            />
          </div>
        );
      })}

      {/* Soft mood-coloured veils keep text and controls legible over photos. */}
      <div className="absolute inset-0 bg-bg/25" aria-hidden="true" />
      <div
        className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-bg via-bg/55 to-transparent"
        aria-hidden="true"
      />
      <div
        className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-bg/90 via-bg/35 to-transparent"
        aria-hidden="true"
      />
    </div>
  );
}
