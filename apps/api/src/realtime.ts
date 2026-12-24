import type { FastifyInstance } from "fastify";
import { Server as SocketIOServer } from "socket.io";
import type { MongoStore } from "./db/mongo.js";
import { hashToken } from "./lib/security.js";

export interface GiftOpenedEvent {
  openCount: number;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
}

export type OriginValidator = (origin: string | undefined) => boolean;

function roomFor(giftId: string): string {
  return `manage:${giftId}`;
}

/**
 * Socket.IO server for the sender's private management page.
 *
 * Security model: the socket handshake must carry the same private
 * management token as the management REST routes. The token is hashed and
 * matched server-side; successful sockets join only that gift's room, so a
 * sender never receives another gift's events and recipients never join.
 */
export class GiftRealtime {
  private io: SocketIOServer | null = null;

  constructor(private readonly store: MongoStore) {}

  attach(app: FastifyInstance, isAllowedOrigin: OriginValidator): void {
    const io = new SocketIOServer(app.server, {
      serveClient: false,
      cors: {
        origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
        methods: ["GET", "POST"],
      },
    });

    io.use(async (socket, next) => {
      try {
        const token =
          typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : "";
        if (!token) {
          next(new Error("unauthorized"));
          return;
        }
        const gift = await (await this.store.gifts()).findOne(
          { managementTokenHash: hashToken(token) },
          { projection: { _id: 1 } },
        );
        if (!gift) {
          next(new Error("unauthorized"));
          return;
        }
        socket.data.giftId = gift._id;
        next();
      } catch (error) {
        next(error instanceof Error ? error : new Error("unavailable"));
      }
    });

    io.on("connection", (socket) => {
      const giftId = typeof socket.data.giftId === "string" ? socket.data.giftId : "";
      if (giftId) {
        void socket.join(roomFor(giftId));
      }
    });

    this.io = io;
  }

  private emit(giftId: string, event: string, payload: unknown): void {
    this.io?.to(roomFor(giftId)).emit(event, payload);
  }

  emitGiftOpened(giftId: string, payload: GiftOpenedEvent): void {
    this.emit(giftId, "gift:opened", payload);
  }

  emitReplyCreated(giftId: string, reply: Record<string, unknown>): void {
    this.emit(giftId, "reply:created", reply);
  }

  emitReplyDeleted(giftId: string, replyId: string): void {
    this.emit(giftId, "reply:deleted", { replyId });
  }

  emitGiftDeleted(giftId: string): void {
    this.emit(giftId, "gift:deleted", { giftId });
  }

  close(): void {
    const io = this.io;
    this.io = null;
    if (io) {
      io.close();
    }
  }
}
