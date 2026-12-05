import { expect, test, type Page, type Route } from "@playwright/test";

import type { AuthUser } from "../../src/utils/authApi";

type GlobalRole = AuthUser["globalRole"];

type TestUser = {
  id: string;
  username: string;
  email: string;
  avatarUrl: null;
  globalRole: GlobalRole;
};

type TestAdminRequest = {
  id: string;
  requesterId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reason: string;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  requester: TestUser;
  reviewedBy: Pick<TestUser, "id" | "username" | "email"> | null;
};

type ApiOverride = (route: Route, url: URL) => Promise<boolean>;

const user: TestUser = {
  id: "user-1",
  username: "requester",
  email: "requester@test.local",
  avatarUrl: null,
  globalRole: "USER",
};

const admin: TestUser = {
  id: "admin-1",
  username: "systemadmin",
  email: "admin@test.local",
  avatarUrl: null,
  globalRole: "SUPER_ADMIN",
};

const approvedAdmin: TestUser = {
  id: "approved-admin-1",
  username: "approvedadmin",
  email: "approved-admin@test.local",
  avatarUrl: null,
  globalRole: "ADMIN",
};

async function mockApplicationApi(
  page: Page,
  currentUser: TestUser,
  override?: ApiOverride,
) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());

    if (override && (await override(route, url))) {
      return;
    }

    if (url.pathname === "/api/auth/me") {
      await json(route, currentUser);
      return;
    }

    if (url.pathname === "/api/teams") {
      await json(route, { teams: [] });
      return;
    }

    if (url.pathname === "/api/team-invitations/me") {
      await json(route, []);
      return;
    }

    if (url.pathname === "/api/admin-access-requests/me") {
      await json(route, { request: null });
      return;
    }

    await json(route, { message: `Unhandled test API: ${url.pathname}` }, 404);
  });
}

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

function makeRequest(
  requester: TestUser,
  overrides: Partial<TestAdminRequest> = {},
): TestAdminRequest {
  const timestamp = "2026-11-28T10:00:00.000Z";

  return {
    id: `request-${requester.id}`,
    requesterId: requester.id,
    status: "PENDING",
    reason: "I need to manage platform access.",
    reviewedById: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    requester,
    reviewedBy: null,
    ...overrides,
  };
}

test("USER submits and cancels an Admin access request", async ({ page }) => {
  let currentRequest: TestAdminRequest | null = null;
  let submittedReason: string | undefined;
  const submission = Promise.withResolvers<void>();

  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname === "/api/admin-access-requests/me") {
      await json(route, { request: currentRequest });
      return true;
    }

    if (
      url.pathname === "/api/admin-access-requests" &&
      route.request().method() === "POST"
    ) {
      const body = route.request().postDataJSON() as { reason: string };
      submittedReason = body.reason;
      await submission.promise;
      currentRequest = makeRequest(user, { reason: body.reason });
      await json(route, { request: currentRequest }, 201);
      return true;
    }

    if (
      url.pathname === "/api/admin-access-requests/me/cancel" &&
      route.request().method() === "PATCH"
    ) {
      expect(route.request().postDataJSON()).toEqual({
        requestId: currentRequest?.id,
      });
      currentRequest = {
        ...currentRequest!,
        status: "CANCELLED",
        updatedAt: "2026-11-28T10:05:00.000Z",
      };
      await json(route, { request: currentRequest });
      return true;
    }

    return false;
  });

  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(page.getByText("No request submitted")).toBeVisible();

  const accessHeading = page.getByRole("heading", { name: "Admin access" });
  const reason = page.getByLabel("Reason for access");
  await reason.fill("  Manage user access safely  ");
  await page.getByRole("button", { name: "Request Admin access" }).press("Enter");
  try {
    await expect(reason).toBeDisabled();
    await expect(page.getByRole("button", { name: "Sending request..." })).toBeDisabled();
  } finally {
    submission.resolve();
  }

  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText("Manage user access safely")).toBeVisible();
  await expect(accessHeading).toBeFocused();
  expect(submittedReason).toBe("Manage user access safely");

  const cancel = page.getByRole("button", { name: "Cancel request" });
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");

  await expect(page.getByText("Previous request was cancelled")).toBeVisible();
  await expect(accessHeading).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(reason).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Request Admin access" }),
  ).toBeVisible();
});

test("a lost submission response can be verified without sending the request again", async ({ page }) => {
  const reason = "Request access for the rollout workspace.";
  let submitted = false;
  let writes = 0;
  let checks = 0;

  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname === "/api/admin-access-requests/me") {
      if (submitted && ++checks === 1) {
        await json(route, { message: "Status temporarily unavailable" }, 503);
      } else {
        await json(route, { request: submitted ? makeRequest(user, { reason }) : null });
      }
      return true;
    }

    if (url.pathname === "/api/admin-access-requests" && route.request().method() === "POST") {
      writes++;
      submitted = true;
      await json(route, { message: "Lost response from upstream" }, 502);
      return true;
    }

    return false;
  });

  await page.goto("/app/profile");
  await page.getByLabel("Reason for access").fill(reason);
  await page.getByRole("button", { name: "Request Admin access" }).click();
  await expect(page.getByRole("button", { name: "Request Admin access" })).toBeHidden();
  await page.getByRole("button", { name: "Check status" }).press("Enter");

  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText(reason, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Admin access" })).toBeFocused();
  expect(writes).toBe(1);
  expect(checks).toBe(2);
});

test("a lost cancellation response refreshes the request to cancelled", async ({ page }) => {
  const request = makeRequest(user);
  let writes = 0;

  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname === "/api/admin-access-requests/me") {
      await json(route, { request });
      return true;
    }

    if (url.pathname === "/api/admin-access-requests/me/cancel" && route.request().method() === "PATCH") {
      writes++;
      request.status = "CANCELLED";
      await json(route, { message: "Lost response from upstream" }, 502);
      return true;
    }

    return false;
  });

  await page.goto("/app/profile");
  await page.getByRole("button", { name: "Cancel request" }).click();

  await expect(page.getByText("Previous request was cancelled")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel request" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Request Admin access" })).toBeVisible();
  expect(writes).toBe(1);
});

test("USER sees the backend reason validation beside the field", async ({
  page,
}) => {
  await mockApplicationApi(page, user, async (route, url) => {
    if (
      url.pathname === "/api/admin-access-requests" &&
      route.request().method() === "POST"
    ) {
      await json(
        route,
        {
          message: "Invalid Admin access request",
          details: {
            fieldErrors: {
              reason: ["Reason must contain at least 10 characters"],
            },
          },
        },
        400,
      );
      return true;
    }

    return false;
  });

  await page.goto("/app/profile");
  const reason = page.getByLabel("Reason for access");
  await reason.fill("Too short");
  await page.getByRole("button", { name: "Request Admin access" }).click();

  await expect(
    page.getByRole("alert").filter({
      hasText: "Reason must contain at least 10 characters",
    }),
  ).toBeVisible();
  await expect(reason).toHaveAttribute("aria-invalid", "true");
});

test("System Admin approves and rejects pending requests", async ({ page }) => {
  const alice: TestUser = {
    ...user,
    id: "user-alice",
    username: "alice",
    email: "alice@test.local",
  };
  const bob: TestUser = {
    ...user,
    id: "user-bob",
    username: "bob",
    email: "bob@test.local",
  };
  const requests = [makeRequest(alice), makeRequest(bob)];
  const decisions: Array<{ action: string; note?: string }> = [];
  const approval = Promise.withResolvers<void>();

  await mockApplicationApi(page, admin, async (route, url) => {
    if (
      url.pathname === "/api/admin-access-requests" &&
      route.request().method() === "GET"
    ) {
      const status = url.searchParams.get("status");
      const visibleRequests = status
        ? requests.filter((request) => request.status === status)
        : requests;
      await json(route, {
        requests: visibleRequests,
        pagination: {
          page: 1,
          limit: Number(url.searchParams.get("limit") ?? 10),
          total: visibleRequests.length,
          totalPages: visibleRequests.length > 0 ? 1 : 0,
        },
      });
      return true;
    }

    const reviewMatch = url.pathname.match(
      /^\/api\/admin-access-requests\/(request-user-(alice|bob))\/(approve|reject)$/,
    );
    if (reviewMatch && route.request().method() === "PATCH") {
      const [, requestId, , action] = reviewMatch;
      const request = requests.find((item) => item.id === requestId)!;
      const body = (route.request().postDataJSON() ?? {}) as {
        reviewNote?: string;
      };
      if (action === "approve") await approval.promise;
      request.status = action === "approve" ? "APPROVED" : "REJECTED";
      request.reviewedById = admin.id;
      request.reviewedAt = "2026-11-28T11:00:00.000Z";
      request.reviewNote = body.reviewNote ?? null;
      request.reviewedBy = admin;
      if (action === "approve") {
        request.requester = { ...request.requester, globalRole: "ADMIN" };
      }
      decisions.push({ action, note: body.reviewNote });
      await json(route, { request });
      return true;
    }

    return false;
  });

  await page.goto("/app/admin");
  await expect(
    page.getByRole("heading", { name: "Admin Console" }),
  ).toBeVisible();

  const requestsTab = page.getByRole("tab", { name: "Access requests" });
  const usersTab = page.getByRole("tab", { name: "Platform users" });
  await requestsTab.focus();
  await requestsTab.press("ArrowRight");
  await expect(usersTab).toBeFocused();
  await expect(usersTab).toHaveAttribute("aria-selected", "true");
  await usersTab.press("Home");
  await expect(requestsTab).toBeFocused();
  await expect(requestsTab).toHaveAttribute("aria-selected", "true");

  const aliceRow = page.getByRole("article").filter({ hasText: "alice" });
  const approve = aliceRow.getByRole("button", { name: "Approve" });
  await approve.click();
  const reviewNote = page.getByLabel("Review note");
  const confirm = page.getByRole("button", { name: "Approve access" });
  await expect(page.getByRole("heading", { name: "Approve alice" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(confirm).toBeFocused();
  await confirm.press("Tab");
  await expect(reviewNote).toBeFocused();
  await reviewNote.press("Shift+Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(approve).toBeFocused();
  await approve.click();
  await reviewNote.fill("Approved for user management");
  await confirm.click();
  try {
    await expect(reviewNote).toBeDisabled();
    await expect(page.getByRole("button", { name: "Saving decision..." })).toBeDisabled();
  } finally {
    approval.resolve();
  }
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(aliceRow).toBeHidden();
  const ledgerHeading = page.getByRole("heading", { name: "Access request ledger" });
  await expect(ledgerHeading).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("searchbox", { name: "Search Admin access requests" })).toBeFocused();

  const bobRow = page.getByRole("article").filter({ hasText: "bob" });
  await bobRow.getByRole("button", { name: "Reject" }).click();
  await page.getByLabel("Review note").fill("More context is required");
  await page.getByRole("button", { name: "Reject request" }).click();
  await expect(page.getByText("No matching requests")).toBeVisible();
  await expect(ledgerHeading).toBeFocused();

  expect(decisions).toEqual([
    { action: "approve", note: "Approved for user management" },
    { action: "reject", note: "More context is required" },
  ]);
});

test("a temporary session check failure keeps the Admin review draft open", async ({ page }) => {
  const request = makeRequest(user);
  let failSessionCheck = false;
  const draft = "Please include the expected rollout dates.";

  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/auth/me" && failSessionCheck) {
      failSessionCheck = false;
      await json(route, { message: "Temporary session check failure" }, 503);
      return true;
    }

    if (url.pathname === "/api/admin-access-requests") {
      const requests = request.status === "PENDING" ? [request] : [];
      await json(route, {
        requests,
        pagination: { page: 1, limit: 10, total: requests.length, totalPages: requests.length },
      });
      return true;
    }

    if (url.pathname === `/api/admin-access-requests/${request.id}/reject`) {
      expect(route.request().postDataJSON()).toEqual({ reviewNote: draft });
      request.status = "REJECTED";
      await json(route, { request });
      return true;
    }

    return false;
  });

  await page.goto("/app/admin");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Review note").fill(draft);

  failSessionCheck = true;
  const failedCheck = page.waitForResponse(
    (response) => response.url().endsWith("/api/auth/me") && response.status() === 503,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await failedCheck;

  await expect(page).toHaveURL(/\/app\/admin$/);
  await expect(dialog.getByLabel("Review note")).toBeVisible();
  await expect(dialog.getByLabel("Review note")).toHaveValue(draft);
  await dialog.getByRole("button", { name: "Reject request" }).click();
  await expect(page.getByText("No matching requests")).toBeVisible();
});

for (const scenario of [
  { action: "approve", open: "Approve", confirm: "Approve access", status: "APPROVED", failCheck: false },
  { action: "reject", open: "Reject", confirm: "Reject request", status: "REJECTED", failCheck: true },
] as const) {
  test(`a lost ${scenario.action} response reconciles the saved decision`, async ({ page }) => {
    const request = makeRequest(user);
    let writes = 0;
    let checks = 0;

    await mockApplicationApi(page, admin, async (route, url) => {
      if (url.pathname === `/api/admin-access-requests/${request.id}/${scenario.action}`) {
        writes++;
        request.status = scenario.status;
        await json(route, { message: "Lost response from upstream" }, 502);
        return true;
      }

      if (url.pathname === "/api/admin-access-requests") {
        const id = url.searchParams.get("requestId");
        if (id) {
          checks++;
          expect(id).toBe(request.id);
          if (scenario.failCheck && checks === 1) {
            await json(route, { message: "Status temporarily unavailable" }, 503);
            return true;
          }
        }
        const visibleRequests = id || request.status === "PENDING" ? [request] : [];
        await json(route, {
          requests: visibleRequests,
          pagination: { page: 1, limit: 10, total: visibleRequests.length, totalPages: visibleRequests.length },
        });
        return true;
      }

      return false;
    });

    await page.goto("/app/admin");
    await page.getByRole("button", { name: scenario.open, exact: true }).click();
    const dialog = page.getByRole("dialog");
    const draft = "Decision for the rollout workspace.";
    await dialog.getByLabel("Review note").fill(draft);
    await dialog.getByRole("button", { name: scenario.confirm }).click();

    if (scenario.failCheck) {
      await expect(dialog.getByRole("alert")).toContainText("Could not verify");
      await expect(dialog.getByLabel("Review note")).toHaveValue(draft);
      await expect(dialog.getByRole("button", { name: scenario.confirm })).toBeHidden();
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dialog).toBeHidden();
      await page.getByRole("tab", { name: "Platform users" }).click();
      await page.getByRole("tab", { name: "Access requests" }).click();
      await page.getByRole("button", { name: scenario.open, exact: true }).click();
      await expect(dialog.getByRole("button", { name: scenario.confirm })).toBeHidden();
      await dialog.getByRole("button", { name: "Check status" }).click();
    }

    await expect(dialog).toBeHidden();
    await expect(page.getByText(`This request is already ${scenario.status.toLowerCase()}.`)).toBeVisible();
    await expect(page.getByText("No matching requests")).toBeVisible();
    expect(writes).toBe(1);
    expect(checks).toBe(scenario.failCheck ? 2 : 1);
  });
}

test("Admin filters hide the previous rows while matching results load", async ({ page }) => {
  const pending = makeRequest(user);
  const requestsResponse = Promise.withResolvers<void>();
  const usersResponse = Promise.withResolvers<void>();

  await mockApplicationApi(page, admin, async (route, url) => {
    const pagination = { page: 1, limit: 10, total: 1, totalPages: 1 };
    if (url.pathname === "/api/admin-access-requests") {
      if (url.searchParams.get("status") === "APPROVED") {
        await requestsResponse.promise;
        await json(route, { requests: [], pagination: { ...pagination, total: 0, totalPages: 0 } });
      } else {
        await json(route, { requests: [pending], pagination });
      }
      return true;
    }

    if (url.pathname === "/api/admin/users") {
      if (url.searchParams.get("globalRole") === "ADMIN") {
        await usersResponse.promise;
        await json(route, { users: [], pagination: { ...pagination, total: 0, totalPages: 0 } });
      } else {
        await json(route, { users: [{ ...user, createdAt: pending.createdAt }], pagination });
      }
      return true;
    }

    return false;
  });

  await page.goto("/app/admin");
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  await expect(approve).toBeVisible();
  await page.getByRole("button", { name: "Approved", exact: true }).click();
  try {
    await expect(page.getByLabel("Loading Admin access requests")).toBeVisible();
    await expect(approve).toBeHidden();
  } finally {
    requestsResponse.resolve();
  }
  await expect(page.getByText("No matching requests")).toBeVisible();

  await page.getByRole("tab", { name: "Platform users" }).click();
  const manage = page
    .getByRole("region", { name: "Platform user ledger" })
    .getByRole("button", { name: "Manage", exact: true });
  await expect(manage).toBeVisible();
  await page.getByRole("button", { name: "Admin", exact: true }).click();
  try {
    await expect(page.getByLabel("Loading platform users")).toBeVisible();
    await expect(manage).toBeHidden();
  } finally {
    usersResponse.resolve();
  }
  await expect(page.getByText("No matching users")).toBeVisible();
});

test("an open review refreshes requester details and keeps its draft note", async ({ page }) => {
  let request = makeRequest(user);
  const refreshStarted = Promise.withResolvers<void>();
  const refreshResponse = Promise.withResolvers<void>();
  await page.clock.install();
  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname !== "/api/admin-access-requests") return false;
    if (request.requester !== user && url.searchParams.get("requestId") === request.id) {
      refreshStarted.resolve();
      await refreshResponse.promise;
    }
    await json(route, {
      requests: [request],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    return true;
  });

  await page.goto("/app/admin");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const note = dialog.getByLabel("Review note");
  await note.fill("Draft review note");
  await expect(dialog.getByRole("heading")).toHaveText(`Approve ${user.username}`);

  const requester = { ...user, username: "renamed-requester", email: "renamed@test.local" };
  request = { ...request, requester };
  try {
    await page.clock.fastForward(31_000);
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await refreshStarted.promise;
    await expect(dialog.getByRole("button", { name: "Checking status..." })).toBeDisabled();
    await expect(note).toBeFocused();
    await note.press("End");
    await page.keyboard.type(" edited");
    await expect(note).toHaveValue("Draft review note edited");
  } finally {
    refreshResponse.resolve();
  }

  await expect(dialog.getByRole("heading")).toHaveText(`Approve ${requester.username}`);
  await expect(dialog.getByText(requester.email, { exact: true })).toBeVisible();
  await expect(note).toHaveValue("Draft review note edited");
  await expect(note).toBeFocused();
});

test("an open review closes when its request is resolved during a refetch", async ({ page }) => {
  const request = makeRequest(user);
  let resolved = false;
  await page.clock.install();

  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname !== "/api/admin-access-requests") return false;

    const requests = resolved
      ? url.searchParams.get("requestId") === request.id
        ? [{ ...request, status: "REJECTED" }]
        : []
      : [request];
    await json(route, {
      requests,
      pagination: { page: 1, limit: 10, total: requests.length, totalPages: 1 },
    });
    return true;
  });

  await page.goto("/app/admin");
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  await approve.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Approve access" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

  await page.clock.fastForward(20_000);
  const search = page.getByRole("searchbox", { name: "Search Admin access requests" });
  await search.fill(user.email);
  await search.press("Enter");
  await approve.click();
  resolved = true;
  const refreshedList = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/admin-access-requests" && url.searchParams.get("search") === user.email;
  });
  await page.clock.fastForward(12_000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("This request is already rejected.");
  expect((await refreshedList).ok()).toBe(true);
  await expect(approve).toBeHidden();
  await expect(page.getByRole("heading", { name: "Access request ledger" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("searchbox", { name: "Search Admin access requests" })).toBeFocused();
});

test("an open Manage dialog closes when the account refetch returns 404", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  let deleted = false;
  await page.clock.install();

  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      await json(route, {
        users: deleted ? [] : [account],
        pagination: { page: 1, limit: 10, total: deleted ? 0 : 1, totalPages: 1 },
      });
      return true;
    }
    if (url.pathname === `/api/admin/users/${account.id}`) {
      if (deleted) await json(route, { message: "Admin user not found" }, 404);
      else await json(route, account);
      return true;
    }
    return false;
  });

  await page.goto("/app/admin?tab=users");
  const ledger = page.getByRole("region", { name: "Platform user ledger" });
  const manage = ledger.getByRole("button", { name: "Manage", exact: true });
  await manage.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Username")).toBeEnabled();
  await dialog.getByRole("button", { name: "Close user management" }).click();

  await page.clock.fastForward(20_000);
  const search = ledger.getByRole("searchbox", { name: "Search platform users" });
  await search.fill(account.email);
  await search.press("Enter");
  await manage.click();
  deleted = true;
  const refreshedList = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/admin/users" && url.searchParams.get("search") === account.email;
  });
  await page.clock.fastForward(12_000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("This account is no longer available.");
  expect((await refreshedList).ok()).toBe(true);
  await expect(manage).toBeHidden();
  await expect(page.getByRole("heading", { name: "Platform user ledger" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("searchbox", { name: "Search platform users" })).toBeFocused();
});

for (const status of [404, 409]) {
  test(`a review response of ${status} closes a stale dialog without a socket update`, async ({ page }) => {
    const request = makeRequest(user);
    let attempted = false;

    await mockApplicationApi(page, admin, async (route, url) => {
      if (url.pathname === `/api/admin-access-requests/${request.id}/approve`) {
        attempted = true;
        await json(route, { message: "Request is no longer pending" }, status);
        return true;
      }
      if (url.pathname === "/api/admin-access-requests") {
        const records = !attempted
          ? [request]
          : status === 409 && url.searchParams.get("requestId") === request.id
            ? [{ ...request, status: "REJECTED" }]
            : [];
        await json(route, {
          requests: records,
          pagination: { page: 1, limit: 10, total: records.length, totalPages: records.length },
        });
        return true;
      }
      return false;
    });

    await page.goto("/app/admin");
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Approve access" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status")).toHaveText(
      status === 404 ? "This request is no longer available." : "This request is already rejected.",
    );
  });
}

for (const operation of ["details", "role", "missing account"] as const) {
  test(`Manage recovers from a failed ${operation} response`, async ({ page }) => {
    const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
    const detailsPath = `/api/admin/users/${account.id}`;
    let writes = 0;
    let checks = 0;

    await mockApplicationApi(page, admin, async (route, url) => {
      if (url.pathname === "/api/admin/users") {
        await json(route, {
          users: [account],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        });
        return true;
      }
      const mutationPath = operation === "role" ? detailsPath + "/role" : detailsPath;
      if (url.pathname === mutationPath && route.request().method() === "PATCH") {
        writes++;
        if (operation === "missing account") {
          await json(route, { message: "Admin user not found" }, 404);
          return true;
        }
        if (operation === "role") account.globalRole = "USER";
        else account.username = "verified-name";
        await json(route, { message: "Lost response from upstream" }, 502);
        return true;
      }
      if (url.pathname === detailsPath && route.request().method() === "GET") {
        checks++;
        if (operation === "details" && checks <= 2) {
          await json(route, { message: "Check temporarily unavailable" }, 503);
        } else {
          await json(route, account);
        }
        return true;
      }
      return false;
    });

    await page.goto("/app/admin?tab=users");
    const manage = page.getByRole("region", { name: "Platform user ledger" })
      .getByRole("button", { name: "Manage", exact: true });
    await manage.click();
    const dialog = page.getByRole("dialog");
    const submit = dialog.getByRole("button", {
      name: operation === "role" ? "Change role" : "Save details",
    });
    if (operation === "role") {
      await dialog.getByRole("button", { name: "USER", exact: true }).click();
    } else {
      await dialog.getByLabel("Username", { exact: true }).fill("verified-name");
    }
    await submit.click();

    if (operation === "missing account") {
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("status")).toHaveText("This account is no longer available.");
    } else {
      if (operation === "details") {
        await expect(dialog.getByRole("alert")).toContainText("Could not verify");
        await expect(submit).toBeDisabled();
        const checkStatus = dialog.getByRole("button", { name: "Check status" });
        await expect(checkStatus).toBeFocused();
        await dialog.getByRole("button", { name: "Close user management" }).click();
        await manage.click();
        await expect(submit).toBeDisabled();
        await checkStatus.press("Enter");
        await expect.poll(() => checks).toBe(2);
        await expect(checkStatus).toBeFocused();
        await checkStatus.press("Enter");
      }
      const confirmation = dialog.getByRole("status").filter({
        hasText: operation === "role" ? "Global role confirmed." : "Account details confirmed.",
      });
      await expect(confirmation).toBeFocused();
      await expect(submit).toBeDisabled();
    }
    expect(writes).toBe(1);
  });
}

for (const [outcome, condition] of [
  ["deleted", "the account was deleted"],
  ["unavailable", "the status check is unavailable"],
  ["present", "the account still exists"],
] as const) {
  test(`Manage recovers from a lost delete response when ${condition}`, async ({ page }) => {
    const account = { ...user, createdAt: "2026-11-28T10:00:00.000Z" };
    const accountPath = `/api/admin/users/${account.id}`;
    let deleted = false;
    let deleteAttempts = 0;
    let statusChecks = 0;
    let verificationAvailable = outcome !== "unavailable";

    await mockApplicationApi(page, admin, async (route, url) => {
      if (url.pathname === "/api/admin/users") {
        const users = deleted && verificationAvailable ? [] : [account];
        await json(route, {
          users,
          pagination: { page: 1, limit: 10, total: users.length, totalPages: 1 },
        });
        return true;
      }
      if (url.pathname !== accountPath) return false;

      if (route.request().method() === "DELETE") {
        deleteAttempts++;
        if (deleteAttempts === 1) {
          deleted = outcome !== "present";
          await json(route, { message: "Lost response from upstream" }, 502);
        } else {
          deleted = true;
          await route.fulfill({ status: 204 });
        }
      } else if (deleteAttempts > 0) {
        statusChecks++;
        if (!verificationAvailable) await json(route, { message: "Unavailable" }, 503);
        else if (deleted) await json(route, { message: "Admin user not found" }, 404);
        else await json(route, account);
      } else {
        await json(route, account);
      }
      return true;
    });

    await page.goto("/app/admin?tab=users");
    const ledger = page.getByRole("region", { name: "Platform user ledger" });
    const manage = ledger.getByRole("button", { name: "Manage", exact: true });
    const dialog = page.getByRole("dialog");
    const startDelete = dialog.getByRole("button", { name: "Delete user", exact: true });
    const confirmDelete = dialog.getByRole("button", { name: "Delete permanently" });
    await manage.click();
    await startDelete.press("Enter");
    if (outcome === "present") {
      const keepAccount = dialog.getByRole("button", { name: "Keep account" });
      await expect(keepAccount).toBeFocused();
      await keepAccount.press("Enter");
      await expect(startDelete).toBeFocused();
      await startDelete.press("Enter");
    }
    await confirmDelete.click();

    if (outcome === "unavailable") {
      await expect(dialog.getByRole("alert")).toHaveText(
        "Could not confirm the deletion. Check the account status to continue.",
      );
      await expect(confirmDelete).toBeDisabled();
      await dialog.getByRole("button", { name: "Close user management" }).click();
      await manage.click();
      await expect(startDelete).toBeDisabled();
      verificationAvailable = true;
      await dialog.getByRole("button", { name: "Check status" }).click();
    } else if (outcome === "present") {
      await expect(dialog.getByRole("alert")).toHaveText("Lost response from upstream");
      await expect(confirmDelete).toBeEnabled();
      expect(deleteAttempts).toBe(1);
      expect(statusChecks).toBe(1);
      await confirmDelete.click();
    }

    await expect(dialog).toBeHidden();
    await expect(ledger.getByText("No matching users")).toBeVisible();
    await expect(ledger.getByRole("heading", { name: "Platform user ledger" })).toBeFocused();
    if (outcome !== "present") {
      await expect(ledger.getByRole("status")).toHaveText("This account is no longer available.");
    }
    expect(statusChecks).toBeGreaterThan(0);
    expect(deleteAttempts).toBe(outcome === "present" ? 2 : 1);
  });
}

test("Manage keeps keyboard focus after account update and deletion conflicts", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      await json(route, {
        users: [account],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
      return true;
    }
    if (url.pathname !== `/api/admin/users/${account.id}`) return false;
    if (route.request().method() === "PATCH") {
      await json(route, { message: "Email is already in use" }, 409);
    } else if (route.request().method() === "DELETE") {
      await json(route, { message: "This account administers a team" }, 409);
    } else {
      await json(route, account);
    }
    return true;
  });

  await page.goto("/app/admin?tab=users");
  await page.getByRole("region", { name: "Platform user ledger" })
    .getByRole("button", { name: "Manage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email", { exact: true }).fill(user.email);
  const save = dialog.getByRole("button", { name: "Save details" });
  await save.press("Enter");
  await expect(dialog.getByRole("alert").filter({ hasText: "Email is already in use" })).toBeVisible();
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(dialog.locator(":focus")).toHaveCount(1);

  await dialog.getByRole("button", { name: "Delete user", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete permanently" }).press("Enter");
  await expect(dialog.getByRole("alert").filter({ hasText: "This account administers a team" })).toBeVisible();
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(dialog.locator(":focus")).toHaveCount(1);
});

test("Manage refreshes saved fields and keeps a typed draft", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  const accountPath = `/api/admin/users/${account.id}`;
  const refreshStarted = Promise.withResolvers<void>();
  const refreshResponse = Promise.withResolvers<void>();
  const saveResponse = Promise.withResolvers<void>();
  await page.clock.install();

  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      await json(route, {
        users: [account],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
      return true;
    }
    if (url.pathname !== accountPath) return false;
    if (route.request().method() === "PATCH") {
      expect(route.request().postDataJSON()).toEqual({ username: "my-draft-edited" });
      await saveResponse.promise;
      account.username = "my-draft-edited";
    } else if (account.email === "another-address@test.local") {
      refreshStarted.resolve();
      await refreshResponse.promise;
    }
    await json(route, account);
    return true;
  });

  await page.goto("/app/admin?tab=users");
  await page.getByRole("region", { name: "Platform user ledger" })
    .getByRole("button", { name: "Manage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const username = dialog.getByLabel("Username", { exact: true });
  const email = dialog.getByLabel("Email", { exact: true });
  const save = dialog.getByRole("button", { name: "Save details" });
  await expect(username).toBeEnabled();

  account.username = "new-platform-name";
  account.email = "new-address@test.local";
  await page.clock.fastForward(31_000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(username).toHaveValue(account.username);
  await expect(email).toHaveValue(account.email);
  await expect(save).toBeDisabled();

  await username.fill("my-draft");
  account.globalRole = "USER";
  account.email = "another-address@test.local";
  try {
    await page.clock.fastForward(31_000);
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await refreshStarted.promise;
    await expect(save).toBeDisabled();
    await expect(username).toBeFocused();
    await username.press("End");
    await page.keyboard.type("-edited");
    await expect(username).toHaveValue("my-draft-edited");
  } finally {
    refreshResponse.resolve();
  }
  await expect(dialog.getByRole("button", { name: "USER", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(email).toHaveValue(account.email);
  await expect(username).toHaveValue("my-draft-edited");
  await expect(username).toBeFocused();
  await expect(save).toBeEnabled();
  try {
    await save.press("Enter");
    await expect(dialog.getByRole("button", { name: "Saving..." })).toBeDisabled();
  } finally {
    saveResponse.resolve();
  }
  await expect(dialog.getByRole("status").filter({ hasText: "Account details updated." })).toBeFocused();
});

test("Manage returns focus to the ledger if a demotion removes the trigger row", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      const role = url.searchParams.get("globalRole");
      const users = !role || role === account.globalRole ? [account] : [];
      await json(route, {
        users,
        pagination: { page: 1, limit: 10, total: users.length, totalPages: 1 },
      });
      return true;
    }
    if (url.pathname === `/api/admin/users/${account.id}/role`) {
      account.globalRole = "USER";
      await json(route, account);
      return true;
    }
    return false;
  });

  await page.goto("/app/admin?tab=users");
  const ledger = page.getByRole("region", { name: "Platform user ledger" });
  const manage = ledger.getByRole("button", { name: "Manage", exact: true });
  await ledger.getByRole("button", { name: "Admin", exact: true }).click();
  await manage.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: `Manage ${account.username}` })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Delete user" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Close user management" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(manage).toBeFocused();
  await manage.press("Enter");
  await dialog.getByRole("button", { name: "USER", exact: true }).click();
  await dialog.getByRole("button", { name: "Change role" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Global role updated.");
  await dialog.getByRole("button", { name: "Close user management" }).press("Escape");
  await expect(ledger.getByText("No matching users")).toBeVisible();
  await expect(ledger.getByRole("heading", { name: "Platform user ledger" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(ledger.getByRole("searchbox", { name: "Search platform users" })).toBeFocused();
});

test("saving a role refreshes account details changed by another admin", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  const roleResponse = Promise.withResolvers<void>();
  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      await json(route, {
        users: [account],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
      return true;
    }

    if (url.pathname === `/api/admin/users/${account.id}/role`) {
      expect(route.request().postDataJSON()).toEqual({ globalRole: "USER" });
      await roleResponse.promise;
      account.globalRole = "USER";
      await json(route, account);
      return true;
    }

    return false;
  });

  await page.goto("/app/admin?tab=users");
  await page.getByRole("region", { name: "Platform user ledger" })
    .getByRole("button", { name: "Manage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const email = dialog.getByLabel("Email", { exact: true });
  await expect(email).toHaveValue(account.email);

  account.email = "new-address@test.local";
  await dialog.getByRole("button", { name: "USER", exact: true }).click();
  try {
    await dialog.getByRole("button", { name: "Change role" }).press("Enter");
    await expect(dialog.getByRole("button", { name: "Changing role..." })).toBeDisabled();
  } finally {
    roleResponse.resolve();
  }

  await expect(dialog.getByRole("status").filter({ hasText: "Global role updated." })).toBeFocused();
  await expect(email).toHaveValue(account.email);
  await expect(dialog.getByRole("button", { name: "Save details" })).toBeDisabled();
});

test("saving account details refreshes the role changed by another admin", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
  await mockApplicationApi(page, admin, async (route, url) => {
    if (url.pathname === "/api/admin/users") {
      await json(route, {
        users: [account],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
      return true;
    }

    if (url.pathname === `/api/admin/users/${account.id}`) {
      expect(route.request().postDataJSON()).toEqual({ username: "renamed" });
      account.username = "renamed";
      await json(route, account);
      return true;
    }

    return false;
  });

  await page.goto("/app/admin?tab=users");
  await page.getByRole("region", { name: "Platform user ledger" })
    .getByRole("button", { name: "Manage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "ADMIN", exact: true })).toHaveAttribute("aria-pressed", "true");

  account.globalRole = "USER";
  await dialog.getByLabel("Username", { exact: true }).fill("renamed");
  await dialog.getByRole("button", { name: "Save details" }).click();

  await expect(dialog.getByRole("button", { name: "USER", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: "Change role" })).toBeDisabled();
});

test("an open protected page redirects when the session check returns 401", async ({ page }) => {
  let sessionEnded = false;
  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname !== "/api/auth/me" || !sessionEnded) return false;

    await json(route, { message: "Authentication required" }, 401);
    return true;
  });

  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();

  sessionEnded = true;
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to TeamRoom" })).toBeVisible();
});

test("a demoted USER can send a new request after a previous approval", async ({
  page,
}) => {
  const previousApproval = makeRequest(user, {
    status: "APPROVED",
    reviewedById: admin.id,
    reviewNote: "Approved the first request",
  });
  let currentRequest = previousApproval;
  const reason = "I need to create another team for my project.";

  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname === "/api/admin-access-requests/me") {
      await json(route, { request: currentRequest });
      return true;
    }
    if (
      url.pathname === "/api/admin-access-requests" &&
      route.request().method() === "POST"
    ) {
      expect(route.request().postDataJSON()).toEqual({ reason });
      currentRequest = makeRequest(user, {
        id: "request-after-demotion",
        reason,
      });
      await json(route, { request: currentRequest }, 201);
      return true;
    }
    return false;
  });

  await page.goto("/app/profile");
  await expect(page.getByText("Admin access removed")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Previously approved")).toBeVisible();
  await expect(
    page.getByText("Review note: Approved the first request"),
  ).toBeVisible();
  await expect(
    page.getByText("Your account permissions are being refreshed."),
  ).toBeHidden();

  await page.getByLabel("Reason for access").fill(reason);
  await page.getByRole("button", { name: "Request Admin access" }).click();
  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText(reason, { exact: true })).toBeVisible();
});

test("an approved ADMIN sees the review note on their profile", async ({ page }) => {
  await mockApplicationApi(page, approvedAdmin, async (route, url) => {
    if (url.pathname !== "/api/admin-access-requests/me") return false;
    await json(route, {
      request: makeRequest(approvedAdmin, {
        status: "APPROVED",
        reviewNote: "Approved to create project teams",
      }),
    });
    return true;
  });

  await page.goto("/app/profile");
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Review note: Approved to create project teams"),
  ).toBeVisible();
});

test("decision notifications open the matching review or its legacy history", async ({
  page,
}) => {
  const rejected = makeRequest(user, {
    id: "old-rejection",
    status: "REJECTED",
    reviewNote: "Give more context about the team",
  });
  const newerRejection = makeRequest(user, {
    id: "newer-rejection",
    status: "REJECTED",
    reviewNote: "Explain the timeline",
  });
  const pending = makeRequest(user, { reason: "New pending request" });
  const decisionPath = "/app/profile/admin-access";
  const notification = {
    eventType: "ADMIN_ACCESS_REJECTED",
    title: "Admin access request declined",
    readAt: "2026-11-28T11:00:00Z",
    createdAt: "2026-11-28T10:00:00Z",
  };
  let markRead = false;

  await mockApplicationApi(page, user, async (route, url) => {
    if (url.pathname === "/api/notifications") {
      await json(route, {
        notifications: [
          {
            ...notification,
            id: "linked-review",
            body: "Notification linked to the original request",
            targetPath: `${decisionPath}?requestId=${rejected.id}`,
            readAt: markRead ? notification.readAt : null,
          },
          {
            ...notification,
            id: "legacy-review",
            body: "Notification saved before request links",
            targetPath: "/app/profile",
            readAt: null,
          },
        ],
        unreadCount: markRead ? 0 : 1,
        pagination: { page: 1, totalPages: 1 },
      });
      return true;
    }
    if (url.pathname === "/api/notifications/linked-review/read") {
      markRead = true;
      await route.fulfill({ status: 204 });
      return true;
    }
    if (url.pathname === "/api/notifications/legacy-review/read") {
      await json(route, { message: "Service temporarily unavailable" }, 503);
      return true;
    }
    if (url.pathname === "/api/admin-access-requests/me") {
      await json(route, { request: pending });
      return true;
    }
    if (url.pathname === "/api/admin-access-requests/me/reviews") {
      const requests =
        url.searchParams.get("requestId") === rejected.id
          ? [rejected]
          : [newerRejection, rejected];
      await json(route, {
        requests,
        pagination: { page: 1, total: requests.length, totalPages: 1 },
      });
      return true;
    }
    return false;
  });

  await page.goto("/app/notifications");
  await page.getByRole("listitem")
    .filter({ hasText: "Notification linked to the original request" })
    .getByRole("button", { name: "View related item →" })
    .click();
  await expect(page).toHaveURL(new RegExp(`requestId=${rejected.id}$`));
  await expect(page.getByText("Review note: Give more context about the team")).toBeVisible();
  await expect(page.getByText("Review note: Explain the timeline")).toBeHidden();
  await expect(page.getByText("New pending request")).toBeHidden();
  await expect.poll(() => markRead).toBe(true);

  await page.goto("/app/notifications");
  const failedMarkRead = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/notifications/legacy-review/read",
  );
  await page.getByRole("listitem")
    .filter({ hasText: "Notification saved before request links" })
    .getByRole("button", { name: "View related item →" })
    .click();
  await expect(page).toHaveURL(/\/app\/profile\/admin-access\?status=REJECTED$/);
  expect((await failedMarkRead).status()).toBe(503);
  await expect(page.getByRole("heading", { name: "Admin access decision history" })).toBeVisible();
  await expect(page.getByText("Review note: Explain the timeline")).toBeVisible();
  await expect(page.getByText("Review note: Give more context about the team")).toBeVisible();
});

test("USER cannot open the Admin Console route", async ({ page }) => {
  await mockApplicationApi(page, user);

  await page.goto("/app/admin");

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText("Admin Console", { exact: true })).toHaveCount(0);
});

test("approved ADMIN cannot open the System Admin Console", async ({ page }) => {
  await mockApplicationApi(page, approvedAdmin);

  await page.goto("/app/admin");

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText("Admin Console", { exact: true })).toHaveCount(0);
});
