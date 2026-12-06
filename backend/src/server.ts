import "dotenv/config";
import { createServer } from "node:http";
import { parseCookie } from "cookie";
import { Server } from "socket.io";
import app from "./app";
import { registerConversationSocket } from "./sockets/conversation.socket";
import { registerTeamSocket } from "./sockets/team.socket";
import { PresenceStore } from "./sockets/presence.store";
import { restoreSocketMembershipRooms } from "./sockets/membership.socket";
import { refreshPresenceSnapshots } from "./sockets/presence.socket";
import { verifySessionToken } from "./services/auth-session.service";
import { registerPresenceSocket, userRoom } from "./sockets/presence.socket";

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
  const token = parseCookie(socket.handshake.headers.cookie ?? "").token;

  if (!token) {
    next(new Error("Authentication required"));
    return;
  }

  try {
    const session = await verifySessionToken(token);

    if (!session) {
      next(new Error("Authentication required"));
      return;
    }

    socket.data.userId = session.userId;
    socket.data.sessionId = session.sessionId;
    socket.data.tokenExpiresAt = session.expiresAt;
    next();
  } catch (error) {
    console.error("Failed to verify socket session", error);
    next(new Error("Authentication required"));
  }
});

io.on("connection", async (socket) => {
  const { userId, sessionId, tokenExpiresAt } = socket.data;
  const token = parseCookie(socket.handshake.headers.cookie ?? "").token;

  console.log(`User ${userId} connected with socket ${socket.id}`);

  if (!token) {
    socket.disconnect(true);
    return;
  }

  try {
    await socket.join([userRoom(userId), `session:${sessionId}`]);

    const session = await verifySessionToken(token);

    if (!session || !socket.connected) {
      socket.disconnect(true);
      return;
    }
  } catch (error) {
    console.error("Failed to initialize socket session", error);
    socket.disconnect(true);
    return;
  }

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
