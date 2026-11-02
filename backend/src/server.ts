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

const httpServer = createServer(app);
const port = process.env.PORT || 3000;
const frontendOrigin = process.env.FRONTEND_ORIGIN;
const jwtSecret = process.env.JWT_SECRET;

if (!frontendOrigin) {
  throw new Error("FRONTEND_ORIGIN is required");
}

if (!jwtSecret) {
  throw new Error("JWT_SECRET is required");
}

const io = new Server(httpServer, {
  cors: {
    origin: frontendOrigin,
    credentials: true,
  },
});

app.set("io", io);

const presenceStore = new PresenceStore();

io.use((socket, next) => {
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
    next();
  } catch {
    next(new Error("Authentication required"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId;

  console.log(`User ${userId} connected with socket ${socket.id}`);

  void registerPresenceSocket(io, socket, presenceStore).catch((error) => {
    console.error("Failed to register socket presence", error);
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
