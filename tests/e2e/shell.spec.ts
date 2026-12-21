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
  // Options are big rows: clicking anywhere on the row changes the box.
  await expect(menu.getByRole("checkbox", { name: "Change by themselves" })).toBeChecked();
  await menu.getByText("Change by themselves").click();
  await expect(menu.getByRole("checkbox", { name: "Change by themselves" })).not.toBeChecked();
});

test("mute in the menu silences every sound, and stays muted", async ({ page }) => {
  await page.addInitScript(() => {
    // Count the clips that start, and keep a list of the made-sound contexts.
    const w = window as unknown as { plays: number; contexts: AudioContext[] };
    w.plays = 0;
    w.contexts = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!this.muted) w.plays += 1;
      return play.call(this);
    };
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.contexts.push(this);
      }
    };
  });
  const plays = () => page.evaluate(() => (window as unknown as { plays: number }).plays);
  await page.goto("/#/play/door");
  await expect(page.locator(".prompt-ask")).toHaveText(/./);

  await page.getByRole("button", { name: "☰ Menu" }).click();
  const menu = page.getByRole("complementary", { name: "Menu" });
  await menu.getByText("Mute all sounds").click();
  await expect(menu.getByRole("checkbox", { name: "Mute all sounds" })).toBeChecked();
  await page.keyboard.press("Escape");

  const before = await plays();
  await page.keyboard.press("Enter"); // hear the clue again
  await page.keyboard.press("ArrowRight"); // open the door
  await page.waitForTimeout(500);
  expect(await plays()).toBe(before);

  // Saved: a reload, or another game, is still quiet.
  await page.goto("/#/play/teddy");
  await page.waitForTimeout(400);
  await page.keyboard.press("ArrowRight"); // the right thing, and a chime
  await page.waitForTimeout(1200);
  expect(await plays()).toBe(before); // the door's first clue played before muting
  const states = await page.evaluate(() =>
    (window as unknown as { contexts: AudioContext[] }).contexts.map((context) => context.state),
  );
  expect(states.every((state) => state !== "running")).toBe(true);

  await page.getByRole("button", { name: "☰ Menu" }).click();
  await menu.getByText("Mute all sounds").click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowLeft"); // back to the choice
  const right = await page.locator(".teddy-scene").getAttribute("data-right");
  await page.waitForTimeout(450);
  await page.keyboard.press(right === "left" ? "KeyL" : "KeyA"); // a silly pick: boing
  await expect.poll(plays).toBeGreaterThan(before);
});
