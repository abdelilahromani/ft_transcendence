
import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";

import {
  exchange42CodeForToken,
  get42UserProfile
} from "../src/services/oauth.service";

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
