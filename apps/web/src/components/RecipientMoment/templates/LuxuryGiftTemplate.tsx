import { giftImageUrl } from "../../../lib/api.js";
import { cx } from "../../../lib/cx.js";
import { formatClock } from "../../../lib/format.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../../Icons.js";
import { Waveform } from "../../Waveform/Waveform.js";
import type { RecipientTemplateProps } from "./types.js";

/**
 * 4. Luxury Gift template: obsidian dark surface, brushed gold accents,
 * delicate hairline framing, and refined editorial voice playback.
 */
export function LuxuryGiftTemplate({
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
        "relative flex w-full flex-1 flex-col bg-[#0e0c0a] text-[#f9f3e3]",
        embedded ? "px-3.5 py-3 md:px-5 md:py-5" : "px-4 pt-3 pb-5 md:px-10 md:pt-5 lg:px-16",
      )}
      style={{
        backgroundImage:
          "radial-gradient(640px 380px at 50% 0%, rgba(212,175,55,0.14) 0%, transparent 65%)",
      }}
      data-template="luxury_gift"
    >
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4">
        <div className="[&_*]:text-[#f9f3e3]">{header}</div>

        <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)] min-[900px]:items-start min-[900px]:gap-8">
          <div className={cx("flex min-w-0 flex-col gap-4", panelOpen && "hidden min-[900px]:flex")}>
            <section className="relative overflow-hidden rounded-2xl border border-[#d4af37]/40 bg-[#15120e] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.5)] md:p-8">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-xl border border-[#d4af37]/15"
              />
              <div className="relative z-10 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[0.58rem] font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
                    {occasionLabel} · Private Edition
                  </span>
                  <span className="h-px flex-1 bg-gradient-to-r from-[#d4af37]/50 to-transparent" />
                </div>

                <div>
                  <Heading className="font-serif text-[clamp(1.7rem,6vw,2.65rem)] font-semibold leading-[1.06] tracking-[-0.01em] text-[#fdf7e7]">
                    For {gift.recipientName}
                  </Heading>
                  <p className="mt-1 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-[#c7b892]">
                    From {gift.senderName}
                  </p>
                </div>

                <p className="max-w-[38ch] font-serif text-[1.06rem] italic leading-relaxed text-[#ece2c6]">
                  “{gift.dedication}”
                </p>

                <div className="mt-2 flex flex-col gap-3 rounded-xl border border-[#d4af37]/25 bg-black/35 p-4">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => void mix.toggle()}
                      aria-label={mix.playing ? "Pause message" : mix.ended ? "Replay message" : "Play message"}
                      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#d4af37] bg-[#d4af37] text-[#12100d] shadow-[0_6px_22px_rgba(212,175,55,0.35)] transition-transform hover:scale-105 active:scale-95"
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
                      <div className="mt-1.5 flex justify-between font-mono text-[0.62rem] tabular-nums text-[#c7b892]">
                        <span>{formatClock(mix.currentTimeMs)}</span>
                        <span>{formatClock(mix.durationMs)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#b89225] via-[#f1d57d] to-[#d4af37] transition-[width] duration-150"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {mix.error ? (
                    <p className="text-xs font-semibold text-red-400" role="alert">
                      {mix.error}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {memoryImages.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {memoryImages.map((url, idx) => (
                  <img
                    key={url}
                    src={giftImageUrl(url, 320)}
                    alt={`Memory ${idx + 1}`}
                    className="h-20 w-20 rounded-xl border border-[#d4af37]/45 object-cover shadow-lg"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <aside
            className="flex flex-col gap-2.5 rounded-2xl border border-[#d4af37]/25 bg-white/[0.03] p-4 min-[900px]:mt-2"
            aria-label="Reply to the sender"
          >
            {replyContent}
          </aside>
        </div>

        {live ? (
          <div className="mt-auto flex justify-center pt-2 min-[900px]:justify-start [&_a]:text-[#f9f3e3] [&_a:hover]:bg-white/10">
            {makeOneLink}
          </div>
        ) : null}
      </div>
    </div>
  );
}
