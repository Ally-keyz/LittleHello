import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cx } from "../../lib/cx.js";
import {
  PAINT_THEMES,
  applyPaintTheme,
  getPaintTheme,
  persistPaintTheme,
  readStoredPaintTheme,
  type PaintTheme,
  type PaintThemeId,
} from "../../lib/paintPalette.js";

const RING_RADIUS = 36.5;

const WOOD_BACKGROUND =
  "radial-gradient(circle at 32% 22%, #f3d2a4 0%, #dfae77 30%, #c68d55 64%, #a76d38 100%)";

const WOOD_SHADOW =
  "inset 0 2px 2px rgba(255,255,255,0.55), inset 0 -14px 26px rgba(92,49,14,0.35), 0 26px 48px -18px rgba(47,25,8,0.6)";

const MINI_DOTS = [
  { left: "28%", top: "31%", color: "#ff8ac9" },
  { left: "72%", top: "31%", color: "#3d7bfa" },
  { left: "28%", top: "71%", color: "#f7c948" },
  { left: "72%", top: "71%", color: "#2fbf71" },
] as const;

const DROPLETS = [
  { x: -38, y: -34, size: 7 },
  { x: 34, y: -38, size: 5 },
  { x: 43, y: -8, size: 8 },
  { x: 36, y: 30, size: 5 },
  { x: 4, y: 44, size: 7 },
  { x: -32, y: 34, size: 6 },
  { x: -43, y: 4, size: 5 },
  { x: -6, y: -46, size: 5 },
] as const;

interface Burst {
  key: number;
  x: number;
  y: number;
  color: string;
}

function ringPosition(angle: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return {
    x: 50 + Math.sin(radians) * RING_RADIUS,
    y: 50 - Math.cos(radians) * RING_RADIUS,
  };
}

export function PaintPalette() {
  const [themeId, setThemeId] = useState<PaintThemeId>(() => readStoredPaintTheme());
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const reduceMotion = useReducedMotion() ?? false;
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const animateNextRef = useRef(false);
  const burstKeyRef = useRef(0);

  const activeTheme = getPaintTheme(themeId);

  useEffect(() => {
    const shouldAnimate = animateNextRef.current;
    animateNextRef.current = false;
    applyPaintTheme(themeId, { animate: shouldAnimate });
  }, [themeId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const choosePaint = (theme: PaintTheme): void => {
    if (theme.id === themeId) {
      applyPaintTheme(theme.id, { animate: true });
    } else {
      animateNextRef.current = true;
      setThemeId(theme.id);
    }
    persistPaintTheme(theme.id);
    setAnnouncement(`${theme.name} background selected`);

    if (!reduceMotion) {
      burstKeyRef.current += 1;
      const position = ringPosition(theme.angle);
      setBurst({
        key: burstKeyRef.current,
        x: position.x,
        y: position.y,
        color: theme.color,
      });
    }
  };

  const surprisePaint = (): void => {
    const choices = PAINT_THEMES.filter((theme) => theme.id !== themeId);
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (next) {
      choosePaint(next);
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-4 right-4 z-[950] flex flex-col items-end md:bottom-6 md:right-6"
    >
      <AnimatePresence>
        {open ? (
          <motion.div
            key="paint-palette"
            id={panelId}
            role="group"
            aria-label="Background paint colors"
            className="absolute bottom-[calc(100%+0.8rem)] right-0 origin-bottom-right"
            initial={{
              opacity: 0,
              scale: reduceMotion ? 1 : 0.7,
              y: reduceMotion ? 0 : 18,
              rotate: reduceMotion ? 0 : -4,
            }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            exit={{
              opacity: 0,
              scale: reduceMotion ? 1 : 0.8,
              y: reduceMotion ? 0 : 12,
              rotate: reduceMotion ? 0 : 3,
            }}
            transition={{ type: "spring", stiffness: 360, damping: 26, mass: 0.8 }}
          >
            <div className="flex flex-col items-center gap-2">
              <div className="rounded-full border border-white/75 bg-white/95 px-4 py-1.5 font-display text-[0.8125rem] font-bold leading-none tracking-[-0.02em] text-[#2a1c12] shadow-[0_10px_24px_-10px_rgba(60,35,15,0.55)] backdrop-blur-sm">
                Tap a paint blob
              </div>

              <div className="relative aspect-square w-[min(17rem,calc(100vw-2rem))]">
                <motion.div
                  key={`wood-${themeId}`}
                  className="absolute inset-0 rounded-full"
                  style={{ background: WOOD_BACKGROUND, boxShadow: WOOD_SHADOW }}
                  initial={{ rotate: 0 }}
                  animate={reduceMotion ? { rotate: 0 } : { rotate: [0, -2.2, 1.8, -0.8, 0] }}
                  transition={{ duration: 0.55, ease: "easeInOut" }}
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute inset-[6%] rounded-full border border-white/20 shadow-[inset_0_2px_10px_rgba(255,255,255,0.18),inset_0_-10px_20px_rgba(90,45,10,0.16)]"
                  aria-hidden="true"
                />

                {PAINT_THEMES.map((theme) => {
                  const position = ringPosition(theme.angle);
                  const selected = theme.id === themeId;
                  return (
                    <motion.button
                      key={theme.id}
                      type="button"
                      className="paint-blob absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 sm:h-12 sm:w-12"
                      style={
                        {
                          left: `${position.x}%`,
                          top: `${position.y}%`,
                          "--paint": theme.color,
                        } as CSSProperties
                      }
                      aria-label={`Paint the background ${theme.name.toLowerCase()}`}
                      aria-pressed={selected}
                      title={theme.name}
                      initial={false}
                      animate={{ scale: selected ? 1.12 : 1 }}
                      whileHover={{
                        scale: selected ? 1.18 : 1.1,
                        rotate: reduceMotion ? 0 : -6,
                      }}
                      whileTap={{ scale: 0.84 }}
                      transition={{ type: "spring", stiffness: 420, damping: 17, mass: 0.55 }}
                      onClick={() => choosePaint(theme)}
                    >
                      {selected ? (
                        <span
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                          style={{ color: theme.onColor }}
                          aria-hidden="true"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-5 w-5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M5 12.5l4.2 4.2L19 7" />
                          </svg>
                        </span>
                      ) : null}
                    </motion.button>
                  );
                })}

                <motion.button
                  type="button"
                  className="paint-blob absolute left-[57%] top-[66%] h-10 w-10 -translate-x-1/2 -translate-y-1/2 sm:h-11 sm:w-11"
                  style={{ "--paint": "#f1e2cd" } as CSSProperties}
                  aria-label="Surprise me with a random paint color"
                  title="Surprise me"
                  initial={{ rotate: -14, scale: 0.94 }}
                  animate={{ rotate: -14, scale: 1 }}
                  whileHover={{ scale: 1.12, rotate: reduceMotion ? -14 : -4 }}
                  whileTap={{ scale: 0.84 }}
                  transition={{ type: "spring", stiffness: 420, damping: 17, mass: 0.55 }}
                  onClick={surprisePaint}
                >
                  <span
                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-[#7a5433]"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                      <path d="M12 2.5l1.9 5.1 5.2 1.9-5.2 1.9L12 16.5l-1.9-5.1L4.9 9.5l5.2-1.9L12 2.5zM18.6 14.4l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2zM5.4 15.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7z" />
                    </svg>
                  </span>
                </motion.button>

                {burst ? (
                  <span
                    key={burst.key}
                    className="pointer-events-none absolute h-0 w-0"
                    style={{ left: `${burst.x}%`, top: `${burst.y}%` }}
                    aria-hidden="true"
                  >
                    {DROPLETS.map((droplet, index) => (
                      <motion.span
                        key={index}
                        className="absolute rounded-full"
                        style={{
                          left: -droplet.size / 2,
                          top: -droplet.size / 2,
                          width: droplet.size,
                          height: droplet.size,
                          background: burst.color,
                          boxShadow:
                            "inset 0 1px 1px rgba(255,255,255,0.45), 0 2px 4px rgba(54,30,10,0.3)",
                        }}
                        initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
                        animate={{
                          x: droplet.x,
                          y: droplet.y,
                          scale: [0.4, 1, 0.2],
                          opacity: [1, 1, 0],
                        }}
                        transition={{ duration: 0.55, ease: "easeOut", delay: index * 0.008 }}
                      />
                    ))}
                  </span>
                ) : null}
              </div>
            </div>
            <span className="sr-only" role="status" aria-live="polite">
              {announcement}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.button
        ref={triggerRef}
        type="button"
        className={cx(
          "group relative flex h-12 w-12 items-center justify-center rounded-full",
          "border border-[#f6d6ac]/80 focus-visible:outline-offset-4 sm:h-14 sm:w-14",
        )}
        style={{
          background: WOOD_BACKGROUND,
          boxShadow:
            "0 14px 28px -10px rgba(54,30,10,0.6), inset 0 2px 2px rgba(255,255,255,0.5), inset 0 -6px 10px rgba(90,45,10,0.28)",
        }}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Close paint palette" : "Open paint palette"}
        onClick={() => setOpen((value) => !value)}
        whileHover={{ scale: 1.07, rotate: reduceMotion ? 0 : -5 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: "spring", stiffness: 420, damping: 18 }}
      >
        <span
          className="pointer-events-none absolute inset-[15%] rounded-full border border-white/25"
          aria-hidden="true"
        />
        {MINI_DOTS.map((dot) => (
          <span
            key={dot.color}
            className="pointer-events-none absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_1px_2px_rgba(54,30,10,0.35)]"
            style={{
              left: dot.left,
              top: dot.top,
              background: `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.85), transparent 48%), ${dot.color}`,
            }}
            aria-hidden="true"
          />
        ))}
        <span
          className="relative h-3.5 w-3.5 rounded-full border-2 border-white/90 shadow-[0_2px_4px_rgba(54,30,10,0.4)]"
          style={{ background: activeTheme.color }}
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute right-[calc(100%+0.65rem)] hidden whitespace-nowrap rounded-full bg-[#2a1c12] px-3 py-1.5 font-mono text-[0.625rem] font-medium uppercase tracking-[0.08em] text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
          aria-hidden="true"
        >
          {open ? "Close" : "Paint it"}
        </span>
      </motion.button>
    </div>
  );
}
