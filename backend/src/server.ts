import "dotenv/config";
import { createServer } from "node:http";
import { parseCookie } from "cookie";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import app from "./app";
import { registerConversationSocket } from "./sockets/conversation.socket";
import { registerTeamSocket } from "./sockets/team.socket";
import { PresenceStore } from "./sockets/presence.store";
import { registerPresenceSocket } from "./sockets/presence.socket";
import { restoreSocketMembershipRooms } from "./sockets/membership.socket";
import { refreshPresenceSnapshots } from "./sockets/presence.socket";
import { prisma } from "./utils/prisma";

const httpServer = createServer(app);
const port = process.env.PORT || 3000;
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET is required");
}

const io = new Server(httpServer);

app.set("io", io);

const presenceStore = new PresenceStore();

app.set("refreshPresenceSnapshots", (userIds: string[]) =>
  refreshPresenceSnapshots(io, presenceStore, userIds),
);

io.use(async (socket, next) => {
  const cookieHeader = socket.handshake.headers.cookie;

  if (!cookieHeader) {
    next(new Error("Authentication required"));
    return;
  }

  const token = parseCookie(cookieHeader).token;

  if (!token) {
    next(new Error("Authentication required"));
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);

    if (
      typeof payload === "string" ||
      typeof payload.userId !== "string"
    ) {
      next(new Error("Authentication required"));
      return;
    }

    socket.data.userId = payload.userId;

    const accountExists = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true },
    });

    if (!accountExists) {
      next(new Error("Authentication required"));
      return;
    }

    if (typeof payload.exp === "number") {
      socket.data.tokenExpiresAt = payload.exp * 1000;
    }

    next();
  } catch {
    next(new Error("Authentication required"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId;
  const tokenExpiresAt = socket.data.tokenExpiresAt;

  console.log(`User ${userId} connected with socket ${socket.id}`);

  if (typeof tokenExpiresAt === "number") {
    const expirationTimer = setTimeout(() => {
      socket.disconnect(true);
    }, Math.max(0, tokenExpiresAt - Date.now()));

    socket.once("disconnect", () => {
      clearTimeout(expirationTimer);
    });
  }

  void registerPresenceSocket(io, socket, presenceStore).catch((error) => {
    console.error("Failed to register socket presence", error);
  });

  void restoreSocketMembershipRooms(socket).catch((error) => {
    console.error("Failed to restore socket membership rooms", error);
  });

  registerConversationSocket(socket);
  registerTeamSocket(socket);

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

httpServer.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
