import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "https://localhost:8443";
const edgeExecutable = process.env.E2E_EDGE_EXECUTABLE;

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    ignoreHTTPSErrors: true, // Local Nginx uses a self-signed certificate.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "edge",
      use: {
        ...devices["Desktop Edge"],
        ...(edgeExecutable
          ? { launchOptions: { executablePath: edgeExecutable } }
          : { channel: "msedge" }),
      },
    },
  ],
});
