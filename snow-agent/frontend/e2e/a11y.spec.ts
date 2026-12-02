import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { makeDetail, makePlan, mockApi, signIn } from "./mocks";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(
    serious.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`),
  ).toEqual([]);
}

const plan = makePlan();

test("login page has no serious accessibility violations", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await expect(page.getByLabel("Password")).toBeVisible();
  await expectNoSeriousViolations(page);
});

test("dashboard, expanded card, excluded drawer and chat have no serious violations", async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  const card = page.getByRole("article", { name: /Kitzbuhel rank 1/ });
  await expect(card).toBeVisible();
  await card.getByText("Score breakdown").click();
  await page.getByText(/other resort was excluded/).click();
  await expect(page.getByLabel("Message")).toBeVisible();
  await expectNoSeriousViolations(page);
});

test("plans pages have no serious violations", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/plans", (route) => route.fulfill({ json: [plan] }));
  await page.route(`**/api/plans/${plan.id}`, (route) => route.fulfill({ json: plan }));
  await signIn(page);
  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("link", { name: /#1.*Zermatt|Zermatt.*£500/ })).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.getByRole("link", { name: /#1.*Zermatt|Zermatt.*£500/ }).click();
  await expect(page.getByRole("article", { name: "Trip plan" })).toBeVisible();
  await expectNoSeriousViolations(page);
});

test("compare page and closest misses have no serious violations", async ({ page }) => {
  await mockApi(page);
  const a = makePlan({ id: "aaaaaaaa-1111-1111-1111-111111111111" });
  const b = makePlan({ id: "bbbbbbbb-1111-1111-1111-111111111111", plan_number: 2, resort_name: "Verbier", total_estimated_gbp: "650" });
  await page.route("**/api/plans", (route) => route.fulfill({ json: [a, b] }));
  await page.route("**/api/plans/compare**", (route) =>
    route.fulfill({ json: { plans: [a, b], differing_fields: ["resort_name", "total_estimated_gbp"] } }),
  );
  await signIn(page);
  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Select plan 1/ }).check();
  await page.getByRole("checkbox", { name: /Select plan 2/ }).check();
  await expectNoSeriousViolations(page);
  await page.getByRole("button", { name: /Compare selected/ }).click();
  await expect(page.getByRole("heading", { name: "Compare plans" })).toBeVisible();
  await expectNoSeriousViolations(page);
});

test("sign in, read results and send a chat message by keyboard only", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
  await page.keyboard.type("test-token");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ })).toBeVisible();

  // Open a card's breakdown with the keyboard.
  const summary = page.getByRole("article", { name: /Kitzbuhel rank 1/ }).getByText("Score breakdown");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ }).getByRole("img", { name: /Forecast/ })).toBeVisible();

  await expect(page.getByLabel("Message")).toBeEnabled();
  await page.getByLabel("Message").focus();
  await page.keyboard.type("Where is best?");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log").getByText("Kitzbuhel looks best this week.")).toBeVisible();
});

test("every control reached by Tab shows a visible focus indicator", async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ })).toBeVisible();

  // Start from a known point so the first Tab is deterministic.
  await page.getByRole("heading", { name: "Snow Intelligence" }).click();
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return {
        leftPage: el === document.body || el === document.documentElement,
        label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? el.tagName,
        visible: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0,
      };
    });
    // Tabbing past the last control hands focus to the browser; nothing left to check.
    if (focus.leftPage) break;
    seen.push(focus.label);
    expect(focus.visible, `no focus ring on "${focus.label}"`).toBe(true);
  }
  expect(new Set(seen).size).toBeGreaterThan(3);
});

test("onboarding and settings pages have no serious violations", async ({ page }) => {
  await mockApi(page, { onboarded: false });
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Welcome to Snow Intelligence" })).toBeVisible();
  await expectNoSeriousViolations(page);
  await page.getByRole("button", { name: "Show me the snow" }).click();
  await expect(page.getByRole("article", { name: /Kitzbuhel/ })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expectNoSeriousViolations(page);
});

test("resort detail and resort comparison have no serious violations", async ({ page }) => {
  await mockApi(page);
  await page.route("**/api/dashboard/resorts/id-Kitzbuhel", (route) => route.fulfill({ json: makeDetail() }));
  await signIn(page);
  await page.getByLabel("Compare Kitzbuhel").check();
  await page.getByLabel("Compare Zermatt").check();
  await page.getByRole("button", { name: "Compare resorts (2)" }).click();
  await expect(page.getByRole("heading", { name: "Compare resorts" })).toBeVisible();
  await expectNoSeriousViolations(page);

  await page.goto("/resort/id-Kitzbuhel");
  await expect(page.getByRole("heading", { name: "Kitzbuhel", level: 2 })).toBeVisible();
  await expectNoSeriousViolations(page);
});
