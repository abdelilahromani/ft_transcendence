
import "dotenv/config";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import test from "node:test";

import {
  exchange42CodeForToken,
  findOrCreate42User,
  get42UserProfile
} from "../src/services/oauth.service";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

test("42 token exchange returns an access token", async (t) => {
  // Save existing environment variables
  const previous = {
    FT_CLIENT_ID: process.env.FT_CLIENT_ID,
    FT_CLIENT_SECRET: process.env.FT_CLIENT_SECRET,
    FT_REDIRECT_URI: process.env.FT_REDIRECT_URI
  };

  // Use fake credentials during the test
  process.env.FT_CLIENT_ID = "test-client-id";
  process.env.FT_CLIENT_SECRET = "test-client-secret";
  process.env.FT_REDIRECT_URI =
    "http://localhost:3000/api/auth/42/callback";

  // Restore original environment variables afterward
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  t.mock.method(
  globalThis,
  "fetch",
  async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(
      String(input),
      "https://api.intra.42.fr/oauth/token"
    );

    assert.equal(init?.method, "POST");

    const headers = new Headers(init?.headers);
    assert.equal(
      headers.get("content-type"),
      "application/x-www-form-urlencoded"
    );

    const params = new URLSearchParams(String(init?.body));

    assert.equal(params.get("grant_type"), "authorization_code");
    assert.equal(params.get("client_id"), "test-client-id");
    assert.equal(params.get("client_secret"), "test-client-secret");
    assert.equal(params.get("code"), "fake-code");

    return new Response(
      JSON.stringify({
        access_token: "fake-42-token"
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  });

  const token = await exchange42CodeForToken("fake-code");

  assert.equal(token, "fake-42-token");
});

test("42 profile API returns validated user information", async (t) => {
  const fakeProfile = {
    id: 12345,
    login: "student42",
    email: "student42@student.42.fr"
  };

  // Mock the 42 user profile API
  t.mock.method(
  globalThis,
  "fetch",
  async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(
      String(input),
      "https://api.intra.42.fr/v2/me"
    );

    assert.equal(init?.method, "GET");

    const headers = new Headers(init?.headers);

    assert.equal(
      headers.get("authorization"),
      "Bearer fake-42-token"
    );

    return new Response(
      JSON.stringify(fakeProfile),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  });

  const profile = await get42UserProfile("fake-42-token");

  assert.deepEqual(profile, fakeProfile);
});

test("new 42 accounts always store the USER role", async () => {
  const intraIds: string[] = [];

  try {
    const intraId = randomInt(1_000_000_000, 2_000_000_000);
    const profile = {
      id: intraId,
      login: `oauth_user_${intraId}`,
      email: `OAuth_User_${intraId}@TEST.LOCAL`,
      // Extra untrusted properties must never control a new account's role.
      globalRole: GlobalRole.ADMIN,
    };
    intraIds.push(String(intraId));

    const created = await findOrCreate42User(profile, "test-access-token");

    assert.equal(created.intraId, String(intraId));
    assert.equal(created.email, `oauth_user_${intraId}@test.local`);
    assert.equal(created.globalRole, GlobalRole.USER);
    assert.equal(created.passwordHash, null);

    const stored = await prisma.user.findUnique({
      where: { intraId: String(intraId) },
    });
    assert(stored);
    assert.equal(stored.globalRole, GlobalRole.USER);
  } finally {
    await prisma.user.deleteMany({
      where: { intraId: { in: intraIds } },
    });
    await prisma.$disconnect();
  }
});

test("existing 42 accounts preserve their stored role", async () => {
  const intraId = randomInt(2_000_000_001, 3_000_000_000);
  const profile = {
    id: intraId,
    login: `oauth_existing_${intraId}`,
    email: `oauth_existing_${intraId}@test.local`,
  };

  try {
    await prisma.user.create({
      data: {
        username: profile.login,
        email: profile.email,
        intraId: String(intraId),
        passwordHash: null,
        globalRole: GlobalRole.USER,
      },
    });

    const userLogin = await findOrCreate42User(profile, "test-access-token");
    assert.equal(userLogin.globalRole, GlobalRole.USER);

    await prisma.user.update({
      where: { intraId: String(intraId) },
      data: { globalRole: GlobalRole.ADMIN },
    });

    const adminLogin = await findOrCreate42User(profile, "test-access-token");
    assert.equal(adminLogin.globalRole, GlobalRole.ADMIN);

    const stored = await prisma.user.findUnique({
      where: { intraId: String(intraId) },
    });
    assert(stored);
    assert.equal(stored.globalRole, GlobalRole.ADMIN);
  } finally {
    await prisma.user.deleteMany({
      where: { intraId: String(intraId) },
    });
    await prisma.$disconnect();
  }
});
