import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import { prisma } from "../src/utils/prisma";
import {
  io as createSocketClient,
  type Socket,
} from "socket.io-client";

const jwtSecret = "socket-auth-integration-test-secret";

async function getAvailablePort() {
  const server = createServer();

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");

  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });

  return address.port;
}

function startBackend(port: number) {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/server.ts"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        JWT_SECRET: jwtSecret,
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  return new Promise<ChildProcess>((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Timed out starting backend:\n${output}`));
    }, 60_000);

    const handleOutput = (chunk: Buffer) => {
      output += chunk.toString();

      if (output.includes(`Server running on http://localhost:${port}`)) {
        clearTimeout(timeout);
        child.off("exit", handleEarlyExit);
        resolve(child);
      }
    };

    const handleEarlyExit = (code: number | null) => {
      clearTimeout(timeout);
      reject(
        new Error(`Backend exited with code ${code}:\n${output}`),
      );
    };

    child.stdout?.on("data", handleOutput);
    child.stderr?.on("data", handleOutput);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", handleEarlyExit);
  });
}

async function stopBackend(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null) {
    return;
  }

  await new Promise<void>((resolve) => {
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
    }, 2_000);

    child.once("exit", () => {
      clearTimeout(timeout);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

function expectAuthenticationRejection(
  baseUrl: string,
  cookie?: string,
) {
  return new Promise<string>((resolve, reject) => {
    let socket: Socket;
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out waiting for authentication rejection"));
    }, 2_000);

    socket = createSocketClient(baseUrl, {
      autoConnect: false,
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      ...(cookie
        ? { extraHeaders: { cookie } }
        : {}),
    });

    socket.once("connect", () => {
      clearTimeout(timeout);
      socket.close();
      reject(new Error("Socket connected without valid authentication"));
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      resolve(error.message);
    });
    socket.connect();
  });
}

function connectUntilServerDisconnect(
  baseUrl: string,
  cookie: string,
) {
  return new Promise<string>((resolve, reject) => {
    const socket = createSocketClient(baseUrl, {
      autoConnect: false,
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      extraHeaders: { cookie },
    });
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Socket remained connected after JWT expiration"));
    }, 4_000);

    socket.once("connect_error", (error) => {
      clearTimeout(timeout);
      socket.close();
      reject(error);
    });
    socket.once("disconnect", (reason) => {
      clearTimeout(timeout);
      resolve(reason);
    });
    socket.connect();
  });
}

test("Socket.IO handshake rejects invalid authentication", async (t) => {
  const port = await getAvailablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let backend: ChildProcess | undefined;
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const user = await prisma.user.create({
    data: {
      username: `socket_auth_${suffix}`,
      email: `socket_auth_${suffix}@test.local`,
    },
    select: { id: true },
  });

  try {
    backend = await startBackend(port);

    await t.test("missing cookie", async () => {
      assert.equal(
        await expectAuthenticationRejection(baseUrl),
        "Authentication required",
      );
    });

    await t.test("invalid JWT", async () => {
      assert.equal(
        await expectAuthenticationRejection(
          baseUrl,
          "token=not-a-valid-jwt",
        ),
        "Authentication required",
      );
    });

    await t.test("expired JWT", async () => {
      const token = jwt.sign(
        { userId: randomUUID() },
        jwtSecret,
        { expiresIn: -1 },
      );

      assert.equal(
        await expectAuthenticationRejection(
          baseUrl,
          `token=${token}`,
        ),
        "Authentication required",
      );
    });

    await t.test("JWT without userId", async () => {
      const token = jwt.sign(
        { role: "user" },
        jwtSecret,
        { expiresIn: "1m" },
      );

      assert.equal(
        await expectAuthenticationRejection(
          baseUrl,
          `token=${token}`,
        ),
        "Authentication required",
      );
    });

    await t.test("JWT for a deleted or missing account", async () => {
      const token = jwt.sign(
        { userId: randomUUID() },
        jwtSecret,
        { expiresIn: "1m" },
      );

      assert.equal(
        await expectAuthenticationRejection(
          baseUrl,
          `token=${token}`,
        ),
        "Authentication required",
      );
    });

    await t.test("valid JWT disconnects when it expires", async () => {
      const token = jwt.sign(
        { userId: user.id },
        jwtSecret,
        { expiresIn: "2s" },
      );

      assert.equal(
        await connectUntilServerDisconnect(
          baseUrl,
          `token=${token}`,
        ),
        "io server disconnect",
      );
    });
  } finally {
    await stopBackend(backend);
    await prisma.user.deleteMany({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
