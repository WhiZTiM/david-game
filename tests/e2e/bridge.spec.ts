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

/** Starts the game on one stage, as if the adult chose it in the menu before. */
async function onStage(page: Page, stage: string): Promise<void> {
  await page.addInitScript((value) => {
    localStorage.setItem("game-options", JSON.stringify({ bridge: { stage: value } }));
  }, stage);
  await page.goto("/#/play/bridge");
  await expect(scene(page)).toHaveAttribute("data-stage", stage === "all" ? "sunny" : stage);
}

/** Waits until nothing moves. */
async function settled(page: Page, timeout = 6000): Promise<void> {
  await expect(scene(page)).toHaveAttribute("data-busy", "false", { timeout });
}

/** The child fixes the bridge: hammer, screw, nut, one press each. */
async function fixIt(page: Page): Promise<void> {
  await expect(scene(page)).toHaveAttribute("data-phase", "fix");
  await expect(page.locator(".prompt-ask")).toContainText("Bang it with the hammer");
  for (const [done, key] of [
    [1, "KeyA"],
    [2, "Space"],
    [3, "KeyL"],
  ] as const) {
    await settled(page);
    await expect(page.locator('.bridge-tool[data-at="next"]')).toHaveCount(1);
    await child(page, key);
    await expect(scene(page)).toHaveAttribute("data-fixed", String(done));
  }
}

/** The ways to go over are offered; the child's key picks one. */
async function goOver(page: Page, key: string): Promise<void> {
  await expect(scene(page)).toHaveAttribute("data-phase", "how");
  await settled(page);
  await expect(page.locator(".bridge-way")).toHaveCount(3);
  await child(page, key);
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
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
    await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(1, {
      timeout: 2000,
    });
    // Every stage in turn: sunny, rain, night, then a bridge to fix.
    await expect(scene(page)).toHaveAttribute(
      "data-stage",
      ["sunny", "rain", "night", "fix", "sunny", "rain"][turn - 1] as string,
    );
    if (turn === 4) await fixIt(page);
    await expect(scene(page)).toHaveAttribute("data-phase", "how");
    await expect(ask).toContainText(/walk, run or march\?|go slowly, go fast, or honk/);
    if (turn === 1 || turn === 4) {
      // The child picks how; let it cross all the way.
      await goOver(page, KEYS.left);
      await settled(page, 12_000);
    } else {
      await page.keyboard.press("ArrowRight"); // just go
    }
    await expect(scene(page)).toHaveAttribute("data-phase", "why");
    await expect(ask).toContainText("Just right!");
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "done");
    await expect(ask).toContainText("?");
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [way, key] of [
  ["walk", KEYS.left],
  ["run", KEYS.middle],
  ["march", KEYS.right],
] as const) {
  test(`the child picks ${way}, and over it goes`, async ({ page }) => {
    test.setTimeout(30_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await onStage(page, "sunny");
    await expect(scene(page)).toHaveAttribute("data-phase", "choose");
    await child(page, KEYS[await fits(page)]);
    await goOver(page, key);
    await expect(scene(page)).toHaveAttribute("data-way", way);
    await expect(page.locator(".bridge-crosser")).toHaveCount(1);
    await settled(page, 12_000);
    await expect(page.locator(".prompt-ask")).toContainText("Just right!");
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", "done");
    expect(errors).toEqual([]);
  });
}

test("fix it: hammer, screw and nut, then over it goes", async ({ page }) => {
  test.setTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await onStage(page, "fix");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await child(page, KEYS[await fits(page)]);
  await fixIt(page);
  await expect(page.locator(".prompt-ask")).toContainText("Fixed!");
  await expect(page.locator(".bridge-bolt")).toHaveCount(2);
  await goOver(page, KEYS.right);
  await settled(page, 12_000);
  // Back: before the crossing, then a wobbly bridge again, then no bridge.
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "how");
  await page.keyboard.press("ArrowLeft");
  await expect(scene(page)).toHaveAttribute("data-phase", "fix");
  await expect(scene(page)).toHaveAttribute("data-fixed", "0");
  // → fixes it at once, then just goes.
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "how");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  expect(errors).toEqual([]);
});

test("rain and night draw their weather", async ({ page }) => {
  await onStage(page, "rain");
  await expect(page.locator(".bridge-raindrop").first()).toBeAttached();
  await expect(page.locator(".bridge-puddle")).toHaveCount(2);
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator(".bridge-puddle")).toHaveCount(2);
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
  // A click picks how to go over too.
  await expect(scene(page)).toHaveAttribute("data-phase", "how");
  await settled(page);
  await page.locator('.bridge-way[data-way="run"]').click();
  await expect(scene(page)).toHaveAttribute("data-way", "run");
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
  await expect(scene(page)).toHaveAttribute("data-phase", "how");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "why");
  await page.keyboard.press("ArrowRight");
  await expect(scene(page)).toHaveAttribute("data-phase", "choose");
  await expect(page.locator(".prompt-ask")).toContainText("One more gap");
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(1);
  for (const phase of ["how", "why", "done"]) {
    await page.keyboard.press("ArrowRight");
    await expect(scene(page)).toHaveAttribute("data-phase", phase);
  }
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(2);

  // Back, one step at a time, to the start of this turn.
  for (const phase of ["why", "how", "choose", "why", "how", "choose"]) {
    await page.keyboard.press("ArrowLeft");
    await expect(scene(page)).toHaveAttribute("data-phase", phase);
  }
  await expect(page.locator('.bridge-plank[data-at="built"]')).toHaveCount(0);
  await expect(waiting(page)).toHaveCount(2);
});
