import { giftImageUrl } from "../../../lib/api.js";
import { cx } from "../../../lib/cx.js";
import { formatClock } from "../../../lib/format.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../../Icons.js";
import { Waveform } from "../../Waveform/Waveform.js";
import type { RecipientTemplateProps } from "./types.js";

const POLAROID_ROTATIONS = ["-rotate-2", "rotate-2", "-rotate-1", "rotate-1"];

/**
 * 3. Memory Scrapbook template: warm cork/cream spread with tilted Polaroid
 * photos, decorative tape strips, sticky-note dedication, and keepsake player.
 */
export function MemoryScrapbookTemplate({
  gift,
  mix,
  embedded,
  live,
  occasionLabel,
  Heading,
  memoryImages,
  header,
  replyContent,
  makeOneLink,
  panelOpen,
}: RecipientTemplateProps) {
  const pct = mix.durationMs > 0 ? Math.min(100, Math.round((mix.currentTimeMs / mix.durationMs) * 100)) : 0;

  return (
    <div
      className={cx(
        "relative flex w-full flex-1 flex-col bg-[#f5ede2] text-[#1c1612]",
        embedded ? "px-3.5 py-3 md:px-5 md:py-5" : "px-4 pt-3 pb-5 md:px-10 md:pt-5 lg:px-16",
      )}
      style={{
        backgroundImage: "radial-gradient(rgba(120,90,65,0.12) 1px, transparent 1px)",
        backgroundSize: "18px 18px",
      }}
      data-template="memory_scrapbook"
    >
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4">
        {header}

        <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)] min-[900px]:items-start min-[900px]:gap-8">
          <div className={cx("flex min-w-0 flex-col gap-4", panelOpen && "hidden min-[900px]:flex")}>
            <div>
              <span className="inline-block -rotate-1 rounded-md bg-[#f25a1c] px-2.5 py-0.5 font-mono text-[0.58rem] font-bold uppercase tracking-[0.12em] text-white">
                {occasionLabel} Scrapbook
              </span>
              <Heading className="mt-2 font-display text-[clamp(1.6rem,6vw,2.4rem)] font-bold leading-tight tracking-[-0.03em] text-[#1c1612]">
                Memories from {gift.senderName}
              </Heading>
              <p className="text-xs font-medium text-[#6e5a4b]">Kept for {gift.recipientName}</p>
            </div>

            {/* Sticky note dedication */}
            <div className="relative -rotate-[0.6deg] rounded-xl border border-[#f2dca0] bg-[#fff4c9] p-4 shadow-[0_8px_20px_rgba(92,70,24,0.12)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-16 -translate-x-1/2 rotate-2 rounded-sm bg-white/70 shadow-sm"
              />
              <p className="font-serif text-[1.05rem] italic leading-relaxed text-[#3a2f16]">
                “{gift.dedication}”
              </p>
              <span className="mt-2 block text-right font-mono text-[0.62rem] font-semibold text-[#75622a]">
                — {gift.senderName}
              </span>
            </div>

            {/* Polaroid photos */}
            {memoryImages.length > 0 ? (
              <div className="grid grid-cols-2 gap-4 py-1 sm:grid-cols-3">
                {memoryImages.map((url, idx) => (
                  <figure
                    key={url}
                    className={cx(
                      "relative flex flex-col gap-2 rounded-sm bg-white p-2 pb-4 shadow-[0_10px_24px_rgba(28,22,18,0.14)]",
                      POLAROID_ROTATIONS[idx % POLAROID_ROTATIONS.length],
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 left-1/2 h-3.5 w-12 -translate-x-1/2 rounded-[2px] bg-[#f4c8a8]/80"
                    />
                    <img
                      src={giftImageUrl(url, 360)}
                      alt={`Scrapbook photo ${idx + 1}`}
                      className="aspect-square w-full object-cover"
                    />
                    <figcaption className="text-center font-mono text-[0.58rem] text-[#6e5a4b]">
                      Memory #{idx + 1}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : null}

            {/* Voice memo card */}
            <section className="flex flex-col gap-3 rounded-2xl border border-[#dfd2c0] bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void mix.toggle()}
                  aria-label={mix.playing ? "Pause message" : mix.ended ? "Replay message" : "Play message"}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f25a1c] text-white shadow-md transition-transform hover:scale-105 active:scale-95"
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
                  <div className="mt-1 flex justify-between font-mono text-[0.62rem] tabular-nums text-[#6e5a4b]">
                    <span>{formatClock(mix.currentTimeMs)}</span>
                    <span>{formatClock(mix.durationMs)}</span>
                  </div>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#efe5d8]">
                <div
                  className="h-full rounded-full bg-[#f25a1c] transition-[width] duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {mix.error ? (
                <p className="text-xs font-semibold text-danger" role="alert">
                  {mix.error}
                </p>
              ) : null}
            </section>
          </div>

          <aside className="flex flex-col gap-2.5 min-[900px]:pt-8" aria-label="Reply to the sender">
            {replyContent}
          </aside>
        </div>

        {live ? <div className="mt-auto flex justify-center pt-2 min-[900px]:justify-start">{makeOneLink}</div> : null}
      </div>
    </div>
  );
}
