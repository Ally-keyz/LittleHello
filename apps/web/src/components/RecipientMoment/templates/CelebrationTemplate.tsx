import { motion } from "motion/react";
import { giftImageUrl } from "../../../lib/api.js";
import { cx } from "../../../lib/cx.js";
import { formatClock } from "../../../lib/format.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../../Icons.js";
import { Waveform } from "../../Waveform/Waveform.js";
import type { RecipientTemplateProps } from "./types.js";

const CONFETTI_DOTS = [
  { left: "6%", top: "10%", color: "#f25a1c", size: 10 },
  { left: "92%", top: "14%", color: "#f59e0b", size: 12 },
  { left: "84%", top: "76%", color: "#ec4899", size: 9 },
  { left: "12%", top: "82%", color: "#14b8a6", size: 11 },
  { left: "48%", top: "6%", color: "#6366f1", size: 8 },
];

/**
 * 5. Celebration template: lively confetti accents, vibrant occasion header,
 * joyful rounded voice player with live waveform and progress bar.
 */
export function CelebrationTemplate({
  gift,
  mix,
  embedded,
  live,
  occasionLabel,
  Heading,
  memoryImages,
  reduceMotion,
  header,
  replyContent,
  makeOneLink,
  panelOpen,
}: RecipientTemplateProps) {
  const pct = mix.durationMs > 0 ? Math.min(100, Math.round((mix.currentTimeMs / mix.durationMs) * 100)) : 0;

  return (
    <div
      className={cx(
        "relative flex w-full flex-1 flex-col overflow-hidden bg-[#fff8f1] text-[#14100d]",
        embedded ? "px-3.5 py-3 md:px-5 md:py-5" : "px-4 pt-3 pb-5 md:px-10 md:pt-5 lg:px-16",
      )}
      style={{
        backgroundImage:
          "radial-gradient(500px 300px at 88% 12%, rgba(242,90,28,0.18) 0%, transparent 65%), radial-gradient(460px 280px at 8% 85%, rgba(245,158,11,0.16) 0%, transparent 65%)",
      }}
      data-template="celebration"
    >
      {/* Subtle floating confetti pieces */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {CONFETTI_DOTS.map((dot, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-sm opacity-75"
            style={{
              left: dot.left,
              top: dot.top,
              width: dot.size,
              height: dot.size,
              backgroundColor: dot.color,
            }}
            animate={
              reduceMotion
                ? undefined
                : { y: [0, -8, 0], rotate: [0, idx % 2 === 0 ? 18 : -18, 0] }
            }
            transition={{ duration: 3.4 + idx * 0.4, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4">
        {header}

        <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)] min-[900px]:items-start min-[900px]:gap-8">
          <div className={cx("flex min-w-0 flex-col gap-4", panelOpen && "hidden min-[900px]:flex")}>
            <section className="flex flex-col gap-4 rounded-2xl border-2 border-[#f25a1c]/25 bg-white p-5 shadow-[0_14px_34px_rgba(242,90,28,0.12)] md:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#f25a1c] px-3 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-[0.12em] text-white">
                  {occasionLabel} Celebration
                </span>
                <span className="rounded-full bg-[#fef3c7] px-2.5 py-1 font-mono text-[0.6rem] font-semibold text-[#92400e]">
                  For {gift.recipientName}
                </span>
              </div>

              <Heading className="font-display text-[clamp(1.65rem,6.4vw,2.5rem)] font-bold leading-[1.04] tracking-[-0.04em] text-[#14100d]">
                Cheers, {gift.recipientName}! — from {gift.senderName}
              </Heading>

              <p className="text-[0.98rem] font-medium leading-relaxed text-[#4f4037]">
                “{gift.dedication}”
              </p>

              <div className="flex flex-col gap-3 rounded-2xl border border-[#fde1c8] bg-[#fff5eb] p-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void mix.toggle()}
                    aria-label={mix.playing ? "Pause message" : mix.ended ? "Replay message" : "Play message"}
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f25a1c] text-white shadow-[0_8px_20px_rgba(242,90,28,0.32)] transition-transform hover:scale-105 active:scale-95"
                  >
                    {mix.ended ? (
                      <ReplayIcon size={18} />
                    ) : mix.playing ? (
                      <PauseIcon size={18} />
                    ) : (
                      <PlayIcon size={18} />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <Waveform levels={mix.levels} active={mix.playing} />
                    <div className="mt-1.5 flex justify-between font-mono text-[0.62rem] tabular-nums text-[#785c4b]">
                      <span>{formatClock(mix.currentTimeMs)}</span>
                      <span>{formatClock(mix.durationMs)}</span>
                    </div>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#f6e0cc]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#f25a1c] via-[#f59e0b] to-[#ec4899] transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {mix.error ? (
                  <p className="text-xs font-semibold text-danger" role="alert">
                    {mix.error}
                  </p>
                ) : null}
              </div>
            </section>

            {memoryImages.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {memoryImages.map((url, idx) => (
                  <img
                    key={url}
                    src={giftImageUrl(url, 320)}
                    alt={`Celebration photo ${idx + 1}`}
                    className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow-md"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <aside className="flex flex-col gap-2.5 min-[900px]:pt-6" aria-label="Reply to the sender">
            {replyContent}
          </aside>
        </div>

        {live ? <div className="mt-auto flex justify-center pt-2 min-[900px]:justify-start">{makeOneLink}</div> : null}
      </div>
    </div>
  );
}
