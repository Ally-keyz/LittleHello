import { useEffect, useRef } from "react";
import type { Occasion } from "@littlehello/shared";
import { Button } from "../Button/Button.js";
import { CheckIcon } from "../Icons.js";
import { ScreenLayout } from "../ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../Wordmark/Wordmark.js";

/**
 * Confirmation shown after a gift is deleted — both when this tab deleted it
 * and when another tab/window deleted it and the change arrived over Socket.IO.
 */
export function DeletedMoment({ occasion }: { occasion?: Occasion }) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <ScreenLayout id="main-content" theme={occasion} header={<Wordmark />}>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
        <span
          className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent-fill"
          aria-hidden="true"
        >
          <CheckIcon size={24} />
        </span>
        <h1
          className="max-w-[12em] text-[clamp(1.7rem,6.5vw,2.2rem)] font-bold leading-tight tracking-[-0.04em] text-ink outline-none md:text-[2.8rem]"
          tabIndex={-1}
          ref={headingRef}
        >
          This moment has been deleted.
        </h1>
        <p className="max-w-[27em] text-[0.82rem] leading-snug text-ink-muted md:text-sm">
          The gift, its audio and every reply are gone for good. The gift link no longer opens.
        </p>
        <div className="mt-1 w-full max-w-[320px]">
          <Button to="/" fullWidth>
            Make a little moment
          </Button>
        </div>
      </div>
    </ScreenLayout>
  );
}
