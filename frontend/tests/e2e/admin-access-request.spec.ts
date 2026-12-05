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

  const reason = page.getByLabel("Reason for access");
  await reason.fill("  Manage user access safely  ");
  await page.getByRole("button", { name: "Request Admin access" }).click();
  try {
    await expect(reason).toBeDisabled();
    await expect(page.getByRole("button", { name: "Sending request..." })).toBeDisabled();
  } finally {
    submission.resolve();
  }

  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText("Manage user access safely")).toBeVisible();
  expect(submittedReason).toBe("Manage user access safely");

  await page.getByRole("button", { name: "Cancel request" }).click();

  await expect(page.getByText("Previous request was cancelled")).toBeVisible();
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
  await page.getByRole("button", { name: "Check status" }).click();

  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText(reason, { exact: true })).toBeVisible();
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

  const bobRow = page.getByRole("article").filter({ hasText: "bob" });
  await bobRow.getByRole("button", { name: "Reject" }).click();
  await page.getByLabel("Review note").fill("More context is required");
  await page.getByRole("button", { name: "Reject request" }).click();
  await expect(page.getByText("No matching requests")).toBeVisible();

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

test("saving a role refreshes account details changed by another admin", async ({ page }) => {
  const account = { ...approvedAdmin, createdAt: "2026-11-28T10:00:00.000Z" };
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
  await dialog.getByRole("button", { name: "Change role" }).click();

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
