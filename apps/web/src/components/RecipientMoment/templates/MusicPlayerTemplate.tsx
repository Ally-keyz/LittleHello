import { motion } from "motion/react";
import { giftImageUrl } from "../../../lib/api.js";
import { cx } from "../../../lib/cx.js";
import { formatClock } from "../../../lib/format.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../../Icons.js";
import { Waveform } from "../../Waveform/Waveform.js";
import type { RecipientTemplateProps } from "./types.js";

/**
 * 2. Music Player template: sleek dark studio deck with a spinning vinyl
 * record SVG, album artwork (first attached photo or occasion emblem),
 * live audio waveform, and track progress.
 */
export function MusicPlayerTemplate({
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
  const coverUrl = memoryImages[0] ? giftImageUrl(memoryImages[0], 480) : null;
  const pct = mix.durationMs > 0 ? Math.min(100, Math.round((mix.currentTimeMs / mix.durationMs) * 100)) : 0;

  return (
    <div
      className={cx(
        "relative flex w-full flex-1 flex-col bg-[#141110] text-[#faf7f4]",
        embedded ? "px-3.5 py-3 md:px-5 md:py-5" : "px-4 pt-3 pb-5 md:px-10 md:pt-5 lg:px-16",
      )}
      style={{
        backgroundImage:
          "radial-gradient(600px 360px at 20% 10%, rgba(242,90,28,0.22) 0%, transparent 62%)",
      }}
      data-template="music_player"
    >
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4">
        <div className="[&_*]:text-[#faf7f4]">{header}</div>

        <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)] min-[900px]:items-start min-[900px]:gap-8">
          <div className={cx("flex min-w-0 flex-col gap-4", panelOpen && "hidden min-[900px]:flex")}>
            <section className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-[#1e1a18] p-5 shadow-2xl md:p-6">
              {/* Album art + spinning vinyl record */}
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                <div className="relative flex h-32 w-44 shrink-0 items-center justify-start sm:h-36 sm:w-48">
                  {/* Vinyl disc */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute right-0 flex h-28 w-28 items-center justify-center rounded-full border border-white/10 bg-[radial-gradient(circle,#2f2a27_0%,#111_28%,#24201d_30%,#0e0c0b_52%,#221f1c_54%,#0c0a09_100%)] shadow-xl sm:h-32 sm:w-32"
                    animate={mix.playing && !reduceMotion ? { rotate: 360 } : { rotate: 0 }}
                    transition={
                      mix.playing && !reduceMotion
                        ? { duration: 4.5, repeat: Infinity, ease: "linear" }
                        : { duration: 0.3 }
                    }
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f25a1c] font-mono text-[0.55rem] font-bold text-[#0b0908]">
                      LH
                    </span>
                  </motion.div>
                  {/* Album cover square */}
                  <div className="relative z-10 h-28 w-28 overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-[#f25a1c] to-[#7c2d12] shadow-lg sm:h-32 sm:w-32">
                    {coverUrl ? (
                      <img src={coverUrl} alt="Album cover" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                        <span className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-white/80">
                          {occasionLabel}
                        </span>
                        <span className="mt-1 font-display text-lg font-bold leading-tight text-white">
                          For {gift.recipientName}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <span className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-[#f25a1c]">
                    Now Playing · Voice Single
                  </span>
                  <Heading className="mt-1 font-display text-[clamp(1.45rem,5vw,2.1rem)] font-bold leading-tight tracking-[-0.03em] text-white">
                    From {gift.senderName}
                  </Heading>
                  <p className="mt-1 text-sm text-white/75">For {gift.recipientName}</p>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">“{gift.dedication}”</p>
                </div>
              </div>

              {/* Waveform & progress bar */}
              <div className="flex flex-col gap-2">
                <div className="rounded-xl bg-black/30 px-3 py-2.5">
                  <Waveform levels={mix.levels} active={mix.playing} />
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#f25a1c] transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[0.64rem] tabular-nums text-white/60">
                  <span>{formatClock(mix.currentTimeMs)}</span>
                  <span>{formatClock(mix.durationMs)}</span>
                </div>
              </div>

              {mix.error ? (
                <p className="text-xs font-semibold text-red-400" role="alert">
                  {mix.error}
                </p>
              ) : null}

              <div className="flex items-center justify-center gap-3 sm:justify-start">
                <button
                  type="button"
                  onClick={() => void mix.toggle()}
                  aria-label={mix.playing ? "Pause message" : mix.ended ? "Replay message" : "Play message"}
                  className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[#f25a1c] px-6 text-sm font-bold text-[#0b0908] shadow-[0_8px_24px_rgba(242,90,28,0.35)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
                >
                  {mix.ended ? (
                    <ReplayIcon size={18} />
                  ) : mix.playing ? (
                    <PauseIcon size={18} />
                  ) : (
                    <PlayIcon size={18} />
                  )}
                  <span>{mix.ended ? "Replay track" : mix.playing ? "Pause" : "Play message"}</span>
                </button>
              </div>
            </section>

            {memoryImages.length > 1 ? (
              <div className="flex flex-wrap gap-2.5">
                {memoryImages.slice(1).map((url, idx) => (
                  <img
                    key={url}
                    src={giftImageUrl(url, 320)}
                    alt={`Memory ${idx + 2}`}
                    className="h-16 w-16 rounded-xl border border-white/15 object-cover"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <aside
            className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 min-[900px]:mt-2"
            aria-label="Reply to the sender"
          >
            {replyContent}
          </aside>
        </div>

        {live ? (
          <div className="mt-auto flex justify-center pt-2 min-[900px]:justify-start [&_a]:text-white [&_a:hover]:bg-white/10">
            {makeOneLink}
          </div>
        ) : null}
      </div>
    </div>
  );
}
