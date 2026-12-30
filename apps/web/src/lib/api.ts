import { isGiftTemplate, type GiftTemplate, type GroupStatus, type Occasion, type Plan } from "@littlehello/shared";
import type { RecordedAudio } from "./useRecorder.js";
import type { ExternalMelody } from "./melodyCatalog.js";
import type {
  Gift,
  GroupContribution,
  GroupCreateResult,
  GroupManagementData,
  GroupPublishResult,
  GroupSurprise,
  Reply,
  ReplyKind,
} from "./models.js";
import { audioKeys, deleteGiftAudio, deleteMockAudio, getMockAudio, putMockAudio } from "./mock/audioStore.js";
import { DEMO_GIFT_ID, DEMO_MANAGE_TOKEN } from "./mock/demo.js";
import {
  addMockReply,
  createMockGift,
  deleteMockGift,
  deleteMockReply,
  getMockGift,
  getMockGiftByToken,
  getRepliesForGift,
  recordMockGiftOpen,
} from "./mock/store.js";

const DEFAULT_API_BASE = "http://127.0.0.1:3001";

/** Vitest uses the local mock store; dev/preview/production use the API. */
export const API_ENABLED = import.meta.env.MODE !== "test";

async function responseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === "string" && body.message.length > 0) {
      return body.message;
    }
  } catch {
    // ignore non-JSON errors
  }
  return `Request failed (${response.status})`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function mapGift(raw: Record<string, unknown>): Gift {
  const melodyExternal = raw.melodyExternal;
  return {
    id: String(raw.id ?? ""),
    managementToken: typeof raw.managementToken === "string" ? raw.managementToken : "",
    pin: typeof raw.pin === "string" ? raw.pin : "",
    pinRequired: raw.pinRequired !== false,
    occasion: raw.occasion as Occasion,
    plan: raw.plan as Plan,
    recipientName: String(raw.recipientName ?? ""),
    senderName: String(raw.senderName ?? ""),
    dedication: String(raw.dedication ?? ""),
    senderEmail: typeof raw.senderEmail === "string" ? raw.senderEmail : "",
    melodySlug: String(raw.melodySlug ?? "none"),
    melodyExternal:
      melodyExternal && typeof melodyExternal === "object"
        ? (melodyExternal as ExternalMelody)
        : null,
    musicVolume: Number(raw.musicVolume ?? 0.35),
    voiceVolume: Number(raw.voiceVolume ?? 1),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    publishedAt: String(raw.publishedAt ?? new Date().toISOString()),
    expiresAt: String(raw.expiresAt ?? new Date().toISOString()),
    firstOpenedAt: typeof raw.firstOpenedAt === "string" ? raw.firstOpenedAt : null,
    lastOpenedAt: typeof raw.lastOpenedAt === "string" ? raw.lastOpenedAt : null,
    openCount: Number(raw.openCount ?? 0),
    upgradedAt: typeof raw.upgradedAt === "string" ? raw.upgradedAt : null,
    voiceDurationMs: typeof raw.voiceDurationMs === "number" ? raw.voiceDurationMs : null,
    hasStoredVoice: Boolean(raw.hasStoredVoice),
    hasFinalMix: Boolean(raw.hasFinalMix),
    images: Array.isArray(raw.images)
      ? raw.images.filter((url): url is string => typeof url === "string")
      : [],
    ...(typeof raw.emailSent === "boolean" ? { emailSent: raw.emailSent } : {}),
    ...(isGiftTemplate(raw.template) ? { template: raw.template } : {}),
    ...(raw.kind === "GROUP" || raw.kind === "SINGLE" ? { kind: raw.kind } : {}),
    ...(Array.isArray(raw.contributions)
      ? { contributions: raw.contributions.map((item) => mapGroupContribution(asRecord(item))) }
      : {}),
  };
}

export function mapGroupContribution(raw: Record<string, unknown>): GroupContribution {
  return {
    id: String(raw.id ?? ""),
    order: Number(raw.order ?? 0),
    displayName: String(raw.displayName ?? ""),
    dedication: typeof raw.dedication === "string" ? raw.dedication : null,
    audioDurationMs: Number(raw.audioDurationMs ?? 0),
    imageUrl: typeof raw.imageUrl === "string" ? raw.imageUrl : null,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

export function mapGroupSurprise(raw: Record<string, unknown>): GroupSurprise {
  return {
    id: String(raw.id ?? ""),
    occasion: raw.occasion as Occasion,
    recipientName: String(raw.recipientName ?? ""),
    senderName: String(raw.senderName ?? ""),
    dedication: String(raw.dedication ?? ""),
    invitationDeadline: String(raw.invitationDeadline ?? new Date().toISOString()),
    maxContributors: Number(raw.maxContributors ?? 0),
    requirePin: raw.requirePin !== false,
    melodySlug: String(raw.melodySlug ?? "none"),
    musicVolume: Number(raw.musicVolume ?? 0.35),
    voiceVolume: Number(raw.voiceVolume ?? 1),
    ...(isGiftTemplate(raw.template) ? { template: raw.template } : {}),
    status: (raw.status === "PUBLISHED" ? "PUBLISHED" : "COLLECTING") as GroupStatus,
    publishedGiftId: typeof raw.publishedGiftId === "string" ? raw.publishedGiftId : null,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    contributionCount: Number(raw.contributionCount ?? 0),
    spotsLeft: Number(raw.spotsLeft ?? 0),
    isFull: Boolean(raw.isFull),
    deadlinePassed: Boolean(raw.deadlinePassed),
    isClosed: Boolean(raw.isClosed),
  };
}

export function mapReply(raw: Record<string, unknown>): Reply {
  return {
    id: String(raw.id ?? ""),
    giftId: String(raw.giftId ?? ""),
    kind: raw.kind as ReplyKind,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    ...(typeof raw.text === "string" ? { text: raw.text } : {}),
    ...(typeof raw.emoji === "string" ? { emoji: raw.emoji } : {}),
    ...(typeof raw.audioDurationMs === "number" ? { audioDurationMs: raw.audioDurationMs } : {}),
    deleteToken: typeof raw.deleteToken === "string" ? raw.deleteToken : "",
  };
}

export interface GiftImageUpload {
  blob: Blob;
  mimeType: string;
  fileName?: string;
  /** Present for local previews (object URL), used by the mock fallback. */
  url?: string;
}

export interface PublishGiftInput {
  occasion: Occasion;
  plan: Plan;
  recipientName: string;
  senderName: string;
  dedication: string;
  senderEmail: string;
  melodySlug: string;
  melodyExternal: ExternalMelody | null;
  musicVolume: number;
  voiceVolume: number;
  voiceDurationMs: number | null;
  /** Defaults to true on the server; false publishes a gift anyone with the link can open. */
  requirePin?: boolean;
  /** Recipient viewing template (defaults to "classic" when omitted). */
  template?: GiftTemplate;
  audio: RecordedAudio | null;
  images?: GiftImageUpload[];
}

/**
 * Resolves a gift photo URL for display:
 * - API-local `/api/v1/images/...` paths point at the API origin
 * - Cloudinary delivery URLs get an auto-format/auto-quality width-capped
 *   derivative (same approach as the wizzo app), cached at the CDN edge
 * - blob/data URLs and anything else are returned unchanged.
 */
export function giftImageUrl(url: string | null | undefined, width = 720): string {
  if (!url) {
    return "";
  }
  if (url.startsWith("/")) {
    const base = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:3001").replace(/\/+$/, "");
    return `${base}${url}`;
  }
  if (url.startsWith("https://res.cloudinary.com/")) {
    return url.replace(
      /\/(image)\/upload\/(v\d+\/)/,
      `/$1/upload/f_auto,q_auto:eco,w_${width},c_limit/$2`,
    );
  }
  return url;
}

export type PinVerificationResult =
  | { ok: true; audioToken: string | null }
  | { ok: false; message?: string };

export interface ManagementData {
  gift: Gift;
  replies: Reply[];
}

export interface CreateReplyInput {
  giftId: string;
  pin?: string;
  kind: ReplyKind;
  text?: string;
  emoji?: string;
  audio?: { blob: Blob; mimeType: string; fileName?: string } | null;
  audioDurationMs?: number;
}

export interface CreateGroupInput {
  occasion: Occasion;
  recipientName: string;
  senderName: string;
  dedication: string;
  invitationDeadline: string;
  maxContributors: number;
  requirePin?: boolean;
  melodySlug?: string;
  musicVolume?: number;
  voiceVolume?: number;
  template?: GiftTemplate;
}

export interface SubmitGroupContributionInput {
  inviteToken: string;
  displayName: string;
  dedication?: string;
  audio: RecordedAudio;
  image?: GiftImageUpload | null;
}

export interface UpdateGroupSettingsInput {
  invitationDeadline?: string;
  maxContributors?: number;
  dedication?: string;
  template?: GiftTemplate;
}

export interface AudioAccessOptions {
  /** Short-lived token returned by a successful PIN check. */
  audioToken?: string | null;
  /** Private management token (sender's management page). */
  manageToken?: string | null;
}

export interface ApiClientOptions {
  baseUrl: string;
  apiEnabled: boolean;
  fetchImpl?: typeof fetch;
}

function uploadBlob(blob: Blob, fallbackType: string, defaultFallback = "audio/webm"): Blob {
  return blob.type.length > 0 ? blob : new Blob([blob], { type: fallbackType || defaultFallback });
}

function audioQuery(options: AudioAccessOptions): string {
  const params = new URLSearchParams();
  if (options.audioToken) {
    params.set("token", options.audioToken);
  } else if (options.manageToken) {
    params.set("manage", options.manageToken);
  }
  const query = params.toString();
  return query.length > 0 ? `?${query}` : "";
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Builds the web data layer. In API mode every call goes to the Fastify
 * server; in local mode (Vitest, demo routes) the same interface is backed by
 * the mock store in localStorage + IndexedDB.
 */
export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const apiEnabled = options.apiEnabled;
  const fetchImpl: typeof fetch =
    options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  const isLocalGift = (giftId: string): boolean =>
    !apiEnabled || giftId === DEMO_GIFT_ID;

  async function publishGift(input: PublishGiftInput): Promise<Gift> {
    if (!apiEnabled) {
      const gift = createMockGift({
        occasion: input.occasion,
        plan: input.plan,
        recipientName: input.recipientName,
        senderName: input.senderName,
        dedication: input.dedication,
        senderEmail: input.senderEmail,
        melodySlug: input.melodySlug,
        melodyExternal: input.melodyExternal,
        musicVolume: input.musicVolume,
        voiceVolume: input.voiceVolume,
        voiceDurationMs: input.voiceDurationMs,
        hasStoredVoice: Boolean(input.audio),
        requirePin: input.requirePin,
        template: input.template,
        images: (input.images ?? []).map((image) => image.url).filter((url): url is string => Boolean(url)),
      });
      if (input.audio) {
        await putMockAudio(audioKeys.gift(gift.id), input.audio.blob);
      }
      return gift;
    }

    const metadata = {
      occasion: input.occasion,
      plan: input.plan,
      recipientName: input.recipientName,
      senderName: input.senderName,
      dedication: input.dedication,
      senderEmail: input.senderEmail,
      melodySlug: input.melodySlug,
      melodyExternal: input.melodyExternal,
      musicVolume: input.musicVolume,
      voiceVolume: input.voiceVolume,
      voiceDurationMs: input.voiceDurationMs,
      requirePin: input.requirePin !== false,
      ...(input.template ? { template: input.template } : {}),
    };
    const form = new FormData();
    form.set("metadata", JSON.stringify(metadata));
    if (input.audio) {
      form.set(
        "audio",
        uploadBlob(input.audio.blob, input.audio.mimeType),
        input.audio.fileName ?? "voice-note",
      );
    }
    for (const image of input.images ?? []) {
      form.append(
        "image",
        uploadBlob(image.blob, image.mimeType, "image/jpeg"),
        image.fileName ?? "photo",
      );
    }
    const response = await fetchImpl(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: form,
    });
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return mapGift(asRecord(await response.json()));
  }

  async function loadGiftForRecipient(giftId: string): Promise<Gift | null> {
    if (isLocalGift(giftId)) {
      return getMockGift(giftId);
    }
    const response = await fetchImpl(`${baseUrl}/api/v1/gifts/${encodeURIComponent(giftId)}`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return mapGift(asRecord(await response.json()));
  }

  async function verifyGiftPin(giftId: string, pin: string): Promise<PinVerificationResult> {
    if (isLocalGift(giftId)) {
      const gift = getMockGift(giftId);
      if (!gift) {
        return { ok: false };
      }
      if (gift.pinRequired !== false && gift.pin !== pin) {
        return { ok: false };
      }
      recordMockGiftOpen(giftId);
      return { ok: true, audioToken: null };
    }
    const response = await fetchImpl(`${baseUrl}/api/v1/gifts/${encodeURIComponent(giftId)}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (response.status === 401 || response.status === 404 || response.status === 429) {
      let message: string | undefined;
      try {
        const body = (await response.json()) as { message?: unknown };
        if (typeof body.message === "string") {
          message = body.message;
        }
      } catch {
        // ignore
      }
      return message ? { ok: false, message } : { ok: false };
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const body = asRecord(await response.json());
    return {
      ok: true,
      audioToken: typeof body.audioToken === "string" ? body.audioToken : null,
    };
  }

  async function loadGiftAudio(
    giftId: string,
    access: AudioAccessOptions = {},
  ): Promise<Blob | null> {
    if (isLocalGift(giftId)) {
      return getMockAudio(audioKeys.gift(giftId));
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/gifts/${encodeURIComponent(giftId)}/audio${audioQuery(access)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return response.blob();
  }

  async function loadGiftMix(
    giftId: string,
    access: AudioAccessOptions = {},
  ): Promise<Blob | null> {
    if (!apiEnabled || giftId === DEMO_GIFT_ID) {
      return null;
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/gifts/${encodeURIComponent(giftId)}/mix${audioQuery(access)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return response.blob();
  }

  async function loadManagement(token: string): Promise<ManagementData | null> {
    if (!apiEnabled || token === DEMO_MANAGE_TOKEN) {
      const gift = getMockGiftByToken(token);
      if (!gift) {
        return null;
      }
      return { gift, replies: getRepliesForGift(gift.id) };
    }
    const response = await fetchImpl(`${baseUrl}/api/v1/manage/${encodeURIComponent(token)}`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    const rawReplies = Array.isArray(data.replies) ? data.replies : [];
    return {
      gift: mapGift(asRecord(data.gift)),
      replies: rawReplies.map((item) => mapReply(asRecord(item))),
    };
  }

  async function deleteManagedGift(
    token: string,
    giftId: string,
    replyIds: string[],
  ): Promise<void> {
    if (!apiEnabled || token === DEMO_MANAGE_TOKEN) {
      if (token !== DEMO_MANAGE_TOKEN) {
        deleteMockGift(giftId);
        await deleteGiftAudio(giftId, replyIds);
      }
      return;
    }
    const response = await fetchImpl(`${baseUrl}/api/v1/manage/${encodeURIComponent(token)}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
  }

  async function sendManagementEmail(token: string): Promise<{ sentTo: string }> {
    if (!apiEnabled || token === DEMO_MANAGE_TOKEN) {
      const gift = getMockGiftByToken(token);
      return { sentTo: gift?.senderEmail ?? "" };
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/manage/${encodeURIComponent(token)}/email`,
      { method: "POST" },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const body = asRecord(await response.json());
    return { sentTo: typeof body.sentTo === "string" ? body.sentTo : "" };
  }

  async function createReplyForGift(input: CreateReplyInput): Promise<Reply> {
    const useMock = isLocalGift(input.giftId) || input.giftId === "preview";
    if (useMock) {
      const reply = addMockReply({
        giftId: input.giftId,
        kind: input.kind,
        text: input.text,
        emoji: input.emoji,
        audioDurationMs: input.audioDurationMs,
      });
      if (input.audio) {
        await putMockAudio(audioKeys.reply(reply.id), input.audio.blob);
      }
      return reply;
    }

    const form = new FormData();
    form.set("pin", input.pin ?? "");
    form.set("kind", input.kind);
    if (input.text !== undefined) {
      form.set("text", input.text);
    }
    if (input.emoji !== undefined) {
      form.set("emoji", input.emoji);
    }
    if (input.audioDurationMs !== undefined) {
      form.set("audioDurationMs", String(input.audioDurationMs));
    }
    if (input.audio) {
      form.set(
        "audio",
        uploadBlob(input.audio.blob, input.audio.mimeType),
        input.audio.fileName ?? "reply",
      );
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/gifts/${encodeURIComponent(input.giftId)}/replies`,
      { method: "POST", body: form },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return mapReply(asRecord(await response.json()));
  }

  async function deleteReplyForGift(
    giftId: string,
    replyId: string,
    deleteToken: string,
  ): Promise<void> {
    const useMock = isLocalGift(giftId) || giftId === "preview";
    if (useMock) {
      const removed = deleteMockReply(replyId, deleteToken);
      if (!removed) {
        throw new Error("Reply not found");
      }
      await deleteMockAudio([audioKeys.reply(replyId)]);
      return;
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/replies/${encodeURIComponent(replyId)}/delete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteToken }),
      },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
  }

  async function loadReplyAudio(
    replyId: string,
    options: AudioAccessOptions & { isDemo?: boolean } = {},
  ): Promise<Blob | null> {
    if (!apiEnabled || options.isDemo) {
      return getMockAudio(audioKeys.reply(replyId));
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/replies/${encodeURIComponent(replyId)}/audio${audioQuery(options)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return response.blob();
  }

  async function createGroupSurprise(input: CreateGroupInput): Promise<GroupCreateResult> {
    const response = await fetchImpl(`${baseUrl}/api/v1/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return {
      group: mapGroupSurprise(asRecord(data.group)),
      creatorToken: String(data.creatorToken ?? ""),
      inviteToken: String(data.inviteToken ?? ""),
      inviteUrl: String(data.inviteUrl ?? ""),
      manageUrl: String(data.manageUrl ?? ""),
    };
  }

  async function loadGroupInvite(inviteToken: string): Promise<GroupSurprise | null> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/invite/${encodeURIComponent(inviteToken)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return mapGroupSurprise(asRecord(data.group));
  }

  async function submitGroupContribution(
    input: SubmitGroupContributionInput,
  ): Promise<{ contribution: GroupContribution; contributionToken: string }> {
    const form = new FormData();
    form.set(
      "metadata",
      JSON.stringify({
        displayName: input.displayName,
        ...(input.dedication ? { dedication: input.dedication } : {}),
        audioDurationMs: Math.max(100, Math.round(input.audio.durationMs)),
      }),
    );
    form.set(
      "audio",
      uploadBlob(input.audio.blob, input.audio.mimeType),
      input.audio.fileName ?? "voice-note",
    );
    if (input.image) {
      form.set(
        "image",
        uploadBlob(input.image.blob, input.image.mimeType, "image/jpeg"),
        input.image.fileName ?? "photo",
      );
    }
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/invite/${encodeURIComponent(input.inviteToken)}/contributions`,
      { method: "POST", body: form },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return {
      contribution: mapGroupContribution(asRecord(data.contribution)),
      contributionToken: String(data.contributionToken ?? ""),
    };
  }

  async function loadGroupManagement(creatorToken: string): Promise<GroupManagementData | null> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    const rawItems = Array.isArray(data.contributions) ? data.contributions : [];
    return {
      group: mapGroupSurprise(asRecord(data.group)),
      inviteToken: typeof data.inviteToken === "string" ? data.inviteToken : null,
      inviteUrl: typeof data.inviteUrl === "string" ? data.inviteUrl : null,
      contributions: rawItems.map((item) => mapGroupContribution(asRecord(item))),
    };
  }

  async function updateGroupSettings(
    creatorToken: string,
    updates: UpdateGroupSettingsInput,
  ): Promise<GroupSurprise> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return mapGroupSurprise(asRecord(data.group));
  }

  async function deleteGroupContribution(
    creatorToken: string,
    contributionId: string,
  ): Promise<void> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}/contributions/${encodeURIComponent(contributionId)}`,
      { method: "DELETE" },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
  }

  async function reorderGroupContributions(
    creatorToken: string,
    contributionIds: string[],
  ): Promise<string[]> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}/reorder`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionIds }),
      },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return Array.isArray(data.contributionIds)
      ? data.contributionIds.filter((id): id is string => typeof id === "string")
      : contributionIds;
  }

  async function publishGroupSurprise(
    creatorToken: string,
    options: { plan?: Plan; requirePin?: boolean; senderEmail?: string } = {},
  ): Promise<GroupPublishResult> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}/publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options),
      },
    );
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    const data = asRecord(await response.json());
    return {
      giftId: String(data.giftId ?? ""),
      pin: typeof data.pin === "string" ? data.pin : null,
      pinRequired: data.pinRequired !== false,
      managementToken: String(data.managementToken ?? ""),
      giftUrl: String(data.giftUrl ?? ""),
      manageUrl: String(data.manageUrl ?? ""),
      publishedAt: String(data.publishedAt ?? new Date().toISOString()),
      expiresAt: String(data.expiresAt ?? new Date().toISOString()),
      contributionCount: Number(data.contributionCount ?? 0),
    };
  }

  async function loadGroupContributionAudioForCreator(
    creatorToken: string,
    contributionId: string,
  ): Promise<Blob | null> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/groups/manage/${encodeURIComponent(creatorToken)}/contributions/${encodeURIComponent(contributionId)}/audio`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return response.blob();
  }

  async function loadGiftContributionAudio(
    giftId: string,
    contributionId: string,
    access: AudioAccessOptions = {},
  ): Promise<Blob | null> {
    const response = await fetchImpl(
      `${baseUrl}/api/v1/gifts/${encodeURIComponent(giftId)}/contributions/${encodeURIComponent(contributionId)}/audio${audioQuery(access)}`,
    );
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await responseError(response));
    }
    return response.blob();
  }

  return {
    publishGift,
    loadGiftForRecipient,
    verifyGiftPin,
    loadGiftAudio,
    loadGiftMix,
    loadManagement,
    deleteManagedGift,
    sendManagementEmail,
    createReplyForGift,
    deleteReplyForGift,
    loadReplyAudio,
    createGroupSurprise,
    loadGroupInvite,
    submitGroupContribution,
    loadGroupManagement,
    updateGroupSettings,
    deleteGroupContribution,
    reorderGroupContributions,
    publishGroupSurprise,
    loadGroupContributionAudioForCreator,
    loadGiftContributionAudio,
  };
}

const defaultClient = createApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE,
  apiEnabled: API_ENABLED,
});

export const publishGift = defaultClient.publishGift;
export const loadGiftForRecipient = defaultClient.loadGiftForRecipient;
export const verifyGiftPin = defaultClient.verifyGiftPin;
export const loadGiftAudio = defaultClient.loadGiftAudio;
export const loadGiftMix = defaultClient.loadGiftMix;
export const loadManagement = defaultClient.loadManagement;
export const deleteManagedGift = defaultClient.deleteManagedGift;
export const sendManagementEmail = defaultClient.sendManagementEmail;
export const createReplyForGift = defaultClient.createReplyForGift;
export const deleteReplyForGift = defaultClient.deleteReplyForGift;
export const loadReplyAudio = defaultClient.loadReplyAudio;
export const createGroupSurprise = defaultClient.createGroupSurprise;
export const loadGroupInvite = defaultClient.loadGroupInvite;
export const submitGroupContribution = defaultClient.submitGroupContribution;
export const loadGroupManagement = defaultClient.loadGroupManagement;
export const updateGroupSettings = defaultClient.updateGroupSettings;
export const deleteGroupContribution = defaultClient.deleteGroupContribution;
export const reorderGroupContributions = defaultClient.reorderGroupContributions;
export const publishGroupSurprise = defaultClient.publishGroupSurprise;
export const loadGroupContributionAudioForCreator = defaultClient.loadGroupContributionAudioForCreator;
export const loadGiftContributionAudio = defaultClient.loadGiftContributionAudio;
