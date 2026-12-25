import { motion } from "motion/react";
import { giftImageUrl } from "../../lib/api.js";
import { cx } from "../../lib/cx.js";

/** Time between each tag's fade-in so they appear one after another. */
const MEMORY_STAGGER_SECONDS = 0.34;
const MEMORY_FADE_SECONDS = 0.9;
const TILTS = [-5, 4, -3, 3, -4, 5];
const DROPS = [14, 26, 10, 23, 16, 21];

/** Fixed hanging slots across the voice note's width (first → left … last → right). */
function slotLeft(index: number, count: number): number {
  if (count <= 1) {
    return 50;
  }
  return 18 + (index * 64) / (count - 1);
}

export interface MemoryTagsProps {
  images: readonly string[];
  /** True once the tags should fade in (2 seconds after the message opens). */
  visible: boolean;
  reduceMotion: boolean;
  className?: string;
}

/**
 * Optional photos as photo tags hanging off the bottom edge of the voice note.
 * Each tag hangs from a thin string/clip in a fixed slot, with varied drop
 * lengths and tilts. They fade in one by one (opacity only, no pop) two
 * seconds after the message opens and stay fully visible. Because the tags
 * hang directly from the card (tucked slightly under its bottom edge), the
 * voice note, replies and footer link all stay within a single screen without
 * scrolling.
 */
export function MemoryTags({ images, visible, reduceMotion, className }: MemoryTagsProps) {
  return (
    <div
      className={cx("relative z-0 -mt-4 h-[146px] w-full md:h-[176px]", className)}
      aria-label="Photo memories"
      aria-hidden={!visible}
      data-memory-tags="true"
    >
      {images.map((url, index) => {
        const left = slotLeft(index, images.length);
        const drop = DROPS[index % DROPS.length] ?? 16;
        const tilt = TILTS[index % TILTS.length] ?? 0;
        const delay = reduceMotion ? 0 : index * MEMORY_STAGGER_SECONDS;
        return (
          <div
            key={`${url}-${index}`}
            className="absolute top-0"
            style={{
              left: `${left}%`,
              transform: `translateX(-50%) rotate(${tilt}deg)`,
            }}
          >
            {/* Hanging string tucked under the card's bottom edge. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 w-[1.5px] -translate-x-1/2 bg-border-strong"
              style={{ height: `${drop + 12}px` }}
            />
            <figure className="relative m-0" style={{ marginTop: `${drop}px` }}>
              {/* Small clip attaching the tag to its string. */}
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-0 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent-fill"
              />
              <motion.img
                src={giftImageUrl(url, 360)}
                alt={`Memory photo ${index + 1}`}
                data-memory-photo="true"
                data-memory-visible={visible ? "true" : "false"}
                className="block aspect-square w-[28vw] max-w-[112px] rounded-xl bg-surface-raised object-cover md:w-[140px] md:max-w-none"
                initial={{ opacity: 0 }}
                animate={{ opacity: visible ? 1 : 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : {
                        duration: visible ? MEMORY_FADE_SECONDS : 0.2,
                        delay: visible ? delay : 0,
                        ease: "easeOut",
                      }
                }
                draggable={false}
              />
            </figure>
          </div>
        );
      })}
    </div>
  );
}
