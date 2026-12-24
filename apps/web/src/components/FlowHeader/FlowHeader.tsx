import { Link } from "react-router";
import { ArrowLeftIcon } from "../Icons.js";

export interface FlowHeaderProps {
  backTo: string;
  backLabel?: string;
  step?: number;
  totalSteps?: number;
}

/** Back link + quiet "Step X of 6" progress label for sender-flow screens. */
export function FlowHeader({ backTo, backLabel = "Back", step, totalSteps = 6 }: FlowHeaderProps) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Link
        to={backTo}
        className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-xl px-1.5 py-1 text-[0.8125rem] font-medium text-ink-muted no-underline transition-colors hover:bg-accent-soft hover:text-ink"
        aria-label={`Go back: ${backLabel}`}
      >
        <ArrowLeftIcon aria-hidden="true" />
        <span>{backLabel}</span>
      </Link>
      {step !== undefined ? (
        <span className="whitespace-nowrap font-mono text-[0.625rem] font-medium uppercase leading-none tracking-[0.1em] text-ink-muted">
          Step {step} of {totalSteps}
        </span>
      ) : null}
    </div>
  );
}
