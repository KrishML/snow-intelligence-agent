import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockApi, signIn } from "./mocks";

test.use({ viewport: { width: 390, height: 780 } });

async function openSheet(page: import("@playwright/test").Page) {
  await mockApi(page);
  await signIn(page);
  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ })).toBeVisible();
  // The page behind an open sheet is aria-hidden, so address the trigger by attribute.
  const trigger = page.locator('button[aria-haspopup="dialog"]');
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Chat" });
  await expect(dialog).toBeVisible();
  return { trigger, dialog };
}

test("chat opens as a modal bottom sheet anchored to the bottom of the screen", async ({ page }) => {
  const { trigger, dialog } = await openSheet(page);
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const box = (await dialog.boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(780);
  expect(box.width).toBe(390);
  // The page behind is hidden from assistive technology while the sheet is open.
  await expect(page.getByRole("article", { name: /Kitzbuhel rank 1/ })).toBeHidden();
  await expect(page.getByLabel("Message")).toBeEnabled();
});

test("focus is trapped in the sheet, Escape closes it and focus returns to the Chat button", async ({ page }) => {
  const { trigger, dialog } = await openSheet(page);
  await expect(page.getByLabel("Message")).toBeEnabled();

  const inside = async () => dialog.evaluate((el) => el.contains(document.activeElement));
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await inside(), `focus escaped the sheet on Tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press("Shift+Tab");
  expect(await inside()).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("closing the sheet keeps the conversation and the same chat session", async ({ page }) => {
  await mockApi(page);
  let sessions = 0;
  await page.route("**/api/chat/session", (route) => {
    sessions += 1;
    return route.fulfill({ json: { session_id: "sess-1" } });
  });
  await signIn(page);
  await page.locator('button[aria-haspopup="dialog"]').click();
  await expect(page.getByLabel("Message")).toBeEnabled();
  await page.getByLabel("Message").fill("Where is best?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("log").getByText("Kitzbuhel looks best this week.")).toBeVisible();

  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.locator('button[aria-haspopup="dialog"]').click();
  await expect(page.getByRole("log").getByText("Kitzbuhel looks best this week.")).toBeVisible();
  expect(sessions).toBe(1);
});

test("the input stays above the on-screen keyboard", async ({ page }) => {
  const { dialog } = await openSheet(page);
  await expect(page.getByLabel("Message")).toBeEnabled();
  // Simulate the keyboard by shrinking the visual viewport the way iOS reports it.
  await page.evaluate(() => {
    const viewport = window.visualViewport as unknown as EventTarget & { height: number };
    Object.defineProperty(viewport, "height", { value: 420, configurable: true });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect
    .poll(async () => {
      const input = (await page.getByLabel("Message").boundingBox())!;
      return Math.round(input.y + input.height);
    })
    .toBeLessThanOrEqual(420);
  const sheet = (await dialog.boundingBox())!;
  expect(Math.round(sheet.y + sheet.height)).toBeLessThanOrEqual(420);
});

test("the open sheet has no serious accessibility violations", async ({ page }) => {
  await openSheet(page);
  await expect(page.getByLabel("Message")).toBeEnabled();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("a deep link opens the sheet with the question ready", async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await page.goto("/?ask=Plan%20a%20trip%20to%20Kitzbuhel");
  await expect(page.getByRole("dialog", { name: "Chat" })).toBeVisible();
  await expect(page.getByLabel("Message")).toHaveValue("Plan a trip to Kitzbuhel");
});
