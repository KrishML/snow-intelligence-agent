import { expect, test } from "@playwright/test";
import { makeDetail, mockApi, signIn } from "./mocks";

test("a first-time user is sent to onboarding and lands on the dashboard after finishing", async ({ page }) => {
  const { patches } = await mockApi(page, { onboarded: false });
  await signIn(page);

  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole("heading", { name: "Welcome to Snow Intelligence" })).toBeVisible();
  await page.getByRole("button", { name: "Snow tourism" }).click();
  await page.getByLabel("Email for plans and reports").fill("me@example.com");
  await page.getByLabel("Email for plans and reports").blur();
  await page.getByRole("button", { name: "Show me the snow" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("article", { name: /Hallstatt/ })).toBeVisible();
  expect(patches).toEqual([{ mode: "tourism" }, { email: "me@example.com" }, { onboarded: true }]);
});

test("a returning user never sees onboarding, even when opening a deep link", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/plans", (route) => route.fulfill({ json: [] }));
  await signIn(page);
  await page.goto("/plans");
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
  await expect(page).not.toHaveURL(/onboarding/);
});

test("settings saves email and airlines, and links Telegram with a deep link", async ({ page }) => {
  const { patches, prefs } = await mockApi(page);
  await page.route("**/api/user/telegram-link", (route) =>
    route.fulfill({ json: { code: "ABC123", expires_in_seconds: 600 } }),
  );
  await signIn(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await page.getByLabel("Email for plans and reports").fill("me@example.com");
  await page.getByLabel("Email for plans and reports").blur();
  await expect(page.getByText("Saved").first()).toBeVisible();
  await page.getByLabel("Airlines to avoid").fill("fr, w6");
  await page.getByLabel("Airlines to avoid").blur();
  await expect.poll(() => patches).toContainEqual({ excluded_airlines: ["FR", "W6"] });
  expect(patches).toContainEqual({ email: "me@example.com" });

  await page.getByRole("button", { name: "Link Telegram" }).click();
  const link = page.getByRole("link", { name: "Open Telegram to finish linking" });
  await expect(link).toHaveAttribute("href", "https://t.me/SnowBot?start=ABC123");
  await expect(page.getByText(/expires in 10 minutes/)).toBeVisible();

  // The bot records the chat; the page notices on its next poll.
  prefs.telegram_chat_id = "42";
  await expect(page.getByText("Telegram is linked.")).toBeVisible({ timeout: 10_000 });
});

test("resort detail shows the full picture and Plan this trip opens chat pre-filled", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/resorts/id-Kitzbuhel", (route) => route.fulfill({ json: makeDetail() }));
  await signIn(page);
  await page.getByRole("article", { name: /Kitzbuhel rank 1/ }).getByRole("link", { name: "Kitzbuhel" }).click();

  await expect(page).toHaveURL(/\/resort\/id-Kitzbuhel$/);
  await expect(page.getByRole("heading", { name: "Kitzbuhel", level: 2 })).toBeVisible();
  await expect(page.getByText(/233 pistes/)).toBeVisible();
  await expect(page.getByText(/Ranked #1/)).toBeVisible();
  await expect(page.getByRole("table", { name: "Daily forecast" }).getByText("2026-12-05")).toBeVisible();
  await expect(page.getByRole("list", { name: "Reliability by year" }).getByText("72.5%")).toBeVisible();
  await expect(page.getByText("Great powder on the upper runs")).toBeVisible();
  await expect(page.getByText("Not captured this run")).toBeVisible();

  await page.getByRole("link", { name: "Plan this trip" }).click();
  await expect(page.getByLabel("Message")).toHaveValue("Plan a trip to Kitzbuhel");
});

test("resort detail explains why an excluded resort was left out", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/resorts/gone", (route) =>
    route.fulfill({
      json: makeDetail({ outcome: "excluded", rank: null, score: null, excluded_reason: "rain_in_forecast", excluded_reason_label: "Rain forecast" }),
    }),
  );
  await signIn(page);
  await page.goto("/resort/gone");
  await expect(page.getByText(/Excluded from the latest run/)).toContainText("Rain forecast");
  await expect(page.getByRole("link", { name: "Plan this trip" })).toHaveCount(0);
});

test("compares two resorts side by side and marks the best values", async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await page.getByLabel("Compare Kitzbuhel").check();
  await expect(page.getByRole("button", { name: "Compare resorts (1)" })).toBeDisabled();
  await page.getByLabel("Compare Zermatt").check();
  await page.getByRole("button", { name: "Compare resorts (2)" }).click();

  await expect(page.getByRole("heading", { name: "Compare resorts" })).toBeVisible();
  const score = page.getByRole("row", { name: /^Score/ });
  await expect(score).toContainText("89 / 100");
  await expect(score).toContainText("88 / 100");
  await expect(score.getByText("(best)")).toHaveCount(1);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("preferences collapse to a summary that opens settings, with no horizontal scroll", async ({ page }) => {
    await mockApi(page);
    await signIn(page);
    await expect(page.getByText("London · Winter sports · no budget")).toBeVisible();
    await expect(page.getByRole("group", { name: "Mode" })).toBeHidden();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);

    await page.getByRole("link", { name: "Change" }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Mode" })).toBeVisible();
  });
});
