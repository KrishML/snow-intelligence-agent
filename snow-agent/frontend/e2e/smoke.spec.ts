import { expect, test } from "@playwright/test";

// Smoke test against a real deployment with no mocks:
//   E2E_BASE_URL=http://localhost:8080 E2E_PASSWORD=... npx playwright test e2e/smoke.spec.ts
test.skip(!process.env.E2E_BASE_URL || !process.env.E2E_PASSWORD, "set E2E_BASE_URL and E2E_PASSWORD");

test("signs in, loads real data on every main page and gets a chat answer", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    // The expected 401 from the session check before signing in is not a problem.
    if (m.type() === "error" && !/401/.test(m.text())) problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));

  await page.goto("/");
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();

  // A brand-new account lands on onboarding; finishing it saves preferences (a real write).
  const finish = page.getByRole("button", { name: "Show me the snow" });
  const dashboard = page.getByRole("heading", { name: "Snow Intelligence", exact: true });
  await expect(finish.or(dashboard)).toBeVisible();
  if (await finish.isVisible()) await finish.click();

  // Dashboard: either ranked resorts or an explained empty state, never an error panel.
  await expect(dashboard).toBeVisible();
  await expect(page.getByRole("region", { name: "Preferences" })).toBeVisible();
  await expect(page.getByText(/Could not load/)).toHaveCount(0);

  for (const [link, heading] of [["My plans", "My plans"], ["Settings", "Settings"]] as const) {
    await page.goto("/");
    await page.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(page.getByText(/Could not load|unexpected response/)).toHaveCount(0);
  }

  await page.goto("/");
  await expect(page.getByLabel("Message")).toBeEnabled({ timeout: 20_000 });
  await page.getByLabel("Message").fill("In one sentence, which resort has the most snow right now?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").locator("div.rounded.bg-surface-muted")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0, { timeout: 90_000 });

  expect(problems).toEqual([]);
});
