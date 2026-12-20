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

test("the game menu folds its keys away until asked", async ({ page }) => {
  await page.goto("/#/play/traffic");
  await page.getByRole("button", { name: "☰ Menu" }).click();
  const menu = page.getByRole("complementary", { name: "Menu" });
  const reminder = menu.getByText("Close this menu, or go to the main menu");
  await expect(reminder).toBeHidden();
  await menu.getByText("Keys").click();
  await expect(reminder).toBeVisible();
  // Options are big rows: clicking anywhere on the row ticks the box.
  await menu.getByText("Change by themselves").click();
  await expect(menu.getByRole("checkbox", { name: "Change by themselves" })).toBeChecked();
});
