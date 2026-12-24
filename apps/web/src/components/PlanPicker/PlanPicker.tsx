import { useId } from "react";
import {
  formatPrice,
  type FullMomentPrice,
  type Plan,
} from "@littlehello/shared";
import { cx } from "../../lib/cx.js";
import { CheckIcon, LockIcon } from "../Icons.js";
import { LottieGiftMark } from "../LottieGiftMark/LottieGiftMark.js";

export interface PlanPickerProps {
  value: Plan;
  onChange: (plan: Plan) => void;
  price: FullMomentPrice;
  labelledBy?: string;
}

type FeatureKind = "included" | "info" | "locked";

interface Feature {
  text: string;
  kind: FeatureKind;
}

const PLAN_FEATURES: Record<Plan, Feature[]> = {
  FREE: [
    { text: "Voice gift with melody, replies and open updates", kind: "included" },
    { text: "LittleHello branding is shown", kind: "info" },
    { text: "Kept for 30 days", kind: "info" },
  ],
  FULL_MOMENT: [
    { text: "Everything in Free", kind: "included" },
    { text: "LittleHello branding removed", kind: "included" },
    { text: "Kept for 1 year", kind: "included" },
  ],
};

function FeatureRow({ feature }: { feature: Feature }) {
  // Spans, not a list: everything inside a <label> must be phrasing content.
  return (
    <span
      className={cx(
        "flex items-start gap-2 leading-snug",
        feature.kind === "locked"
          ? "font-semibold text-accent-strong"
          : feature.kind === "included"
            ? "text-ink"
            : "text-ink-muted",
      )}
    >
      {feature.kind === "locked" ? (
        <LockIcon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
      ) : feature.kind === "included" ? (
        <CheckIcon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
      ) : (
        <span
          className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong"
          aria-hidden="true"
        />
      )}
      <span>{feature.text}</span>
    </span>
  );
}

/** Two honest, selectable plan cards. What Free locks is stated on the card. */
export function PlanPicker({ value, onChange, price, labelledBy }: PlanPickerProps) {
  const groupName = useId();
  const fullPrice = formatPrice(price);

  return (
    <div
      className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-2 md:gap-4"
      role="radiogroup"
      aria-labelledby={labelledBy}
    >
      {(["FREE", "FULL_MOMENT"] as const).map((plan) => {
        const selected = value === plan;
        const isFull = plan === "FULL_MOMENT";
        return (
          <label
            key={plan}
            className={cx(
              "relative flex cursor-pointer flex-col gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3 transition-[background-color,border-color,transform] hover:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-ring md:gap-3 md:p-4",
              selected && "border-accent-fill bg-accent-soft",
            )}
            data-plan={plan}
          >
            <input
              className="pointer-events-none absolute h-px w-px opacity-0"
              type="radio"
              name={groupName}
              value={plan}
              checked={selected}
              onChange={() => onChange(plan)}
            />
            <span className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={cx(
                    "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface text-on-accent [&_svg]:h-3 [&_svg]:w-3",
                    selected && "border-accent-fill bg-accent-fill text-on-accent",
                  )}
                  aria-hidden="true"
                >
                  {selected ? <CheckIcon /> : null}
                </span>
                <span className="font-display text-[1.15rem] font-semibold leading-none tracking-[-0.035em] text-ink md:text-[1.45rem]">
                  {isFull ? "Full moment" : "Free"}
                </span>
                {isFull ? <LottieGiftMark size={30} className="-ml-1 shrink-0" /> : null}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono text-[0.8125rem] font-medium leading-none tracking-[-0.02em] text-ink">
                {isFull ? fullPrice : "Free"}
              </span>
            </span>
            <span className="text-[0.75rem] leading-snug text-ink-muted md:text-[0.82rem]">
              {isFull
                ? "No branding, and a full year to keep it."
                : "A complete little gift for 30 days, replies included. You can upgrade later for branding removal and a full year."}
            </span>
            <span className="flex flex-col gap-1 text-[0.72rem] md:text-[0.78rem]">
              {PLAN_FEATURES[plan].map((feature) => (
                <FeatureRow key={feature.text} feature={feature} />
              ))}
            </span>
          </label>
        );
      })}
    </div>
  );
}
