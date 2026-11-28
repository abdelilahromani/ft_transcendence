import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "https://localhost:8443";
const accountA = {
  email: process.env.E2E_EMAIL_A,
  password: process.env.E2E_PASSWORD_A,
};
const accountB = {
  email: process.env.E2E_EMAIL_B,
  password: process.env.E2E_PASSWORD_B,
};

async function signedInPage(browser: Browser, email: string, password: string) {
  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
  const page = await context.newPage();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/app(?:\/|$)/);

  return { context, page };
}

async function currentUserId(context: BrowserContext) {
  const response = await context.request.get(new URL("/api/auth/me", baseURL).toString());
  expect(response.ok()).toBeTruthy();
  const user = (await response.json()) as { id: string };
  return user.id;
}

async function sendMessage(page: Page, content: string) {
  await page.getByRole("textbox", { name: /^Message / }).fill(content);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(content, { exact: true })).toBeVisible();
}

test("public navigation fits a phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in to TeamRoom" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});

test.describe("authenticated chat", () => {
  test.skip(
    !accountA.email || !accountA.password || !accountB.email || !accountB.password,
    "Set E2E_EMAIL_A, E2E_PASSWORD_A, E2E_EMAIL_B, and E2E_PASSWORD_B to run authenticated browser tests.",
  );

test("direct chat delivers and persists messages between two users", async ({ browser }) => {

  const a = await signedInPage(browser, accountA.email!, accountA.password!);
  const b = await signedInPage(browser, accountB.email!, accountB.password!);

  try {
    const recipientId = await currentUserId(b.context);
    const response = await a.context.request.post(
      new URL("/api/conversations/direct", baseURL).toString(),
      { data: { recipientId } },
    );
    expect(response.ok()).toBeTruthy();
    const conversation = (await response.json()) as { id: string };

    await Promise.all([
      a.page.goto(`/app/messages/${conversation.id}`),
      b.page.goto(`/app/messages/${conversation.id}`),
    ]);
    await b.page.setViewportSize({ width: 390, height: 844 });
    await expect(a.page.getByText("Live updates connected")).toBeVisible();
    await expect(b.page.getByText("Live updates connected")).toBeVisible();

    const content = `Browser chat check ${Date.now()}`;
    await sendMessage(a.page, content);
    await expect(b.page.getByText(content, { exact: true })).toBeVisible();
    expect(
      await b.page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);

    await b.page.reload();
    await expect(b.page.getByText(content, { exact: true })).toBeVisible();
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
});

test.describe("authenticated team chat", () => {
  test.skip(
    !accountA.email || !accountA.password || !process.env.E2E_TEAM_ID,
    "Set account A credentials and E2E_TEAM_ID to test a team that account A belongs to.",
  );

test("team chat remains under its team route and persists a message", async ({ browser }) => {
  const { context, page } = await signedInPage(browser, accountA.email!, accountA.password!);

  try {
    await page.goto(`/app/teams/${process.env.E2E_TEAM_ID}/chat`);
    const startChat = page.getByRole("button", { name: "Start team chat" });
    await expect(
      page.getByText("Team channel", { exact: true }).or(startChat).first(),
    ).toBeVisible();
    if (await startChat.isVisible()) {
      await startChat.click();
    }

    await expect(page.getByText("Team channel", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/app\/teams\/[^/]+\/chat$/);
    await expect(page.getByText("Live updates connected")).toBeVisible();

    const content = `Browser team chat check ${Date.now()}`;
    await sendMessage(page, content);
    await page.reload();
    await expect(page.getByText(content, { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});
});
