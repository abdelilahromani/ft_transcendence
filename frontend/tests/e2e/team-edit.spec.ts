import { expect, test, type Page, type Route } from "@playwright/test";

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function mockTeamOverview(page: Page, canEditTeam: boolean, initialName = "TeamRoom Dev") {
  let name = initialName;
  let description: string | null = "Main development team";
  let patchCount = 0;

  await page.route("**/api/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname === "/api/auth/me") {
      await json(route, {
        id: canEditTeam ? "admin-1" : "member-1",
        username: canEditTeam ? "admin" : "member",
        email: canEditTeam ? "admin@test.local" : "member@test.local",
        avatarUrl: null,
        globalRole: canEditTeam ? "ADMIN" : "USER",
      });
      return;
    }

    if (pathname === "/api/teams/team-1" && route.request().method() === "PATCH") {
      patchCount += 1;

      if (patchCount === 1) {
        await json(route, {
          message: "Invalid team data",
          errors: { fieldErrors: { name: ["Choose a different team name"] } },
        }, 400);
        return;
      }

      const values = route.request().postDataJSON() as {
        name: string;
        description: string | null;
      };
      name = values.name;
      description = values.description;
      await json(route, {
        id: "team-1",
        name,
        description,
        createdById: "admin-1",
        adminId: "admin-1",
        createdAt: "2026-11-29T00:00:00.000Z",
        updatedAt: "2026-11-30T00:00:00.000Z",
      });
      return;
    }

    if (pathname === "/api/teams/team-1") {
      await json(route, {
        id: "team-1",
        name,
        description,
        createdById: "admin-1",
        adminId: "admin-1",
        createdAt: "2026-11-29T00:00:00.000Z",
        updatedAt: "2026-11-30T00:00:00.000Z",
        isTeamAdmin: canEditTeam,
        role: canEditTeam ? null : "MEMBER",
        joinedAt: canEditTeam ? null : "2026-11-29T00:00:00.000Z",
        permissions: {
          canEditTeam,
          canDeleteTeam: canEditTeam,
          canInvite: canEditTeam,
          canManageInvitations: canEditTeam,
          canAssignRoles: canEditTeam,
          canRemoveMembers: canEditTeam,
        },
        memberCount: 1,
        admin: {
          userId: "admin-1",
          username: "admin",
          email: "admin@test.local",
          avatarUrl: null,
        },
      });
      return;
    }

    if (pathname === "/api/teams/team-1/members") {
      await json(route, { members: [] });
      return;
    }

    if (pathname === "/api/teams") {
      await json(route, { teams: [] });
      return;
    }

    if (pathname === "/api/team-invitations/me") {
      await json(route, []);
      return;
    }

    await json(route, { message: `Unhandled test API: ${pathname}` }, 404);
  });
}

test("team admin can edit name and description and sees field errors", async ({ page }) => {
  await mockTeamOverview(page, true);
  await page.goto("/app/teams/team-1");

  await page.getByRole("button", { name: "Edit team" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit team" });
  await expect(dialog.getByLabel("Team name")).toHaveValue("TeamRoom Dev");
  await expect(dialog.getByLabel("Description")).toHaveValue("Main development team");

  await dialog.getByLabel("Team name").fill("New team name");
  await dialog.getByLabel("Description").fill("New team description");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog.getByText("Choose a different team name")).toBeVisible();
  await expect(dialog.getByLabel("Team name")).toHaveAttribute("aria-invalid", "true");

  await dialog.getByLabel("Team name").fill("Updated team");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Updated team", level: 1 })).toBeVisible();
  await expect(page.getByText("New team description")).toBeVisible();
});

test("a team member does not see the edit action", async ({ page }) => {
  await mockTeamOverview(page, false);
  await page.goto("/app/teams/team-1");

  await expect(page.getByRole("heading", { name: "TeamRoom Dev", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit team" })).toHaveCount(0);
});

test("a long team name wraps inside the mobile overview", async ({ page }) => {
  const name = "W".repeat(100);
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTeamOverview(page, true, name);
  await page.goto("/app/teams/team-1");

  const heading = page.getByRole("heading", { name, level: 1 });
  await expect(heading).toHaveCSS("overflow-wrap", "anywhere");
  const layout = await heading.evaluate((element) => {
    const title = document.createRange();
    title.selectNodeContents(element);
    return {
      lines: title.getClientRects().length,
      pageWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.lines).toBeGreaterThan(1);
  expect(layout.pageWidth).toBe(390);
});
