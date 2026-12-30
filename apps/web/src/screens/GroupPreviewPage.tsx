import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import type { GiftTemplate } from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { ArrowLeftIcon } from "../components/Icons.js";
import { GroupListenMoment } from "../components/RecipientMoment/GroupListenContent.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { TemplatePicker } from "../components/TemplatePicker/TemplatePicker.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  loadGroupContributionAudioForCreator,
  loadGroupManagement,
  updateGroupSettings,
} from "../lib/api.js";
import type { Gift, GroupContribution, GroupSurprise } from "../lib/models.js";

/**
 * Creator preview page showing exactly how the Group Voice Surprise will look
 * and sound to the recipient before publishing, with live style switching.
 */
export function GroupPreviewPage() {
  const { creatorToken = "" } = useParams<{ creatorToken: string }>();
  useDocumentMeta("Preview Group Surprise · LittleHello", true);

  const [group, setGroup] = useState<GroupSurprise | null>(null);
  const [contributions, setContributions] = useState<GroupContribution[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<GiftTemplate>("classic");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadGroupManagement(creatorToken)
      .then((data) => {
        if (!active) {
          return;
        }
        if (data) {
          setGroup(data.group);
          setContributions(data.contributions);
          setSelectedTemplate(data.group.template ?? "classic");
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [creatorToken]);

  const loadAudioOverride = useCallback(
    (contributionId: string) => loadGroupContributionAudioForCreator(creatorToken, contributionId),
    [creatorToken],
  );

  const handleTemplateChange = async (template: GiftTemplate): Promise<void> => {
    setSelectedTemplate(template);
    if (!group || group.status !== "COLLECTING") {
      return;
    }
    setSaving(true);
    try {
      const updated = await updateGroupSettings(creatorToken, { template });
      setGroup(updated);
    } catch {
      // keep local preview selection
    } finally {
      setSaving(false);
    }
  };

  const previewGift = useMemo<Gift | null>(() => {
    if (!group) {
      return null;
    }
    const totalMs = contributions.reduce((sum, item) => sum + item.audioDurationMs, 0);
    return {
      id: group.id,
      managementToken: creatorToken,
      pin: "0000",
      pinRequired: false,
      occasion: group.occasion,
      plan: "FREE",
      recipientName: group.recipientName,
      senderName: group.senderName,
      dedication: group.dedication,
      senderEmail: "",
      melodySlug: group.melodySlug,
      melodyExternal: null,
      musicVolume: group.musicVolume,
      voiceVolume: group.voiceVolume,
      createdAt: group.createdAt,
      publishedAt: group.createdAt,
      expiresAt: group.invitationDeadline,
      firstOpenedAt: null,
      lastOpenedAt: null,
      openCount: 0,
      upgradedAt: null,
      voiceDurationMs: totalMs,
      hasStoredVoice: contributions.length > 0,
      template: selectedTemplate,
      kind: "GROUP",
      contributions,
    };
  }, [group, contributions, creatorToken, selectedTemplate]);

  if (loading) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div
          className="flex min-h-[50dvh] flex-1 items-center justify-center text-sm text-ink-muted"
          role="status"
        >
          Loading group preview…
        </div>
      </ScreenLayout>
    );
  }

  if (!group || !previewGift) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <h1 className="text-2xl font-bold text-ink">Group preview not found</h1>
          <Button to="/dashboard">Go to Dashboard</Button>
        </div>
      </ScreenLayout>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <div className="sticky top-0 z-30 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur-sm md:px-8">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              to={`/group/manage/${encodeURIComponent(creatorToken)}`}
              variant="secondary"
              size="md"
              leadingIcon={<ArrowLeftIcon size={16} />}
            >
              Back to Group Manager
            </Button>
            <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.1em] text-accent">
              Recipient Preview {saving ? "· Saving style…" : ""}
            </span>
          </div>
          <TemplatePicker
            value={selectedTemplate}
            onChange={(tpl) => void handleTemplateChange(tpl)}
          />
        </div>
      </div>

      <GroupListenMoment
        key={`${previewGift.id}-${selectedTemplate}`}
        id="main-content"
        gift={previewGift}
        mode="preview"
        loadAudioOverride={loadAudioOverride}
      />
    </div>
  );
}
