import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { mapGroupContribution, mapGroupSurprise } from "./api.js";
import type { GroupContribution, GroupSurprise } from "./models.js";

const DEFAULT_API_BASE = "http://127.0.0.1:3001";

const SOCKET_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, "");

export interface GroupRealtimeHandlers {
  onResync?: () => void;
  onContributionAdded?: (contribution: GroupContribution) => void;
  onContributionRemoved?: (contributionId: string) => void;
  onContributionsReordered?: (contributionIds: string[]) => void;
  onGroupUpdated?: (group: GroupSurprise) => void;
  onGroupPublished?: (payload: { giftId: string; giftUrl: string; publishedAt: string }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

/**
 * Connects the Group Voice Surprise creator dashboard to the API's Socket.IO
 * server using the private creatorToken as the handshake credential. Events
 * are scoped server-side to that group's room only.
 */
export function useGroupRealtime(token: string | null, handlers: GroupRealtimeHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!token) {
      return;
    }
    const socket = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });

    socket.on("connect", () => {
      handlersRef.current.onConnectionChange?.(true);
      handlersRef.current.onResync?.();
    });
    socket.on("disconnect", () => {
      handlersRef.current.onConnectionChange?.(false);
    });
    socket.on("connect_error", () => {
      handlersRef.current.onConnectionChange?.(false);
    });
    socket.on("group:contribution_added", (payload: Record<string, unknown>) => {
      handlersRef.current.onContributionAdded?.(mapGroupContribution(payload));
    });
    socket.on("group:contribution_removed", (payload: { contributionId?: unknown }) => {
      if (typeof payload?.contributionId === "string") {
        handlersRef.current.onContributionRemoved?.(payload.contributionId);
      }
    });
    socket.on("group:contributions_reordered", (payload: { contributionIds?: unknown }) => {
      if (Array.isArray(payload?.contributionIds)) {
        const ids = payload.contributionIds.filter((id): id is string => typeof id === "string");
        handlersRef.current.onContributionsReordered?.(ids);
      }
    });
    socket.on("group:updated", (payload: Record<string, unknown>) => {
      handlersRef.current.onGroupUpdated?.(mapGroupSurprise(payload));
    });
    socket.on(
      "group:published",
      (payload: { giftId?: unknown; giftUrl?: unknown; publishedAt?: unknown }) => {
        if (typeof payload?.giftId === "string" && typeof payload?.giftUrl === "string") {
          handlersRef.current.onGroupPublished?.({
            giftId: payload.giftId,
            giftUrl: payload.giftUrl,
            publishedAt:
              typeof payload.publishedAt === "string"
                ? payload.publishedAt
                : new Date().toISOString(),
          });
        }
      },
    );

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token]);
}
