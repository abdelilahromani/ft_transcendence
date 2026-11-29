import { expect, test, type Page, type Route } from "@playwright/test";

type GlobalRole = "SUPER_ADMIN" | "ADMIN" | "MODERATOR" | "USER" | "GUEST";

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
      currentRequest = makeRequest(user, { reason: body.reason });
      await json(route, { request: currentRequest }, 201);
      return true;
    }

    if (
      url.pathname === "/api/admin-access-requests/me/cancel" &&
      route.request().method() === "PATCH"
    ) {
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

  await page.getByLabel("Reason for access").fill("  Manage user access safely  ");
  await page.getByRole("button", { name: "Request Admin access" }).click();

  await expect(page.getByText("Waiting for a System Admin")).toBeVisible();
  await expect(page.getByText("Manage user access safely")).toBeVisible();
  expect(submittedReason).toBe("Manage user access safely");

  await page.getByRole("button", { name: "Cancel request" }).click();

  await expect(page.getByText("Previous request was cancelled")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Request Admin access" }),
  ).toBeVisible();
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

  const aliceRow = page.getByRole("article").filter({ hasText: "alice" });
  await aliceRow.getByRole("button", { name: "Approve" }).click();
  await page.getByLabel("Review note").fill("Approved for user management");
  await page.getByRole("button", { name: "Approve access" }).click();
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

test("USER cannot open the Admin Console route", async ({ page }) => {
  await mockApplicationApi(page, user);

  await page.goto("/app/admin");

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Admin Console", { exact: true })).toHaveCount(0);
});

test("approved ADMIN cannot open the System Admin Console", async ({ page }) => {
  await mockApplicationApi(page, approvedAdmin);

  await page.goto("/app/admin");

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Admin Console", { exact: true })).toHaveCount(0);
});
