import { useNavigate } from "react-router";
import { Button } from "../components/Button/Button.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import { PlanPicker } from "../components/PlanPicker/PlanPicker.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { FULL_MOMENT_PRICE } from "../lib/config.js";
import { cx } from "../lib/cx.js";
import { useDraft } from "../state/useDraft.js";

export function PlanPage() {
  useDocumentMeta("Choose a plan · LittleHello");
  const navigate = useNavigate();
  const { draft, updateDraft } = useDraft();

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      header={<FlowHeader backTo="/create/preview" backLabel="Preview" step={5} />}
      footer={
        <Button fullWidth onClick={() => navigate("/create/share")}>
          Continue
        </Button>
      }
    >
      <div className="flex w-full flex-col gap-3 md:gap-4">
        <div className="flex max-w-[680px] flex-col gap-1.5">
          <h1
            id="plan-heading"
            className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]"
          >
            Choose how to send it
          </h1>
          <p className="max-w-[38em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
            Both plans include the voice gift, its melody, replies and open updates. The difference
            is what you see afterwards, and how long it stays.
          </p>
        </div>

        <PlanPicker
          value={draft.plan}
          onChange={(plan) => updateDraft({ plan })}
          price={FULL_MOMENT_PRICE}
          labelledBy="plan-heading"
        />

        <label
          htmlFor="require-pin"
          className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 transition-colors hover:border-accent md:items-center md:px-4"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[0.8rem] font-semibold leading-snug text-ink md:text-[0.875rem]">
              Require a 4-digit PIN to open
            </span>
            <span
              id="require-pin-helper"
              className="text-[0.7rem] leading-snug text-ink-muted md:text-[0.78rem]"
            >
              {draft.requirePin
                ? "On — you’ll share a PIN together with the gift link."
                : "Off — no PIN needed; anyone with the gift link can open it."}
            </span>
          </span>
          <span className="relative inline-flex shrink-0 items-center self-center">
            <input
              id="require-pin"
              type="checkbox"
              role="switch"
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              checked={draft.requirePin}
              onChange={(event) => updateDraft({ requirePin: event.currentTarget.checked })}
              aria-label="Require a 4-digit PIN to open"
              aria-describedby="require-pin-helper"
            />
            <span
              aria-hidden="true"
              className={cx(
                "pointer-events-none flex h-6 w-11 items-center rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring",
                draft.requirePin
                  ? "justify-end border-accent-fill bg-accent-fill"
                  : "justify-start border-border-strong bg-surface-soft",
              )}
            >
              <span className="mx-0.5 h-5 w-5 rounded-full bg-surface" />
            </span>
          </span>
        </label>

        <p
          className="max-w-[720px] rounded-xl border border-border bg-paper px-3.5 py-2.5 text-[0.72rem] leading-snug text-ink md:text-[0.8rem] [&_strong]:font-semibold"
          id="plan-note"
        >
          <strong>Replies are included on both plans.</strong> A Free gift can be upgraded later to
          remove LittleHello branding and keep it for a full year.
        </p>
      </div>
    </ScreenLayout>
  );
}
