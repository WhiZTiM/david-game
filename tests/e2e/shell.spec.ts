import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("menu opens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Let's play!" })).toBeVisible();
});

test("gallery shows every asset", async ({ page }) => {
  await page.goto("/#/gallery");
  const cards = page.locator(".card");
  await expect(cards.filter({ hasText: "animals/cow" }).locator("svg")).toBeVisible();
  await expect(cards.filter({ hasText: "props/boots" }).locator("svg")).toBeVisible();
});
