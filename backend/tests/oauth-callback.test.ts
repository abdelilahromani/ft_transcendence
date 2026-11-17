import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import app from "../src/app";

test("OAuth callback rejects invalid state", async () => {
  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const response = await fetch(
      `${baseUrl}/api/auth/42/callback?code=test&state=wrong`
    );

    assert.equal(response.status, 400);

    assert.deepEqual(await response.json(), {
      message: "Invalid OAuth state"
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) =>
        error ? reject(error) : resolve()
      );
    });
  }
});

// NEW TEST
test("OAuth callback rejects missing code", async () => {
  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const response = await fetch(
      `${baseUrl}/api/auth/42/callback?state=test`
    );

    assert.equal(response.status, 400);

    assert.deepEqual(await response.json(), {
      message: "Invalid OAuth callback parameters"
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) =>
        error ? reject(error) : resolve()
      );
    });
  }
});
