import { expect, test } from "@playwright/test";

test("home page shows the TeamRoom landing content", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: /Bring the team together/i }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Read API docs" })).toBeVisible();
});

test("API documentation lists the public task endpoints", async ({ page }) => {
  await page.goto("/docs/api");

  await expect(page.getByRole("heading", { name: "Build with TeamRoom." })).toBeVisible();
  await expect(page.getByText("/api/public/tasks", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Authorization: Bearer YOUR_API_KEY")).toBeVisible();
});

test("design system dialog opens and closes with Escape", async ({ page }) => {
  await page.goto("/design-system");

  await page.getByRole("button", { name: "Open modal" }).click();
  await expect(page.getByRole("dialog", { name: "Create a team" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("mobile design system navigation opens", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile viewport only");
  await page.goto("/design-system");

  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("complementary", { name: "Main sidebar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Developer" })).toBeVisible();
});
