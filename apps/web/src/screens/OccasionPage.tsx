import { useId, useRef } from "react";
import { useNavigate } from "react-router";
import { OCCASION_META, OCCASIONS, type Occasion } from "@littlehello/shared";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import { CheckIcon } from "../components/Icons.js";
import { OccasionIcon } from "../components/OccasionIcon/OccasionIcon.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { cx } from "../lib/cx.js";
import { occasionMoodStyle } from "../lib/occasionMood.js";
import { useDraft } from "../state/useDraft.js";

export function OccasionPage() {
  useDocumentMeta("The occasion · LittleHello");
  const navigate = useNavigate();
  const { draft, updateDraft } = useDraft();
  const groupName = useId();
  const selectingRef = useRef(false);

  const chooseOccasion = (occasion: Occasion): void => {
    if (selectingRef.current) {
      return;
    }
    selectingRef.current = true;
    updateDraft({ occasion });
    navigate("/create/dedication");
  };

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      header={<FlowHeader backTo="/" backLabel="Home" step={1} />}
    >
      <div className="flex max-w-[560px] flex-col gap-1.5">
        <h1
          id="occasion-heading"
          className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]"
        >
          What’s the moment?
        </h1>
        <p className="max-w-[36em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
          Choose a feeling. It shapes the colours and the melodies we suggest.
        </p>
      </div>

      <div
        className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3"
        role="radiogroup"
        aria-labelledby="occasion-heading"
      >
        {OCCASIONS.map((occasion) => {
          const meta = OCCASION_META[occasion];
          const selected = draft.occasion === occasion;
          return (
            <label
              key={occasion}
              className={cx(
                "relative flex min-h-[104px] cursor-pointer flex-col items-start gap-1.5 rounded-xl border-[1.5px] border-border bg-surface p-2.5 transition-[background-color,border-color] hover:border-accent-fill md:min-h-[130px] md:gap-3 md:p-4",
                selected && "border-accent-fill bg-accent-soft",
              )}
              style={occasionMoodStyle(occasion, { glow: false })}
              onClick={() => chooseOccasion(occasion)}
            >
              <input
                className="pointer-events-none absolute h-px w-px opacity-0"
                type="radio"
                name={groupName}
                value={occasion}
                checked={selected}
                onChange={() => chooseOccasion(occasion)}
              />
              <span className="flex w-full items-center justify-between">
                <span
                  className={cx(
                    "inline-flex h-9 w-9 items-center justify-center rounded-xl bg-bg transition-colors md:h-10 md:w-10",
                    selected && "bg-accent-fill",
                  )}
                  aria-hidden="true"
                >
                  <OccasionIcon occasion={occasion} size={24} />
                </span>
                <span
                  className={cx(
                    "inline-flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface text-on-accent [&_svg]:h-3 [&_svg]:w-3 [&_svg]:stroke-[2.8]",
                    selected && "border-accent-fill bg-accent-fill text-on-accent",
                  )}
                  aria-hidden="true"
                >
                  {selected ? <CheckIcon /> : null}
                </span>
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-display text-[0.9rem] font-semibold leading-tight tracking-[-0.025em] text-ink [overflow-wrap:anywhere] md:text-[1.05rem]">
                  {meta.label}
                </span>
                <span className="text-[0.68rem] leading-snug text-ink-muted md:text-[0.76rem]">
                  {meta.blurb}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </ScreenLayout>
  );
}
