import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import {
  dedicationStepSchema,
  fieldErrors,
  LIMITS,
  type DedicationFieldErrors,
} from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import { ImageAttach } from "../components/ImageAttach/ImageAttach.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { useDraft } from "../state/useDraft.js";

type FieldName = keyof DedicationFieldErrors;

const INPUT_CLASS =
  "w-full rounded-xl border-[1.5px] border-border-strong bg-surface px-3.5 text-sm text-ink transition-colors placeholder:text-ink-muted/80 hover:border-accent focus:border-accent aria-[invalid=true]:border-danger";
const LABEL_CLASS = "text-[0.8125rem] font-semibold leading-tight text-ink";
const ERROR_CLASS = "text-[0.72rem] font-semibold leading-snug text-danger";

const MESSAGE_EMOJIS = [
  "❤️",
  "😍",
  "🥰",
  "😘",
  "😊",
  "🥳",
  "🎉",
  "🎁",
  "✨",
  "🙏",
  "🔥",
  "💕",
] as const;

export function DedicationPage() {
  useDocumentMeta("Names and dedication · LittleHello");
  const navigate = useNavigate();
  const { draft, updateDraft } = useDraft();
  const [errors, setErrors] = useState<DedicationFieldErrors>({});
  const recipientRef = useRef<HTMLInputElement | null>(null);
  const senderRef = useRef<HTMLInputElement | null>(null);
  const dedicationRef = useRef<HTMLTextAreaElement | null>(null);

  const clearError = (field: FieldName): void => {
    setErrors((previous) => {
      if (!previous[field]) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const focusField = (field: FieldName): void => {
    if (field === "recipientName") {
      recipientRef.current?.focus();
    } else if (field === "senderName") {
      senderRef.current?.focus();
    } else {
      dedicationRef.current?.focus();
    }
  };

  const addEmoji = (emoji: string): void => {
    if (draft.dedication.length + emoji.length > LIMITS.dedicationMax) {
      return;
    }
    updateDraft({ dedication: `${draft.dedication}${emoji}` });
    clearError("dedication");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const parsed = dedicationStepSchema.safeParse({
      recipientName: draft.recipientName,
      senderName: draft.senderName,
      dedication: draft.dedication,
    });
    if (!parsed.success) {
      const nextErrors = fieldErrors<FieldName>(parsed.error.issues);
      setErrors(nextErrors);
      const first = (["recipientName", "senderName", "dedication"] as const).find(
        (field) => nextErrors[field],
      );
      if (first) {
        focusField(first);
      }
      return;
    }
    updateDraft(parsed.data);
    navigate("/create/record");
  };

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      header={<FlowHeader backTo="/create/occasion" backLabel="Occasion" step={2} />}
      footer={
        <Button type="submit" form="dedication-form" fullWidth>
          Continue
        </Button>
      }
    >
      <div className="flex w-full flex-col gap-3 lg:grid lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-10">
        <div className="flex max-w-[560px] flex-col gap-1.5 lg:sticky lg:top-6">
          <h1 className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]">
            A few words, then your voice.
          </h1>
          <p className="max-w-[30em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
            Their name opens the envelope. Your line is the first thing they’ll read.
          </p>
        </div>

        <form
          id="dedication-form"
          className="flex flex-col gap-3 md:gap-4 lg:mt-1 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-6"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS} htmlFor="recipient-name">
              Their name
            </label>
            <input
              ref={recipientRef}
              id="recipient-name"
              className={`${INPUT_CLASS} h-11`}
              type="text"
              value={draft.recipientName}
              onChange={(event) => {
                updateDraft({ recipientName: event.currentTarget.value });
                clearError("recipientName");
              }}
              placeholder="e.g. Amina"
              maxLength={LIMITS.nameMax}
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              aria-required="true"
              aria-invalid={errors.recipientName ? "true" : undefined}
              aria-describedby={errors.recipientName ? "recipient-name-error" : undefined}
            />
            {errors.recipientName ? (
              <p id="recipient-name-error" className={ERROR_CLASS} role="alert">
                {errors.recipientName}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={LABEL_CLASS} htmlFor="sender-name">
              Your name
            </label>
            <input
              ref={senderRef}
              id="sender-name"
              className={`${INPUT_CLASS} h-11`}
              type="text"
              value={draft.senderName}
              onChange={(event) => {
                updateDraft({ senderName: event.currentTarget.value });
                clearError("senderName");
              }}
              placeholder="e.g. Sam"
              maxLength={LIMITS.nameMax}
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              aria-required="true"
              aria-invalid={errors.senderName ? "true" : undefined}
              aria-describedby={errors.senderName ? "sender-name-error" : undefined}
            />
            {errors.senderName ? (
              <p id="sender-name-error" className={ERROR_CLASS} role="alert">
                {errors.senderName}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label className={LABEL_CLASS} htmlFor="dedication">
                One line for them
              </label>
              <span
                className="font-mono text-[0.625rem] font-medium tabular-nums text-ink-muted"
                aria-hidden="true"
              >
                {draft.dedication.length} / {LIMITS.dedicationMax}
              </span>
            </div>
            <textarea
              ref={dedicationRef}
              id="dedication"
              className={`${INPUT_CLASS} min-h-[72px] resize-y py-2.5 leading-snug`}
              rows={2}
              value={draft.dedication}
              onChange={(event) => {
                updateDraft({ dedication: event.currentTarget.value.slice(0, LIMITS.dedicationMax) });
                clearError("dedication");
              }}
              placeholder="A little something they’ll read as they open it…"
              maxLength={LIMITS.dedicationMax}
              aria-required="true"
              aria-invalid={errors.dedication ? "true" : undefined}
              aria-describedby={
                errors.dedication ? "dedication-error dedication-helper" : "dedication-helper"
              }
            />
            {errors.dedication ? (
              <p id="dedication-error" className={ERROR_CLASS} role="alert">
                {errors.dedication}
              </p>
            ) : null}
            <p id="dedication-helper" className="text-[0.72rem] leading-snug text-ink-muted">
              Up to {LIMITS.dedicationMax} characters. You can say the rest in your voice.
            </p>
            <div className="mt-1 flex flex-col gap-1">
              <span className="font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.08em] text-ink-muted">
                Attach an emoji to your message
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MESSAGE_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="font-emoji inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface p-0 text-[1.25rem] leading-none transition-colors hover:border-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Add ${emoji} to your message`}
                    title={`Add ${emoji}`}
                    disabled={draft.dedication.length + emoji.length > LIMITS.dedicationMax}
                    onClick={() => addEmoji(emoji)}
                  >
                    <span aria-hidden="true">{emoji}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ImageAttach />
        </form>
      </div>
    </ScreenLayout>
  );
}
