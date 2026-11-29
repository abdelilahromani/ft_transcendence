import { expect, test, type Page, type Route } from "@playwright/test";

const currentUser = {
  id: "admin-1",
  username: "teamadmin",
  email: "teamadmin@test.local",
  avatarUrl: null,
  globalRole: "ADMIN",
};

const tasksResponse = {
  tasks: [],
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    teams: [
      {
        id: "team-1",
        name: "TeamRoom Dev",
        role: null,
        isTeamAdmin: true,
      },
    ],
    assignees: [],
  },
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function mockTaskPage(
  page: Page,
  createResponse: (route: Route) => Promise<void>,
) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());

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

    if (url.pathname === "/api/tasks") {
      if (route.request().method() === "POST") {
        await createResponse(route);
        return;
      }

      await json(route, tasksResponse);
      return;
    }

    await json(route, { message: `Unhandled test API: ${url.pathname}` }, 404);
  });
}

async function openCreateTask(page: Page) {
  await page.goto("/app/tasks");
  await page.getByRole("button", { name: "Create task" }).click();

  const dialog = page.getByRole("dialog", { name: "Create task" });
  await dialog.getByPlaceholder("Task title").fill("Prepare release");
  return dialog;
}

test("Task form displays a backend error response instead of the fallback", async ({
  page,
}) => {
  await mockTaskPage(page, async (route) => {
    await json(
      route,
      { error: "You do not have permission to create tasks" },
      403,
    );
  });

  const dialog = await openCreateTask(page);
  await dialog.getByRole("button", { name: "Create task" }).click();

  await expect(
    dialog.getByRole("alert").filter({
      hasText: "You do not have permission to create tasks",
    }),
  ).toBeVisible();
  await expect(dialog.getByText("Something went wrong")).toHaveCount(0);
});

test("Task form displays Zod field errors beside the matching input", async ({
  page,
}) => {
  await mockTaskPage(page, async (route) => {
    await json(
      route,
      {
        error: "Invalid task data",
        details: {
          fieldErrors: {
            title: ["Title must contain at most 100 characters"],
          },
        },
      },
      400,
    );
  });

  const dialog = await openCreateTask(page);
  const title = dialog.getByPlaceholder("Task title");
  await dialog.getByRole("button", { name: "Create task" }).click();

  await expect(
    dialog.getByRole("alert").filter({
      hasText: "Title must contain at most 100 characters",
    }),
  ).toBeVisible();
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText("Invalid task data")).toHaveCount(0);
});
