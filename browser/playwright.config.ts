import { defineConfig, devices } from "@playwright/test";

process.env.WRANGLER_LOG ??= "error"; // or the server says how it starts, each time
const isOnGitHub = Boolean(process.env.CI);

// Every test runs in the engines of Chrome, Safari and Firefox. If one fails, a picture of the page is saved in
// test-results/. On GitHub the test then runs once more, to record what happens. It has still failed, even if it works
// that time.
export default defineConfig({
  fullyParallel: true,
  forbidOnly: isOnGitHub, // a forgotten `test.only` would leave out all the others
  retries: isOnGitHub ? 1 : 0,
  failOnFlakyTests: isOnGitHub,
  timeout: 60_000,
  snapshotPathTemplate: "../public/{arg}{ext}", // the only picture we compare with is one of the site's own
  reporter: "list",
  use: {
    actionTimeout: 10_000,
    ignoreHTTPSErrors: true, // our server makes its own certificate
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chrome", use: devices["Desktop Chrome"] },
    { name: "android", use: devices["Pixel 7"] },
    { name: "iphone", use: devices["iPhone SE (3rd gen)"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
  ],
});
