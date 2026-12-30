import { GIFT_TEMPLATES, GIFT_TEMPLATE_META, type GiftTemplate } from "@littlehello/shared";
import { cx } from "../../lib/cx.js";
import { CheckIcon } from "../Icons.js";

export interface TemplatePickerProps {
  value: GiftTemplate;
  onChange: (template: GiftTemplate) => void;
}

function TemplateMiniPreview({ id }: { id: GiftTemplate }) {
  switch (id) {
    case "love_letter":
      return (
        <div className="relative flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border border-[#e3d2bc] bg-[#fffaf2] p-2">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-10 rounded-full bg-[#c2410c]/55" />
            <span className="h-3 w-2.5 rounded-[2px] border border-dashed border-[#c2410c]/60 bg-[#fff1e8]" />
          </div>
          <div className="flex items-end justify-between">
            <span className="font-serif text-[0.65rem] italic font-bold text-[#2d1e17]">Dear You,</span>
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#c2410c] text-[0.4rem] font-bold text-white">
              LH
            </span>
          </div>
        </div>
      );
    case "music_player":
      return (
        <div className="relative flex h-16 w-full items-center gap-2 overflow-hidden rounded-lg border border-white/10 bg-[#181412] p-2">
          <div className="relative h-10 w-12 shrink-0">
            <span className="absolute right-0 top-0.5 h-9 w-9 rounded-full border border-white/15 bg-[#0e0c0b]" />
            <span className="absolute left-0 top-0.5 flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-[#f25a1c] to-[#7c2d12] text-[0.55rem] font-bold text-white">
              ♪
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <span className="h-1.5 w-12 rounded-full bg-white/80" />
            <span className="h-1 w-full rounded-full bg-[#f25a1c]" />
          </div>
        </div>
      );
    case "memory_scrapbook":
      return (
        <div className="relative flex h-16 w-full items-center justify-center gap-2 overflow-hidden rounded-lg border border-[#dfd2c0] bg-[#f5ede2] p-2">
          <span className="h-11 w-9 -rotate-6 rounded-[2px] bg-white p-1 pb-2.5 shadow-sm">
            <span className="block h-full w-full bg-[#f4c8a8]" />
          </span>
          <span className="h-11 w-9 rotate-6 rounded-[2px] bg-white p-1 pb-2.5 shadow-sm">
            <span className="block h-full w-full bg-[#e9c46a]" />
          </span>
          <span className="h-6 w-11 -rotate-2 rounded-sm bg-[#fff4c9] p-1 shadow-sm">
            <span className="block h-1 w-full rounded-full bg-[#75622a]/40" />
          </span>
        </div>
      );
    case "luxury_gift":
      return (
        <div className="relative flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border border-[#d4af37]/50 bg-[#12100e] p-2">
          <span className="font-mono text-[0.45rem] uppercase tracking-[0.18em] text-[#d4af37]">
            Private Edition
          </span>
          <div className="flex items-center justify-between">
            <span className="font-serif text-[0.68rem] font-semibold text-[#fdf7e7]">For You</span>
            <span className="h-4 w-4 rounded-full bg-[#d4af37]" />
          </div>
        </div>
      );
    case "celebration":
      return (
        <div className="relative flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border border-[#f25a1c]/30 bg-[#fff7ed] p-2">
          <div className="flex gap-1">
            <span className="h-2 w-2 rounded-sm bg-[#f25a1c]" />
            <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
            <span className="h-2 w-2 rounded-sm bg-[#ec4899]" />
            <span className="h-2 w-2 rounded-full bg-[#14b8a6]" />
          </div>
          <div className="flex items-center justify-between">
            <span className="font-display text-[0.68rem] font-bold text-[#14100d]">Cheers!</span>
            <span className="h-2 w-10 rounded-full bg-gradient-to-r from-[#f25a1c] via-[#f59e0b] to-[#ec4899]" />
          </div>
        </div>
      );
    default:
      return (
        <div className="relative flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border border-border bg-white p-2">
          <span className="h-1.5 w-10 rounded-full bg-[#f25a1c]" />
          <div className="flex items-center gap-1.5">
            <span className="h-4 w-4 rounded-full bg-[#f25a1c]" />
            <span className="h-1.5 flex-1 rounded-full bg-[#e7dcd5]" />
          </div>
        </div>
      );
  }
}

/**
 * Responsive gallery letting senders choose and switch the recipient viewing
 * template right before publishing, with a miniature visual preview of each style.
 */
export function TemplatePicker({ value, onChange }: TemplatePickerProps) {
  return (
    <section className="flex flex-col gap-2.5" aria-labelledby="gift-style-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="gift-style-heading"
          className="font-mono text-[0.625rem] font-semibold uppercase tracking-[0.11em] text-accent"
        >
          Choose your gift style
        </h2>
        <span className="text-[0.7rem] text-ink-muted">
          Switch anytime before publishing — your voice and notes stay saved.
        </span>
      </div>

      <div
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
        role="radiogroup"
        aria-labelledby="gift-style-heading"
      >
        {GIFT_TEMPLATES.map((id) => {
          const meta = GIFT_TEMPLATE_META[id];
          const selected = value === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(id)}
              className={cx(
                "group relative flex flex-col gap-2 rounded-xl border-[1.5px] bg-surface p-2 text-left transition-[border-color,background-color,box-shadow] hover:border-accent-fill",
                selected
                  ? "border-accent-fill bg-accent-soft/60 shadow-[0_6px_18px_rgba(242,90,28,0.14)]"
                  : "border-border",
              )}
              data-template-option={id}
            >
              <TemplateMiniPreview id={id} />
              <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-display text-[0.8rem] font-bold leading-tight text-ink">
                    {meta.label}
                  </span>
                  {selected ? (
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-fill text-on-accent [&_svg]:h-2.5 [&_svg]:w-2.5">
                      <CheckIcon />
                    </span>
                  ) : null}
                </div>
                <span className="line-clamp-2 text-[0.65rem] leading-snug text-ink-muted">
                  {meta.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
