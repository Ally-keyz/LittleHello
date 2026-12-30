import { useState } from "react";
import { downloadCreatorPassFile, type CreatorPass } from "../../lib/creatorPass.js";
import { Button } from "../Button/Button.js";
import { CheckIcon, CopyIcon, LockIcon } from "../Icons.js";

export interface CreatorPassCardProps {
  pass: CreatorPass;
  compact?: boolean;
}

/**
 * Displays the creator's generated username & secret key after creating or
 * publishing a gift, with a one-click download for a small `.json` backup file
 * that restores their saved gifts in any browser.
 */
export function CreatorPassCard({ pass, compact = false }: CreatorPassCardProps) {
  const [copiedField, setCopiedField] = useState<"username" | "key" | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  const copyValue = async (value: string, field: "username" | "key"): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be blocked; inputs remain selectable.
    }
  };

  const handleDownload = (): void => {
    downloadCreatorPassFile(pass);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2600);
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-accent/35 bg-accent-soft/60 p-3.5 md:p-4"
      aria-label="Your LittleHello Access Pass"
    >
      <div className="flex items-start gap-2.5">
        <span
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-fill text-on-accent"
          aria-hidden="true"
        >
          <LockIcon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <span className="font-mono text-[0.58rem] font-semibold uppercase tracking-[0.11em] text-accent">
            Your Access Pass
          </span>
          <h2 className="font-display text-[0.98rem] font-bold leading-tight text-ink">
            Come back anytime with your key
          </h2>
          {!compact ? (
            <p className="mt-0.5 text-[0.72rem] leading-snug text-ink-muted">
              Saved in this browser’s cookies &amp; storage. Download the small backup file so you
              can sign back in on any device.
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2">
          <div className="min-w-0">
            <span className="block font-mono text-[0.5625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
              Username
            </span>
            <span className="block truncate font-mono text-[0.78rem] font-semibold text-ink">
              {pass.username}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void copyValue(pass.username, "username")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg text-ink transition-colors hover:border-accent"
            aria-label="Copy username"
          >
            {copiedField === "username" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2">
          <div className="min-w-0">
            <span className="block font-mono text-[0.5625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
              Secret key
            </span>
            <span className="block truncate font-mono text-[0.78rem] font-semibold tracking-[0.04em] text-ink">
              {pass.secretKey}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void copyValue(pass.secretKey, "key")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg text-ink transition-colors hover:border-accent"
            aria-label="Copy secret key"
          >
            {copiedField === "key" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          </button>
        </div>
      </div>

      <Button
        type="button"
        variant="secondary"
        size="md"
        fullWidth
        onClick={handleDownload}
        leadingIcon={downloaded ? <CheckIcon size={16} /> : undefined}
      >
        {downloaded ? "Key file downloaded!" : "Download small key file (.json)"}
      </Button>
    </section>
  );
}
