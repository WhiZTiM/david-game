import { expect, type Page, test } from "@playwright/test";

const scene = (page: Page) => page.locator(".bridge-scene");
const waiting = (page: Page) =>
  page.locator('.bridge-plank:is([data-at="0"], [data-at="1"], [data-at="2"])');
const KEYS = { left: "KeyA", middle: "Space", right: "KeyL" } as const;

/** The child's key, after the press gate's cooldown. */
async function child(page: Page, key: string): Promise<void> {
  await page.waitForTimeout(450);
  await page.keyboard.press(key);
}

async function fits(page: Page): Promise<keyof typeof KEYS> {
  return (await scene(page).getAttribute("data-fits")) as keyof typeof KEYS;
}

test("plays a full round by keyboard, a wrong bridge first now and then", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Build a Bridge" }).click();
  const ask = page.locator(".prompt-ask");
  for (let turn = 1; turn <= 6; turn++) {
    await expect(scene(page)).toHaveAttribute("data-phase", "choose");
    await expect(ask).toContainText("Which bridge fits?");
    await expect(waiting(page)).toHaveCount(2);
    const side = await fits(page);
    if (turn % 2 === 1) {
      await child(page, side === "left" ? KEYS.right : KEYS.left);
      await expect(ask).toContainText(/Too (short|long)!/);
      await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 6000 });
      await expect(waiting(page)).toHaveCount(2); // it came back
    }
    await child(page, KEYS[side]);
    await expect(scene(page)).toHaveAttribute("data-phase", "why");
    await expect(ask).toContainText("Just right!");
    await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(1, {
      timeout: 2000,
    });
    if (turn === 1) {
      // Let the first one cross all the way.
      await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 12_000 });
    }
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "done");
    await expect(ask).toContainText("?");
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("three bridges: Space picks the middle one, and a click picks too", async ({ page }) => {
  await page.goto("/#/play/bridge");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "2");
  await expect(waiting(page)).toHaveCount(3);
  const side = await fits(page);
  if (side === "middle") {
    await child(page, "Space");
  } else {
    await child(page, "Space"); // the middle one does not fit
    await expect(page.locator(".prompt-ask")).toContainText(/Too (short|long)!/);
    await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout: 6000 });
    await page.locator('.bridge-plank[data-fit="right"]').click();
  }
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await expect(page.locator(".prompt-ask")).toContainText("too long? And too short?");
});

test("two gaps, with mashing and going back", async ({ page }) => {
  await page.goto("/#/play/bridge");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "3");

  // Mashing both sides at once picks only one bridge.
  await page.waitForTimeout(450);
  await page.keyboard.down("KeyA");
  await page.keyboard.down("KeyL");
  await page.keyboard.down("KeyS");
  await page.keyboard.up("KeyA");
  await page.keyboard.up("KeyL");
  await page.keyboard.up("KeyS");
  await expect(page.locator('.bridge-plank[data-at="moving"]')).toHaveCount(1);

  // The adult puts the right bridges in, without waiting for anyone to cross.
  if ((await scene(page).getAttribute("data-phase")) === "choose") {
    await page.keyboard.press("ArrowRight");
  }
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await expect(page.locator(".prompt-ask")).toContainText("One more gap");
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "done");
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(2);

  // Back, one step at a time, to the start of this turn.
  for (const phase of ["why", "choose", "why", "choose"]) {
    await page.keyboard.press("ArrowLeft");
    await expect(scene(page)).toHaveAttribute("data-phase", phase);
  }
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(0);
  await expect(waiting(page)).toHaveCount(2);
});
