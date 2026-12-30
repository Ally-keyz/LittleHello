import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "../components/Button/Button.js";
import { CreatorPassCard } from "../components/CreatorPassCard/CreatorPassCard.js";
import { CreatorPassModal } from "../components/CreatorPassCard/CreatorPassModal.js";
import { ArrowRightIcon, CheckIcon, CopyIcon, LockIcon } from "../components/Icons.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  getActiveCreatorPass,
  removeGiftFromCreatorPass,
  signOutCreatorPass,
  type CreatorPass,
  type SavedGiftEntry,
} from "../lib/creatorPass.js";
import { cx } from "../lib/cx.js";

type FilterTab = "ALL" | "SINGLE" | "GROUP";

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Unified Creator Management Dashboard.
 * Brings together every single-person gift and Group Voice Surprise saved
 * under the creator's Access Pass (username, secret key, cookie & key file),
 * with filtering, search, quick link copying, and pass controls.
 */
export function DashboardPage() {
  useDocumentMeta("Management Dashboard · LittleHello", true);
  const [pass, setPass] = useState<CreatorPass | null>(() => getActiveCreatorPass());
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const gifts = useMemo(() => pass?.gifts ?? [], [pass]);
  const singleCount = useMemo(() => gifts.filter((g) => g.kind === "SINGLE").length, [gifts]);
  const groupCount = useMemo(() => gifts.filter((g) => g.kind === "GROUP").length, [gifts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gifts.filter((item) => {
      if (filter !== "ALL" && item.kind !== filter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.recipientName.toLowerCase().includes(q) ||
        item.occasion.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q)
      );
    });
  }, [gifts, filter, query]);

  const copyShareLink = async (item: SavedGiftEntry): Promise<void> => {
    const full = item.shareUrl.startsWith("http")
      ? item.shareUrl
      : `${window.location.origin}${item.shareUrl}`;
    try {
      await navigator.clipboard.writeText(item.pin ? `${full}\nPIN: ${item.pin}` : full);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRemove = (item: SavedGiftEntry): void => {
    const updated = removeGiftFromCreatorPass(item.kind, item.id);
    setPass(updated);
  };

  const handleSignOut = (): void => {
    signOutCreatorPass();
    setPass(null);
  };

  return (
    <ScreenLayout
      id="main-content"
      header={
        <div className="flex min-h-8 w-full items-center justify-between gap-4">
          <Wordmark />
          <div className="flex items-center gap-2">
            {pass ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-xl border border-border bg-surface px-3 py-1.5 font-mono text-[0.625rem] font-medium uppercase tracking-[0.08em] text-ink-muted transition-colors hover:border-danger hover:text-danger"
              >
                Sign out
              </button>
            ) : null}
            <Button to="/create/occasion" size="md" variant="secondary">
              + New Gift
            </Button>
          </div>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-5 pb-10">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em] text-accent before:block before:h-0.5 before:w-4 before:rounded-xl before:bg-accent-fill before:content-['']">
              Control Center
            </p>
            <h1 className="mt-1 text-[clamp(1.7rem,6vw,2.45rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
              Your Management Dashboard
            </h1>
            <p className="text-sm text-ink-muted">
              Manage all your voice gifts, Group Voice Surprises, links, PINs, and Access Pass in
              one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button to="/group/create" size="md" trailingIcon={<ArrowRightIcon size={16} />}>
              Create Group Surprise
            </Button>
          </div>
        </div>

        {!pass ? (
          <section className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <LockIcon size={22} />
            </span>
            <div className="max-w-[400px]">
              <h2 className="font-display text-xl font-bold text-ink">
                No Access Pass active in this browser
              </h2>
              <p className="mt-1.5 text-sm text-ink-muted">
                Create your first gift to automatically generate a username &amp; secret key, or
                log in with an existing key or downloaded `.json` pass file.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button type="button" onClick={() => setModalOpen(true)}>
                Log in / Upload key file
              </Button>
              <Button to="/create/occasion" variant="secondary">
                Create a gift
              </Button>
            </div>
          </section>
        ) : (
          <>
            {/* Overview stats */}
            <section
              className="grid grid-cols-3 gap-3"
              aria-label="Dashboard overview statistics"
            >
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="block font-mono text-[0.58rem] uppercase tracking-[0.1em] text-ink-muted">
                  Total gifts
                </span>
                <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-ink sm:text-3xl">
                  {gifts.length}
                </span>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="block font-mono text-[0.58rem] uppercase tracking-[0.1em] text-ink-muted">
                  Single gifts
                </span>
                <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-accent sm:text-3xl">
                  {singleCount}
                </span>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4">
                <span className="block font-mono text-[0.58rem] uppercase tracking-[0.1em] text-ink-muted">
                  Group surprises
                </span>
                <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-ink sm:text-3xl">
                  {groupCount}
                </span>
              </div>
            </section>

            {/* Access pass card */}
            <CreatorPassCard pass={pass} />

            {/* Filter & search toolbar */}
            <section className="flex flex-col gap-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter gifts">
                  {(
                    [
                      { id: "ALL", label: `All (${gifts.length})` },
                      { id: "SINGLE", label: `Single (${singleCount})` },
                      { id: "GROUP", label: `Group (${groupCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={filter === tab.id}
                      onClick={() => setFilter(tab.id)}
                      className={cx(
                        "rounded-xl border px-3 py-1.5 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.06em] transition-colors",
                        filter === tab.id
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border bg-surface text-ink-muted hover:border-accent hover:text-ink",
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                  placeholder="Search by recipient or occasion…"
                  aria-label="Search saved gifts"
                  className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none sm:max-w-[260px]"
                />
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center">
                  <p className="text-sm font-medium text-ink">
                    {gifts.length === 0
                      ? "You haven’t saved any gifts yet."
                      : "No gifts match your search."}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Every Single Gift and Group Voice Surprise you create is tracked here
                    automatically.
                  </p>
                </div>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {filtered.map((item) => (
                    <li
                      key={`${item.kind}-${item.id}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-accent/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cx(
                                "rounded-full px-2 py-0.5 font-mono text-[0.58rem] font-semibold uppercase tracking-[0.08em]",
                                item.kind === "GROUP"
                                  ? "bg-accent-soft text-accent"
                                  : "bg-bg text-ink-muted",
                              )}
                            >
                              {item.kind === "GROUP" ? "Group Surprise" : "Single Gift"}
                            </span>
                            <span className="font-mono text-[0.58rem] uppercase text-ink-muted">
                              {item.occasion.replaceAll("_", " ")}
                            </span>
                          </div>
                          <h2 className="mt-1.5 truncate font-display text-lg font-bold text-ink">
                            For {item.recipientName}
                          </h2>
                          <p className="font-mono text-[0.65rem] text-ink-muted">
                            Created {formatShortDate(item.createdAt)}
                            {item.pin ? ` · PIN ${item.pin}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemove(item)}
                          className="shrink-0 rounded-lg border border-border px-2 py-1 text-[0.65rem] font-semibold text-ink-muted hover:border-danger hover:text-danger"
                          aria-label={`Remove ${item.recipientName} from dashboard`}
                        >
                          Remove
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Link
                          to={item.manageUrl}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent-fill px-3.5 text-xs font-semibold text-on-accent no-underline transition-opacity hover:opacity-90"
                        >
                          Manage &amp; Control
                        </Link>
                        <Link
                          to={item.shareUrl}
                          className="inline-flex min-h-9 items-center rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink no-underline hover:border-accent"
                        >
                          Open link
                        </Link>
                        <button
                          type="button"
                          onClick={() => void copyShareLink(item)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-border bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:border-accent hover:text-ink"
                        >
                          {copiedId === item.id ? (
                            <>
                              <CheckIcon size={13} /> Copied
                            </>
                          ) : (
                            <>
                              <CopyIcon size={13} /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      {modalOpen ? (
        <CreatorPassModal
          activePass={pass}
          onPassChange={(next) => {
            setPass(next);
            if (next) {
              setModalOpen(false);
            }
          }}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </ScreenLayout>
  );
}
