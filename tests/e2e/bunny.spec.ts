import { expect, type Page, test } from "@playwright/test";

const scene = (page: Page) => page.locator(".bunny-scene");
const ask = (page: Page) => page.locator(".prompt-ask");
const KEYS = { left: "KeyA", middle: "Space", right: "KeyL" } as const;

/** The child's key, after the press gate's cooldown. */
async function child(page: Page, key: string): Promise<void> {
  await page.waitForTimeout(450);
  await page.keyboard.press(key);
}

async function bunnySide(page: Page): Promise<keyof typeof KEYS> {
  return (await scene(page).getAttribute("data-bunny")) as keyof typeof KEYS;
}

test("plays a full round by keyboard, looking in the wrong place first", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Where's Bunny?" }).click();
  for (let turn = 1; turn <= 6; turn++) {
    await expect(scene(page)).toHaveAttribute("data-phase", "seek");
    await expect(ask(page)).toContainText("Can you see Bunny?");
    await expect(page.locator(".bunny-place")).toHaveCount(2);
    const side = await bunnySide(page);
    await child(page, side === "left" ? KEYS.right : KEYS.left);
    await expect(ask(page)).toContainText("Who is that?");
    await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
    await expect(scene(page)).toHaveAttribute("data-busy", "false");
    await child(page, KEYS[side]);
    await expect(scene(page)).toHaveAttribute("data-phase", "found");
    await expect(ask(page)).toContainText("Peekaboo! Bunny was");
    await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(2);
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the adult clicks where the child points, at three places", async ({ page }) => {
  await page.goto("/#/play/bunny");
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "2");
  await expect(page.locator(".bunny-place")).toHaveCount(3);
  await expect(ask(page)).toContainText(/Bunny is (in|under|behind) something/);
  // Mashing every key at once opens only one place.
  await page.waitForTimeout(450);
  await page.keyboard.down("KeyA");
  await page.keyboard.down("Space");
  await page.keyboard.down("KeyL");
  await page.keyboard.up("KeyA");
  await page.keyboard.up("Space");
  await page.keyboard.up("KeyL");
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
  await expect(scene(page)).toHaveAttribute("data-busy", "false");
  if ((await scene(page).getAttribute("data-phase")) === "seek") {
    const side = await bunnySide(page);
    const index = { left: 0, middle: 1, right: 2 }[side];
    await page.locator(`.bunny-place[data-index="${index}"]`).click();
  }
  await expect(scene(page)).toHaveAttribute("data-phase", "found");
});

test("colours at level 3, and the adult steps forward and back", async ({ page }) => {
  await page.goto("/#/play/bunny");
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "3");
  await expect(ask(page)).toContainText(/the (red|blue|yellow|green) /);
  const side = await bunnySide(page);
  await child(page, side === "left" ? KEYS.right : KEYS.left); // a wrong place
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
  await page.keyboard.press("ArrowRight"); // show Bunny
  await expect(scene(page)).toHaveAttribute("data-phase", "found");
  await page.keyboard.press("ArrowLeft"); // Bunny hides again
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
  await page.keyboard.press("ArrowLeft"); // and everything closes
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // the next hiding place
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(0);
  await page.keyboard.press("Shift+ArrowLeft"); // back to the first, closed
  await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(0);
});

test("the adult picks the room Bunny hides in", async ({ page }) => {
  await page.goto("/#/play/bunny");
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await page.locator(".drawer-toggle").click();
  await page.getByLabel("Where Bunny hides").selectOption("garden");
  await page.keyboard.press("Escape");
  await expect(scene(page)).toHaveAttribute("data-room", "garden");
  await expect(ask(page)).toContainText("in the garden");
  const garden = ["tree", "bush", "doghouse", "sandpit", "leaf-pile", "toy-car", "bucket"];
  for (let turn = 0; turn < 3; turn++) {
    for (const place of await page
      .locator(".bunny-place")
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.place))) {
      expect(garden).toContain(place);
    }
    await page.keyboard.press("Shift+ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-room", "garden");
  }
});
