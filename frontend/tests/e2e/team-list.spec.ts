import { expect, test, type Route } from "@playwright/test";

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

test("My Teams shows four member previews, overflow, and the total count", async ({
  page,
}) => {
  const previews = [
    { userId: "admin-1", username: "admin", avatarUrl: null },
    { userId: "member-1", username: "alex", avatarUrl: null },
    { userId: "member-2", username: "bea", avatarUrl: null },
    { userId: "member-3", username: "chris", avatarUrl: null },
  ];

  await page.route("**/api/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname === "/api/auth/me") {
      await json(route, {
        id: "admin-1",
        username: "admin",
        email: "admin@test.local",
        avatarUrl: null,
        globalRole: "ADMIN",
      });
      return;
    }

    if (pathname === "/api/teams") {
      await json(route, {
        teams: [
          {
            id: "team-1",
            name: "TeamRoom Dev",
            description: "Main development team",
            createdById: "admin-1",
            adminId: "admin-1",
            createdAt: "2026-11-29T00:00:00.000Z",
            updatedAt: "2026-11-29T00:00:00.000Z",
            isTeamAdmin: true,
            role: null,
            joinedAt: null,
            permissions: {
              canEditTeam: true,
              canDeleteTeam: true,
              canInvite: true,
              canManageInvitations: true,
              canAssignRoles: true,
              canRemoveMembers: true,
            },
            memberCount: 5,
            memberPreviews: previews,
          },
        ],
      });
      return;
    }

    if (pathname === "/api/team-invitations/me") {
      await json(route, []);
      return;
    }

    await json(route, { message: `Unhandled test API: ${pathname}` }, 404);
  });

  await page.goto("/app/teams");

  const row = page.getByRole("article");
  await expect(row.getByText("5 people")).toBeVisible();
  await expect(row.getByText("+1")).toBeVisible();

  for (const preview of previews) {
    await expect(row.getByTitle(preview.username)).toBeVisible();
  }
});
