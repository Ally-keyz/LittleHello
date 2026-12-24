import { Button } from "../components/Button/Button.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";

export function NotFoundPage() {
  useDocumentMeta("Page not found · LittleHello", true);
  return (
    <ScreenLayout id="main-content" header={<Wordmark />}>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
        <h1 className="max-w-[12em] text-[clamp(1.6rem,6.5vw,2rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
          This page wandered off.
        </h1>
        <p className="max-w-[26em] text-[0.82rem] leading-snug text-ink-muted">
          The link may be incomplete. A little moment is still only a tap away.
        </p>
        <div className="mt-1 w-full max-w-[320px]">
          <Button to="/" fullWidth>
            Back to LittleHello
          </Button>
        </div>
      </div>
    </ScreenLayout>
  );
}
