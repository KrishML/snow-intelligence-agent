import { expect, test } from "@playwright/test";
import { mockApi, signIn } from "./mocks";

// Only meaningful against a build served with the production headers (see playwright.config.ts).
test.skip(!process.env.E2E_BASE_URL, "set E2E_BASE_URL to a deployed build");

test("main flows run with no Content-Security-Policy violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text());
  });
  page.on("pageerror", (error) => violations.push(error.message));

  await mockApi(page);
  await page.route("**/api/plans", (route) => route.fulfill({ json: [] }));
  await signIn(page);
  const card = page.getByRole("article", { name: /Kitzbuhel rank 1/ });
  await expect(card).toBeVisible();
  await card.getByText("Score breakdown").click();
  await expect(card.getByRole("img", { name: /Forecast/ })).toBeVisible();

  await expect(page.getByLabel("Message")).toBeEnabled();
  await page.getByLabel("Message").fill("Where is best?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText("Kitzbuhel looks best this week.")).toBeVisible();

  await page.getByRole("link", { name: "My plans" }).click();
  await expect(page.getByRole("heading", { name: "My plans" })).toBeVisible();
  expect(violations).toEqual([]);
});
