import { useNavigate } from "react-router";
import { Button } from "../components/Button/Button.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import { PlanPicker } from "../components/PlanPicker/PlanPicker.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { FULL_MOMENT_PRICE } from "../lib/config.js";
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
