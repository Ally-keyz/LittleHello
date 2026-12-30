import { giftImageUrl } from "../../../lib/api.js";
import { cx } from "../../../lib/cx.js";
import { formatClock } from "../../../lib/format.js";
import { PauseIcon, PlayIcon, ReplayIcon } from "../../Icons.js";
import { Waveform } from "../../Waveform/Waveform.js";
import type { RecipientTemplateProps } from "./types.js";

/**
 * 1. Love Letter template: warm stationery paper, wax-seal stamp SVG,
 * postal mark, handwritten-style dedication, and inline voice player.
 */
export function LoveLetterTemplate({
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
        "relative flex w-full flex-1 flex-col bg-[#fbf4e9] text-[#2d1e17]",
        embedded ? "px-3.5 py-3 md:px-5 md:py-5" : "px-4 pt-3 pb-5 md:px-10 md:pt-5 lg:px-16",
      )}
      data-template="love_letter"
    >
      <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4">
        {header}

        <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)] min-[900px]:items-start min-[900px]:gap-8">
          <div className={cx("flex min-w-0 flex-col gap-4", panelOpen && "hidden min-[900px]:flex")}>
            <article
              className="relative overflow-hidden rounded-2xl border border-[#e3d2bc] bg-[#fffaf2] p-5 shadow-[0_14px_40px_rgba(92,58,33,0.1)] md:p-7"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(transparent, transparent 31px, rgba(194,65,12,0.06) 32px)",
              }}
            >
              {/* Postage stamp SVG corner */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-4 flex h-14 w-12 flex-col items-center justify-center rounded-sm border border-dashed border-[#c2410c]/55 bg-[#fff1e8]/80 text-[#c2410c]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  <path d="M12 20.5s-7-4.4-9.2-8.7C1.2 8.7 3.2 5.2 6.8 5.2c1.9 0 3.5 1 5.2 2.8 1.7-1.8 3.3-2.8 5.2-2.8 3.6 0 5.6 3.5 4 6.6-2.2 4.3-9.2 8.7-9.2 8.7Z" />
                </svg>
                <span className="mt-0.5 font-mono text-[0.5rem] font-semibold uppercase tracking-[0.06em]">
                  Air Mail
                </span>
              </div>

              <span className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.14em] text-[#c2410c]">
                {occasionLabel} · Love Letter
              </span>

              <Heading className="mt-2 max-w-[16ch] font-serif text-[clamp(1.6rem,5.8vw,2.5rem)] font-bold italic leading-[1.08] tracking-[-0.02em] text-[#2d1e17]">
                Dear {gift.recipientName},
              </Heading>

              <p className="mt-4 max-w-[38ch] font-serif text-[1.08rem] italic leading-relaxed text-[#433025] md:text-[1.22rem]">
                “{gift.dedication}”
              </p>

              {/* Inline voice player styled as a sealed letter ribbon */}
              <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#e6d6c3] bg-[#fdf6ec] p-3.5">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void mix.toggle()}
                    aria-label={mix.playing ? "Pause message" : mix.ended ? "Replay message" : "Play message"}
                    className={cx(
                      "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#c2410c] text-white shadow-[0_6px_18px_rgba(194,65,12,0.3)] transition-transform hover:scale-105 active:scale-95",
                      reduceMotion && "transition-none",
                    )}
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
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[0.62rem] tabular-nums text-[#7a6051]">
                      <span>{formatClock(mix.currentTimeMs)}</span>
                      <span>{formatClock(mix.durationMs)}</span>
                    </div>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eadbc9]">
                  <div
                    className="h-full rounded-full bg-[#c2410c] transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {mix.error ? (
                  <p className="text-xs font-semibold text-danger" role="alert">
                    {mix.error}
                  </p>
                ) : null}
              </div>

              <div className="mt-5 flex items-end justify-between gap-4 border-t border-[#ebdccc] pt-4">
                <div>
                  <span className="block font-mono text-[0.58rem] uppercase tracking-[0.12em] text-[#8b6f5e]">
                    With love,
                  </span>
                  <span className="font-serif text-xl italic font-semibold text-[#2d1e17]">
                    {gift.senderName}
                  </span>
                </div>
                {/* Wax seal SVG */}
                <span
                  aria-hidden="true"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#e05a2b,#a83106)] text-[0.65rem] font-bold uppercase tracking-[0.06em] text-[#fff6ea] shadow-[0_6px_14px_rgba(168,49,6,0.38)]"
                >
                  LH
                </span>
              </div>
            </article>

            {memoryImages.length > 0 ? (
              <div className="flex flex-wrap gap-3 pt-1">
                {memoryImages.map((url, idx) => (
                  <img
                    key={url}
                    src={giftImageUrl(url, 320)}
                    alt={`Memory ${idx + 1}`}
                    className="h-20 w-20 rounded-xl border-2 border-white object-cover shadow-sm"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <aside
            className="flex flex-col gap-2.5 min-[900px]:pt-6"
            aria-label="Reply to the sender"
          >
            {replyContent}
          </aside>
        </div>

        {live ? <div className="mt-auto flex justify-center pt-2 min-[900px]:justify-start">{makeOneLink}</div> : null}
      </div>
    </div>
  );
}
