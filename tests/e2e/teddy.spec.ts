import { expect, type Page, test } from "@playwright/test";
import { situations } from "../../src/games/teddy/content.ts";

const scene = (page: Page) => page.locator(".teddy-scene");
/** The child's key on one side of the keyboard, after the press gate's cooldown. */
async function child(page: Page, key: string): Promise<void> {
  await page.waitForTimeout(450);
  await page.keyboard.press(key);
}

test("plays a full round by keyboard, a silly pick first each time", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Help Teddy" }).click();
  const ask = page.locator(".prompt-ask");
  for (let turn = 1; turn <= 6; turn++) {
    await expect(scene(page)).toHaveAttribute("data-phase", "choose");
    await expect(ask).toContainText("What does Teddy need?");
    await expect(page.locator('.teddy-item[data-at="left"]')).toBeVisible();
    const right = await scene(page).getAttribute("data-right");
    const [wrongKey, rightKey] = right === "left" ? ["KeyL", "KeyA"] : ["KeyA", "KeyL"];
    await child(page, wrongKey);
    await expect(ask).toContainText("Silly! Try again.");
    await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 5000 });
    await expect(page.locator(".teddy-item:not([data-at='teddy'])")).toHaveCount(2); // it came back
    await child(page, rightKey);
    await expect(scene(page)).toHaveAttribute("data-phase", "why");
    await expect(page.locator('.teddy-item[data-at="teddy"]')).toHaveCount(1);
    await expect(ask).toContainText("?");
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "done");
    await page.keyboard.press("ArrowRight"); // next Teddy
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("two things in a row, with mashing and going back", async ({ page }) => {
  await page.goto("/#/play/teddy");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "3");
  // Skip to a Teddy who needs two things or more.
  const many = new Set(situations.filter((s) => s.needs.length >= 2).map((s) => s.weather));
  while (!many.has((await scene(page).getAttribute("data-weather")) ?? "")) {
    await page.keyboard.press("Shift+ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  }

  // Mashing both sides at once picks only one thing.
  await page.waitForTimeout(450);
  await page.keyboard.down("KeyA");
  await page.keyboard.down("KeyL");
  await page.keyboard.down("KeyS");
  await page.keyboard.up("KeyA");
  await page.keyboard.up("KeyL");
  await page.keyboard.up("KeyS");
  await expect(page.locator('.teddy-item[data-at="teddy"]')).toHaveCount(1);

  // The adult gives the right things.
  await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 5000 });
  if ((await scene(page).getAttribute("data-phase")) === "choose") {
    await page.keyboard.press("ArrowRight");
  }
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await expect(page.locator('.teddy-item[data-at="teddy"]')).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await expect(scene(page)).toHaveAttribute("data-busy", "false");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "done");

  // Back, one step at a time, to the start of this Teddy.
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await expect(page.locator('.teddy-item[data-at="teddy"]')).toHaveCount(0);
  await expect(page.locator(".teddy-item")).toHaveCount(2);
});

test("the adult picks the evening, and Teddy plays a round of it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#/play/teddy");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await page.locator(".drawer-toggle").click();
  await page.getByLabel("When").selectOption("evening");
  await page.keyboard.press("Escape");
  const ask = page.locator(".prompt-ask");
  const seen = new Set<string>();
  for (let turn = 1; turn <= 6; turn++) {
    await expect(scene(page)).toHaveAttribute("data-stage", "evening");
    await expect(scene(page)).toHaveAttribute("data-phase", "choose");
    seen.add((await scene(page).getAttribute("data-weather")) ?? "");
    const right = await scene(page).getAttribute("data-right");
    const [wrongKey, rightKey] = right === "left" ? ["KeyL", "KeyA"] : ["KeyA", "KeyL"];
    await child(page, wrongKey);
    await expect(ask).toContainText("Silly! Try again.");
    await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 5000 });
    await child(page, rightKey);
    await expect(scene(page)).toHaveAttribute("data-phase", "why");
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "done");
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(seen.size).toBe(6); // six evening troubles, none twice
  expect(errors).toEqual([]);
});
