import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { LIMITS, OCCASION_META, type Plan } from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { CreatorPassCard } from "../components/CreatorPassCard/CreatorPassCard.js";
import {
  ArrowRightIcon,
  CheckIcon,
  PauseIcon,
  PlayIcon,
} from "../components/Icons.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  deleteGroupContribution,
  giftImageUrl,
  loadGroupContributionAudioForCreator,
  loadGroupManagement,
  publishGroupSurprise,
  reorderGroupContributions,
  updateGroupSettings,
} from "../lib/api.js";
import {
  getActiveCreatorPass,
  saveGiftToCreatorPass,
  type CreatorPass,
} from "../lib/creatorPass.js";
import { cx } from "../lib/cx.js";
import { formatClock } from "../lib/format.js";
import type {
  GroupContribution,
  GroupPublishResult,
  GroupSurprise,
} from "../lib/models.js";
import { useGroupRealtime } from "../lib/useGroupRealtime.js";

function formatDeadline(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function GroupManagePage() {
  const { creatorToken = "" } = useParams<{ creatorToken: string }>();
  useDocumentMeta("Manage Group Surprise · LittleHello", true);

  const [group, setGroup] = useState<GroupSurprise | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [contributions, setContributions] = useState<GroupContribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedGift, setCopiedGift] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishPlan, setPublishPlan] = useState<Plan>("FREE");
  const [publishRequirePin, setPublishRequirePin] = useState(true);
  const [publishResult, setPublishResult] = useState<GroupPublishResult | null>(null);
  const [creatorPass, setCreatorPass] = useState<CreatorPass | null>(() => getActiveCreatorPass());

  // Settings editor
  const [editingSettings, setEditingSettings] = useState(false);
  const [nextMax, setNextMax] = useState(6);
  const [nextDedication, setNextDedication] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // Audio preview player
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlsRef = useRef<Map<string, string>>(new Map());

  const refresh = useCallback(async () => {
    try {
      const data = await loadGroupManagement(creatorToken);
      if (!data) {
        setGroup(null);
        setLoading(false);
        return;
      }
      setGroup(data.group);
      setInviteUrl(
        data.inviteUrl ||
          (data.inviteToken ? `${window.location.origin}/group/invite/${data.inviteToken}` : null),
      );
      setContributions(data.contributions);
      setPublishRequirePin(data.group.requirePin);
      setNextMax(data.group.maxContributors);
      setNextDedication(data.group.dedication);
      setLoading(false);
    } catch {
      setLoading(false);
    }
  }, [creatorToken]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const urls = audioUrlsRef.current;
    return () => {
      audioRef.current?.pause();
      for (const url of urls.values()) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  useGroupRealtime(group ? creatorToken : null, {
    onConnectionChange: setLiveConnected,
    onResync: () => void refresh(),
    onContributionAdded: (item) => {
      setContributions((prev) => {
        if (prev.some((existing) => existing.id === item.id)) {
          return prev;
        }
        return [...prev, item].sort((a, b) => a.order - b.order);
      });
      setGroup((prev) =>
        prev
          ? {
              ...prev,
              contributionCount: prev.contributionCount + 1,
              spotsLeft: Math.max(0, prev.maxContributors - (prev.contributionCount + 1)),
            }
          : prev,
      );
    },
    onContributionRemoved: (contributionId) => {
      setContributions((prev) => prev.filter((item) => item.id !== contributionId));
      setGroup((prev) =>
        prev
          ? {
              ...prev,
              contributionCount: Math.max(0, prev.contributionCount - 1),
              spotsLeft: Math.min(prev.maxContributors, prev.spotsLeft + 1),
            }
          : prev,
      );
    },
    onContributionsReordered: (contributionIds) => {
      setContributions((prev) => {
        const byId = new Map(prev.map((item) => [item.id, item]));
        return contributionIds
          .map((id, idx) => {
            const item = byId.get(id);
            return item ? { ...item, order: idx } : null;
          })
          .filter((item): item is GroupContribution => Boolean(item));
      });
    },
    onGroupUpdated: (updated) => {
      setGroup(updated);
    },
    onGroupPublished: ({ giftId }) => {
      setGroup((prev) => (prev ? { ...prev, status: "PUBLISHED", publishedGiftId: giftId } : prev));
    },
  });

  const handleCopy = async (value: string, which: "invite" | "gift"): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      if (which === "invite") {
        setCopiedInvite(true);
        window.setTimeout(() => setCopiedInvite(false), 2000);
      } else {
        setCopiedGift(true);
        window.setTimeout(() => setCopiedGift(false), 2000);
      }
    } catch {
      setError("Could not copy automatically — please select and copy the link.");
    }
  };

  const togglePreview = async (contributionId: string): Promise<void> => {
    if (playingId === contributionId) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    audioRef.current?.pause();
    setError(null);
    try {
      let url = audioUrlsRef.current.get(contributionId);
      if (!url) {
        const blob = await loadGroupContributionAudioForCreator(creatorToken, contributionId);
        if (!blob) {
          setError("Audio recording not found.");
          return;
        }
        url = URL.createObjectURL(blob);
        audioUrlsRef.current.set(contributionId, url);
      }
      const element = new Audio(url);
      element.onended = () => setPlayingId(null);
      element.onerror = () => {
        setPlayingId(null);
        setError("Could not play this recording.");
      };
      audioRef.current = element;
      setPlayingId(contributionId);
      await element.play();
    } catch {
      setPlayingId(null);
      setError("Could not play this recording.");
    }
  };

  const handleRemove = async (contributionId: string): Promise<void> => {
    if (busyId) {
      return;
    }
    setBusyId(contributionId);
    setError(null);
    try {
      if (playingId === contributionId) {
        audioRef.current?.pause();
        setPlayingId(null);
      }
      await deleteGroupContribution(creatorToken, contributionId);
      setContributions((prev) =>
        prev
          .filter((item) => item.id !== contributionId)
          .map((item, idx) => ({ ...item, order: idx })),
      );
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove contribution.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1): Promise<void> => {
    const target = index + direction;
    if (target < 0 || target >= contributions.length || busyId) {
      return;
    }
    const next = [...contributions];
    const [moved] = next.splice(index, 1);
    if (!moved) {
      return;
    }
    next.splice(target, 0, moved);
    const normalized = next.map((item, idx) => ({ ...item, order: idx }));
    setContributions(normalized);
    setBusyId(moved.id);
    setError(null);
    try {
      await reorderGroupContributions(
        creatorToken,
        normalized.map((item) => item.id),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder contributions.");
      void refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (): Promise<void> => {
    setSavingSettings(true);
    setError(null);
    try {
      const updated = await updateGroupSettings(creatorToken, {
        maxContributors: nextMax,
        dedication: nextDedication.trim(),
      });
      setGroup(updated);
      setEditingSettings(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePublish = async (): Promise<void> => {
    if (publishing || contributions.length === 0) {
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const result = await publishGroupSurprise(creatorToken, {
        plan: publishPlan,
        requirePin: publishRequirePin,
      });
      setPublishResult(result);
      setGroup((prev) =>
        prev ? { ...prev, status: "PUBLISHED", publishedGiftId: result.giftId } : prev,
      );
      if (group) {
        setCreatorPass(
          saveGiftToCreatorPass(
            {
              kind: "GROUP",
              id: result.giftId,
              recipientName: group.recipientName,
              occasion: group.occasion,
              manageUrl: `/manage/${result.managementToken}`,
              shareUrl: `/gift/${result.giftId}`,
              pin: result.pin,
              createdAt: result.publishedAt,
            },
            group.senderName,
          ),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish the group surprise.");
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div
          className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-2.5 text-center text-[0.82rem] font-medium text-ink-muted"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-2.5 w-2.5 animate-gift-loader rounded-full bg-accent-fill"
            aria-hidden="true"
          />
          Loading your group surprise…
        </div>
      </ScreenLayout>
    );
  }

  if (!group) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <h1 className="text-2xl font-bold text-ink">Management link not found</h1>
          <p className="text-sm text-ink-muted">
            Check that you copied the full creator link, or start a new Group Surprise.
          </p>
          <Button to="/group/create">Create a Group Surprise</Button>
        </div>
      </ScreenLayout>
    );
  }

  const progressPct = Math.min(
    100,
    Math.round((contributions.length / Math.max(1, group.maxContributors)) * 100),
  );
  const occasionLabel = OCCASION_META[group.occasion].label;
  const fullInviteUrl =
    inviteUrl && inviteUrl.startsWith("http")
      ? inviteUrl
      : inviteUrl
        ? `${window.location.origin}${inviteUrl}`
        : "";
  const publishedGiftUrl = publishResult
    ? `${window.location.origin}/gift/${publishResult.giftId}`
    : group.publishedGiftId
      ? `${window.location.origin}/gift/${group.publishedGiftId}`
      : "";

  return (
    <ScreenLayout
      id="main-content"
      theme={group.occasion}
      header={
        <div className="flex min-h-8 w-full items-center justify-between gap-4">
          <Wordmark />
          <span
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[0.6rem] font-medium uppercase tracking-[0.08em]",
              liveConnected
                ? "border-accent/40 bg-accent-soft text-accent"
                : "border-border bg-surface text-ink-muted",
            )}
          >
            <span
              className={cx(
                "h-1.5 w-1.5 rounded-full",
                liveConnected ? "bg-accent-fill" : "bg-ink-muted/50",
              )}
              aria-hidden="true"
            />
            {liveConnected ? "Live updates" : "Connecting"}
          </span>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5 pb-10">
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.11em] text-accent">
            {occasionLabel} · Group Surprise
          </span>
          <h1 className="text-[clamp(1.65rem,6vw,2.3rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
            Surprise for {group.recipientName}
          </h1>
          <p className="text-sm text-ink-muted">“{group.dedication}”</p>
        </div>

        {/* Progress card */}
        {creatorPass ? <CreatorPassCard pass={creatorPass} compact /> : null}
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="font-display text-2xl font-bold tabular-nums text-ink">
                {contributions.length}
              </span>
              <span className="ml-1.5 text-sm text-ink-muted">
                of {group.maxContributors} voices collected
              </span>
            </div>
            <span className="font-mono text-[0.68rem] text-ink-muted">
              Deadline: {formatDeadline(group.invitationDeadline)}
            </span>
          </div>
          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-bg"
            role="progressbar"
            aria-valuenow={contributions.length}
            aria-valuemin={0}
            aria-valuemax={group.maxContributors}
          >
            <div
              className="h-full rounded-full bg-accent-fill transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {group.status === "COLLECTING" && fullInviteUrl ? (
            <div className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
              <span className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
                Share this invitation link with contributors (no account required)
              </span>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={fullInviteUrl}
                  aria-label="Invitation link"
                  className="h-11 flex-1 rounded-xl border border-border-strong bg-bg px-3 font-mono text-xs text-ink"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => void handleCopy(fullInviteUrl, "invite")}
                >
                  {copiedInvite ? "Copied!" : "Copy invite link"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  to={`/group/manage/${encodeURIComponent(creatorToken)}/preview`}
                  variant="secondary"
                  size="md"
                >
                  Preview recipient page
                </Button>
                <button
                  type="button"
                  onClick={() => setEditingSettings((v) => !v)}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  {editingSettings ? "Close settings" : "Edit settings"}
                </button>
              </div>
              {editingSettings ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-bg p-3.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="edit-max"
                      className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ink-muted"
                    >
                      Max contributors ({nextMax})
                    </label>
                    <input
                      id="edit-max"
                      type="range"
                      min={Math.max(LIMITS.groupMinContributors, contributions.length)}
                      max={LIMITS.groupMaxContributors}
                      value={nextMax}
                      onChange={(e) => setNextMax(Number(e.currentTarget.value))}
                      className="accent-[#f25a1c]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="edit-dedication"
                      className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ink-muted"
                    >
                      Shared dedication
                    </label>
                    <textarea
                      id="edit-dedication"
                      rows={2}
                      maxLength={LIMITS.dedicationMax}
                      value={nextDedication}
                      onChange={(e) => setNextDedication(e.currentTarget.value)}
                      className="rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                    />
                  </div>
                  <Button
                    type="button"
                    size="md"
                    disabled={savingSettings}
                    onClick={() => void handleSaveSettings()}
                  >
                    {savingSettings ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {error ? (
          <p
            className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm font-semibold text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {/* Published banner */}
        {group.status === "PUBLISHED" ? (
          <section className="flex flex-col gap-3 rounded-xl border border-accent/40 bg-accent-soft p-5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent-fill text-on-accent [&_svg]:h-4 [&_svg]:w-4">
                <CheckIcon />
              </span>
              <h2 className="font-display text-lg font-bold text-ink">
                Your Group Surprise is published!
              </h2>
            </div>
            <p className="text-sm text-ink-muted">
              Share this private link with <strong className="text-ink">{group.recipientName}</strong>.
            </p>
            {publishedGiftUrl ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  readOnly
                  value={publishedGiftUrl}
                  aria-label="Published gift link"
                  className="h-11 flex-1 rounded-xl border border-border-strong bg-surface px-3 font-mono text-xs text-ink"
                />
                <Button
                  type="button"
                  size="md"
                  onClick={() => void handleCopy(publishedGiftUrl, "gift")}
                >
                  {copiedGift ? "Copied!" : "Copy gift link"}
                </Button>
              </div>
            ) : null}
            {publishResult?.pin ? (
              <div className="rounded-xl border border-accent/30 bg-surface p-3">
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-accent">
                  Recipient PIN
                </span>
                <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.3em] text-ink">
                  {publishResult.pin}
                </p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {publishedGiftUrl ? (
                <Button to={`/gift/${publishResult?.giftId ?? group.publishedGiftId}`} trailingIcon={<ArrowRightIcon />}>
                  Open recipient view
                </Button>
              ) : null}
              {publishResult?.managementToken ? (
                <Button to={`/manage/${publishResult.managementToken}`} variant="secondary">
                  Gift analytics &amp; replies
                </Button>
              ) : null}
            </div>
          </section>
        ) : (
          <>
            {/* Contributions list */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Contributions ({contributions.length})
                </h2>
                {contributions.length > 1 ? (
                  <span className="font-mono text-[0.62rem] text-ink-muted">
                    Use arrows to reorder playback
                  </span>
                ) : null}
              </div>

              {contributions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-surface p-6 text-center">
                  <p className="text-sm font-medium text-ink">Waiting for the first voice note…</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    New recordings appear here automatically in real time as people submit them.
                  </p>
                </div>
              ) : (
                <ol className="flex flex-col gap-2.5">
                  {contributions.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-bg font-mono text-xs font-semibold text-ink-muted">
                          {idx + 1}
                        </span>
                        {item.imageUrl ? (
                          <img
                            src={giftImageUrl(item.imageUrl, 160)}
                            alt={item.displayName}
                            className="h-11 w-11 shrink-0 rounded-xl border border-border object-cover"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="truncate font-display text-sm font-semibold text-ink">
                              {item.displayName}
                            </span>
                            <span className="font-mono text-[0.65rem] tabular-nums text-ink-muted">
                              {formatClock(item.audioDurationMs)}
                            </span>
                          </div>
                          {item.dedication ? (
                            <p className="truncate text-xs text-ink-muted">“{item.dedication}”</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void togglePreview(item.id)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-strong bg-bg text-ink transition-colors hover:border-accent hover:bg-accent-soft"
                          aria-label={
                            playingId === item.id
                              ? `Pause ${item.displayName}`
                              : `Preview ${item.displayName}`
                          }
                        >
                          {playingId === item.id ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0 || busyId !== null}
                          onClick={() => void handleMove(idx, -1)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-bg text-xs font-bold text-ink disabled:opacity-35"
                          aria-label={`Move ${item.displayName} up`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === contributions.length - 1 || busyId !== null}
                          onClick={() => void handleMove(idx, 1)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-bg text-xs font-bold text-ink disabled:opacity-35"
                          aria-label={`Move ${item.displayName} down`}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleRemove(item.id)}
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-bg px-2.5 text-xs font-semibold text-danger transition-colors hover:border-danger hover:bg-danger/10 disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Publish section */}
            <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:p-5">
              <h2 className="font-display text-lg font-semibold text-ink">
                Ready to publish?
              </h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Publishing locks the current order and creates a shareable recipient gift with
                individual recordings and a continuous listening experience.
              </p>
              <div className="flex flex-wrap gap-2">
                {(["FREE", "FULL_MOMENT"] as const).map((plan) => (
                  <button
                    key={plan}
                    type="button"
                    onClick={() => setPublishPlan(plan)}
                    className={cx(
                      "rounded-xl border-[1.5px] px-3.5 py-2 text-xs font-semibold transition-colors",
                      publishPlan === plan
                        ? "border-accent-fill bg-accent-soft text-ink"
                        : "border-border bg-bg text-ink-muted",
                    )}
                  >
                    {plan === "FREE" ? "Free (30 days)" : "Full moment (1 year)"}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={publishRequirePin}
                  onChange={(e) => setPublishRequirePin(e.currentTarget.checked)}
                  className="h-4 w-4 accent-[#f25a1c]"
                />
                Require a 4-digit PIN to open the surprise
              </label>
              <Button
                type="button"
                fullWidth
                disabled={publishing || contributions.length === 0}
                trailingIcon={<ArrowRightIcon />}
                onClick={() => void handlePublish()}
              >
                {publishing
                  ? "Publishing surprise…"
                  : contributions.length === 0
                    ? "Collect at least 1 voice note to publish"
                    : `Publish Group Surprise (${contributions.length} voice${contributions.length === 1 ? "" : "s"})`}
              </Button>
            </section>
          </>
        )}
      </div>
    </ScreenLayout>
  );
}
