import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { mapReply } from "./api.js";
import type { Reply } from "./models.js";

const DEFAULT_API_BASE = "http://127.0.0.1:3001";

const SOCKET_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE
).replace(/\/+$/, "");

export interface GiftOpenedEvent {
  openCount: number;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
}

export interface GiftRealtimeHandlers {
  /** Re-fetch management data after (re)connecting to close any missed-event gap. */
  onResync?: () => void;
  onOpened?: (event: GiftOpenedEvent) => void;
  onReplyCreated?: (reply: Reply) => void;
  onReplyDeleted?: (replyId: string) => void;
  onGiftDeleted?: () => void;
  onConnectionChange?: (connected: boolean) => void;
}

/**
 * Connects the sender's management page to the API's Socket.IO server using
 * the private management token as the handshake credential. Events are scoped
 * server-side to that gift's room only. Pass `null` to stay disconnected
 * (demo/mock mode, missing token or unit tests).
 */
export function useGiftRealtime(token: string | null, handlers: GiftRealtimeHandlers): void {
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
      // Re-sync on every (re)connect so an event fired between the initial
      // REST load and the socket joining the room is never missed.
      handlersRef.current.onResync?.();
    });
    socket.on("disconnect", () => {
      handlersRef.current.onConnectionChange?.(false);
    });
    socket.on("connect_error", () => {
      handlersRef.current.onConnectionChange?.(false);
    });
    socket.on("gift:opened", (payload: GiftOpenedEvent) => {
      handlersRef.current.onOpened?.(payload);
    });
    socket.on("reply:created", (payload: Record<string, unknown>) => {
      handlersRef.current.onReplyCreated?.(mapReply(payload));
    });
    socket.on("reply:deleted", (payload: { replyId?: unknown }) => {
      if (typeof payload?.replyId === "string") {
        handlersRef.current.onReplyDeleted?.(payload.replyId);
      }
    });
    socket.on("gift:deleted", () => {
      handlersRef.current.onGiftDeleted?.();
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [token]);
}
