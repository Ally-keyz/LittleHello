import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { Button } from "../components/Button/Button.js";
import { DeletedMoment } from "../components/ManageGift/DeletedMoment.js";
import { ManageGiftView } from "../components/ManageGift/ManageGiftView.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  API_ENABLED,
  loadGiftAudio,
  loadGiftMix,
  loadManagement,
  type ManagementData,
} from "../lib/api.js";
import type { VoiceSource } from "../lib/audio/giftMixEngine.js";
import { loadSampleVoice } from "../lib/audio/sampleVoice.js";
import { addDays } from "../lib/format.js";
import { createDemoGift, DEMO_GIFT_ID, DEMO_MANAGE_TOKEN } from "../lib/mock/demo.js";
import { getRepliesForGift } from "../lib/mock/store.js";
import type { Gift } from "../lib/models.js";
import { useAudioBlob } from "../lib/useAudioBlob.js";
import { useGiftRealtime } from "../lib/useGiftRealtime.js";

function demoGiftForManage(unlocked: boolean): Gift {
  const base = createDemoGift();
  if (!unlocked) {
    return base;
  }
  return {
    ...base,
    plan: "FULL_MOMENT",
    upgradedAt: new Date().toISOString(),
    expiresAt: addDays(new Date(base.publishedAt), 365).toISOString(),
  };
}

function ManageLoading({ theme }: { theme?: Gift["occasion"] }) {
  return (
    <ScreenLayout id="main-content" theme={theme} header={<Wordmark />}>
      <div
        className="flex min-h-[50dvh] flex-1 items-center justify-center text-center font-mono text-[0.7rem] font-medium uppercase tracking-[0.12em] text-ink-muted"
        role="status"
        aria-live="polite"
      >
        Opening your management page…
      </div>
    </ScreenLayout>
  );
}

/**
 * Sender management page. Real gifts load from the API by management token;
 * the built-in demo stays local at /manage/demo (Free) and
 * /manage/demo?plan=full (unlocked preview).
 */
export function ManagePage() {
  const { token = "" } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const isDemoLink = token === DEMO_MANAGE_TOKEN;
  const demoUnlocked = isDemoLink && searchParams.get("plan") === "full";

  const [data, setData] = useState<ManagementData | null>(() =>
    isDemoLink
      ? { gift: demoGiftForManage(demoUnlocked), replies: getRepliesForGift(DEMO_GIFT_ID) }
      : null,
  );
  const [loading, setLoading] = useState(!isDemoLink);
  const [liveConnected, setLiveConnected] = useState(false);
  const [remoteDeleted, setRemoteDeleted] = useState(false);
  const liveToken = API_ENABLED && !isDemoLink && token.length > 0 ? token : null;

  useDocumentMeta("Your little moment · LittleHello", true);

  // Live updates from the API: opens, new replies/reactions, reply deletions
  // and deletion of the gift itself arrive over Socket.IO without a refresh.
  useGiftRealtime(liveToken, {
    onResync: () => {
      loadManagement(token)
        .then((result) => {
          if (result) {
            setData(result);
          }
        })
        .catch(() => {
          // Keep the current view; the next reconnect retries.
        });
    },
    onOpened: (event) => {
      setData((previous) =>
        previous
          ? {
              ...previous,
              gift: {
                ...previous.gift,
                openCount: event.openCount,
                firstOpenedAt: event.firstOpenedAt,
                lastOpenedAt: event.lastOpenedAt,
              },
            }
          : previous,
      );
    },
    onReplyCreated: (reply) => {
      setData((previous) => {
        if (!previous || previous.replies.some((item) => item.id === reply.id)) {
          return previous;
        }
        return {
          ...previous,
          replies: [...previous.replies, reply].sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt),
          ),
        };
      });
    },
    onReplyDeleted: (replyId) => {
      setData((previous) =>
        previous
          ? { ...previous, replies: previous.replies.filter((item) => item.id !== replyId) }
          : previous,
      );
    },
    onGiftDeleted: () => {
      setRemoteDeleted(true);
    },
    onConnectionChange: setLiveConnected,
  });

  useEffect(() => {
    let active = true;
    if (isDemoLink) {
      setData({
        gift: demoGiftForManage(demoUnlocked),
        replies: getRepliesForGift(DEMO_GIFT_ID),
      });
      setLoading(false);
      return;
    }
    setRemoteDeleted(false);
    setLoading(true);
    loadManagement(token)
      .then((result) => {
        if (active) {
          setData(result);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setData(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token, isDemoLink, demoUnlocked]);

  const gift = data?.gift ?? null;
  const usePremix = API_ENABLED && Boolean(gift?.hasFinalMix);
  // The demo gift has no stored recording of its own, so it plays the bundled
  // sample clip. Real gifts always load their own recording/mix (never a
  // synthetic placeholder voice).
  const usesBundledSample = Boolean(
    gift && gift.id === DEMO_GIFT_ID && !gift.hasStoredVoice && !usePremix,
  );
  const audio = useAudioBlob(
    gift && (gift.hasStoredVoice || usePremix || usesBundledSample) ? gift.id : null,
    (id) => {
      if (usesBundledSample) {
        return loadSampleVoice();
      }
      return usePremix
        ? loadGiftMix(id, { manageToken: token })
        : loadGiftAudio(id, { manageToken: token });
    },
  );

  if (loading) {
    return <ManageLoading />;
  }

  if (remoteDeleted && gift) {
    return <DeletedMoment occasion={gift.occasion} />;
  }

  if (!gift) {
    return (
      <ScreenLayout id="main-content" theme="love" header={<Wordmark />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <h1 className="max-w-[12em] text-[clamp(1.6rem,6vw,2rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
            This management link isn’t available.
          </h1>
          <p className="max-w-[28em] text-[0.82rem] leading-snug text-ink-muted md:text-sm">
            It may be incomplete, or the gift may already have been deleted. You can always make
            a new little moment.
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

  if (audio.loading) {
    return <ManageLoading theme={gift.occasion} />;
  }

  const voice: VoiceSource | null = audio.blob ? { kind: "blob", blob: audio.blob } : null;

  return (
    <ManageGiftView
      key={`${gift.id}:${gift.plan}:${demoUnlocked ? "demo-full" : "base"}`}
      initialGift={gift}
      initialReplies={data?.replies ?? []}
      manageToken={token}
      voice={voice}
      isDemo={gift.id === DEMO_GIFT_ID}
      liveConnected={liveToken ? liveConnected : undefined}
      premixed={usePremix}
    />
  );
}
