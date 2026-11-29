import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import app from "../src/app";

test("OAuth start securely preserves state without accepting a selected role", async (t) => {
  const previous = {
    FT_CLIENT_ID: process.env.FT_CLIENT_ID,
    FT_REDIRECT_URI: process.env.FT_REDIRECT_URI,
    FRONTEND_URL: process.env.FRONTEND_URL,
    JWT_SECRET: process.env.JWT_SECRET,
  };

  process.env.FT_CLIENT_ID = "test-client-id";
  process.env.FT_REDIRECT_URI =
    "http://localhost:3000/api/auth/42/callback";
  process.env.FRONTEND_URL = "http://frontend.test";
  process.env.JWT_SECRET = "test-oauth-context-secret";

  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const response = await fetch(
    `${baseUrl}/api/auth/42?globalRole=ADMIN`,
    { redirect: "manual" },
  );

  assert.equal(response.status, 302);
  const location = response.headers.get("location");
  assert(location);
  const authorizationUrl = new URL(location);
  const state = authorizationUrl.searchParams.get("state");
  assert.match(state ?? "", /^[a-f0-9]{64}$/);

  const setCookie = response.headers.get("set-cookie");
  assert(setCookie);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Max-Age=600/i);
  assert.match(setCookie, /Path=\/api\/auth\/42\/callback/i);

  const encodedContext = setCookie
    .split(";", 1)[0]
    ?.split("=", 2)[1];
  assert(encodedContext);
  const context = jwt.verify(
    decodeURIComponent(encodedContext),
    process.env.JWT_SECRET,
  );
  if (typeof context === "string") {
    assert.fail("Expected a signed OAuth context object");
  }
  assert.equal(context.purpose, "42-oauth-registration");
  assert.equal(context.state, state);
  assert.equal(context.globalRole, undefined);

  const tamperedContext = `${encodedContext.slice(0, -1)}${
    encodedContext.endsWith("a") ? "b" : "a"
  }`;
  const tamperedResponse = await fetch(
    `${baseUrl}/api/auth/42/callback?code=test&state=${state}`,
    {
      headers: {
        cookie: `ft_oauth_context=${tamperedContext}`,
      },
      redirect: "manual",
    },
  );
  assert.equal(tamperedResponse.status, 302);
  assert.equal(
    tamperedResponse.headers.get("location"),
    "http://frontend.test/login?oauthError=invalid_state",
  );
});

test("OAuth callback redirects an invalid state error to login", async (t) => {
  const previousFrontendUrl = process.env.FRONTEND_URL;
  const previousJwtSecret = process.env.JWT_SECRET;
  process.env.FRONTEND_URL = "http://frontend.test";
  process.env.JWT_SECRET = "test-invalid-state-secret";

  t.after(() => {
    if (previousFrontendUrl === undefined) {
      delete process.env.FRONTEND_URL;
    } else {
      process.env.FRONTEND_URL = previousFrontendUrl;
    }

    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousJwtSecret;
    }
  });

  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const response = await fetch(
      `${baseUrl}/api/auth/42/callback?code=test&state=wrong`,
      { redirect: "manual" },
    );

    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get("location"),
      "http://frontend.test/login?oauthError=invalid_state",
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) =>
        error ? reject(error) : resolve()
      );
    });
  }
});

test("OAuth callback redirects a missing-code error to login", async (t) => {
  const previousFrontendUrl = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = "http://frontend.test";

  t.after(() => {
    if (previousFrontendUrl === undefined) {
      delete process.env.FRONTEND_URL;
    } else {
      process.env.FRONTEND_URL = previousFrontendUrl;
    }
  });

  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert(address && typeof address !== "string");

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const response = await fetch(
      `${baseUrl}/api/auth/42/callback?state=test`,
      { redirect: "manual" },
    );

    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get("location"),
      "http://frontend.test/login?oauthError=invalid_callback",
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) =>
        error ? reject(error) : resolve()
      );
    });
  }
});
