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

function groupRoomFor(groupId: string): string {
  return `group:${groupId}`;
}

/**
 * Socket.IO server for the sender's private management page and group
 * surprise creator dashboard.
 *
 * Security model: the socket handshake must carry the same private
 * management/creator token as the REST routes. The token is hashed and
 * matched server-side; successful sockets join only that gift or group's
 * room, so users never receive another resource's events.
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
        const tokenHash = hashToken(token);
        const gift = await (await this.store.gifts()).findOne(
          { managementTokenHash: tokenHash },
          { projection: { _id: 1 } },
        );
        if (gift) {
          socket.data.giftId = gift._id;
          next();
          return;
        }
        const group = await (await this.store.groupSurprises()).findOne(
          { creatorTokenHash: tokenHash },
          { projection: { _id: 1 } },
        );
        if (group) {
          socket.data.groupId = group._id;
          next();
          return;
        }
        next(new Error("unauthorized"));
      } catch (error) {
        next(error instanceof Error ? error : new Error("unavailable"));
      }
    });

    io.on("connection", (socket) => {
      const giftId = typeof socket.data.giftId === "string" ? socket.data.giftId : "";
      if (giftId) {
        void socket.join(roomFor(giftId));
      }
      const groupId = typeof socket.data.groupId === "string" ? socket.data.groupId : "";
      if (groupId) {
        void socket.join(groupRoomFor(groupId));
      }
    });

    this.io = io;
  }

  private emit(giftId: string, event: string, payload: unknown): void {
    this.io?.to(roomFor(giftId)).emit(event, payload);
  }

  private emitGroup(groupId: string, event: string, payload: unknown): void {
    this.io?.to(groupRoomFor(groupId)).emit(event, payload);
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

  emitGroupContributionAdded(groupId: string, contribution: Record<string, unknown>): void {
    this.emitGroup(groupId, "group:contribution_added", contribution);
  }

  emitGroupContributionRemoved(groupId: string, contributionId: string): void {
    this.emitGroup(groupId, "group:contribution_removed", { contributionId });
  }

  emitGroupContributionsReordered(groupId: string, contributionIds: string[]): void {
    this.emitGroup(groupId, "group:contributions_reordered", { contributionIds });
  }

  emitGroupUpdated(groupId: string, payload: Record<string, unknown>): void {
    this.emitGroup(groupId, "group:updated", payload);
  }

  emitGroupPublished(groupId: string, payload: Record<string, unknown>): void {
    this.emitGroup(groupId, "group:published", payload);
  }

  close(): void {
    const io = this.io;
    this.io = null;
    if (io) {
      io.close();
    }
  }
}
