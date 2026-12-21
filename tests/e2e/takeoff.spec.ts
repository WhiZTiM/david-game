import { expect, type Page, test } from "@playwright/test";

const vehicle = (page: Page) => page.locator(".takeoff-vehicle");
const number = async (page: Page, name: string) =>
  Number(await vehicle(page).getAttribute(`data-${name}`));
/** The child's key, after the press gate's cooldown. */
async function child(page: Page, key = "Space"): Promise<void> {
  await page.waitForTimeout(450);
  await page.keyboard.press(key);
}
/** Picks a stage in the adult's menu. */
async function where(page: Page, stage: string): Promise<void> {
  await page.locator(".drawer-toggle").click();
  await page.getByLabel("Where").selectOption(stage);
  await page.keyboard.press("Escape");
  await expect(page.locator(".takeoff-scene")).toHaveAttribute("data-stage", stage);
}

test("plays a full round of cars by keyboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Take Off!" }).click();
  const ask = page.locator(".prompt-ask");
  await expect(ask).toHaveText("Cleared for take off!"); // the game is ready for keys
  await where(page, "day"); // not every stage in turn
  await page.keyboard.press("ArrowDown"); // the easiest level: a car
  for (let car = 1; car <= 10; car++) {
    await expect(page.locator(".prompt-labels")).toContainText(`Car ${car} of 10`);
    await expect(ask).toHaveText("Ready…");
    await page.keyboard.press("ArrowRight");
    await expect(ask).toHaveText("Steady…");
    await page.keyboard.press("ArrowRight");
    await expect(ask).toHaveText("Go!");
    await child(page);
    await expect.poll(() => number(page, "x")).toBeGreaterThan(500);
    await page.keyboard.press("ArrowRight"); // next car
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a plane takes off on the child's calls, and an early press only wobbles", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.addInitScript(() => {
    // Count the audio contexts made, to see the jet sound start.
    const Real = window.AudioContext;
    (window as unknown as { jets: number }).jets = 0;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        (window as unknown as { jets: number }).jets += 1;
      }
    };
  });
  await page.goto("/#/play/takeoff");
  const ask = page.locator(".prompt-ask");
  await expect(ask).toHaveText("Cleared for take off!");

  await child(page); // too early: a wobble, and the call stays
  await expect(ask).toHaveText("Cleared for take off!");
  expect(await number(page, "x")).toBe(330);

  await page.keyboard.press("ArrowRight");
  // The engines start and the made-up jet sound plays.
  await expect.poll(() => number(page, "thrust")).toBeGreaterThan(0.3);
  expect(await page.evaluate(() => (window as unknown as { jets: number }).jets)).toBe(1);
  await page.keyboard.press("ArrowRight");
  await expect(ask).toHaveText("Rotate!");
  expect(await number(page, "altitude")).toBe(0);
  await child(page);
  await expect.poll(() => number(page, "pitch")).toBeGreaterThan(5);
  await expect.poll(() => number(page, "altitude"), { timeout: 8000 }).toBeGreaterThan(100);

  await page.keyboard.press("ArrowRight");
  await expect(ask).toHaveText("Gear up!");
  const gear = vehicle(page).locator('[data-part="gear"]');
  const down = (await gear.boundingBox())?.height ?? 0;
  await child(page);
  // Slowly, so the child can watch it fold.
  await page.waitForTimeout(1000);
  expect((await gear.boundingBox())?.height ?? 0).toBeGreaterThan(down / 3);
  await expect.poll(async () => (await gear.boundingBox())?.height ?? 0).toBeLessThan(down / 3);

  // It flies away slowly, getting smaller.
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => number(page, "scale"), { timeout: 8000 }).toBeLessThan(0.8);
  await expect(ask).toHaveText("Again?", { timeout: 20000 });
  await expect(page.locator(".takeoff-scene")).toHaveAttribute("data-state", "finished");
});

test("on the hardest level the plane comes back round and lands", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/#/play/takeoff");
  await expect(page.locator(".prompt-ask")).toHaveText("Cleared for take off!");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".prompt-labels")).toContainText("Take off and land");
  for (const [who, call] of [
    ["adult", "Cleared for take off!"],
    ["adult", "V1!"],
    ["child", "Rotate!"],
    ["adult", "Positive rate!"],
    ["child", "Gear up!"],
    ["adult", "Runway ahead!"],
    ["child", "Gear down!"],
  ] as const) {
    await expect(page.locator(".prompt-ask")).toHaveText(call);
    if (who === "adult") await page.keyboard.press("ArrowRight");
    else await child(page);
    await page.waitForTimeout(1500);
  }
  await expect(page.locator(".prompt-ask")).toHaveText("Touchdown!");
  // Back in the picture, coming in low.
  await expect.poll(() => number(page, "x"), { timeout: 25000 }).toBe(330);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".prompt-ask")).toHaveText("Again?", { timeout: 15000 });
  expect(await number(page, "altitude")).toBe(0);
});

test("the car gets its wheel back, then goes", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#/play/takeoff");
  const ask = page.locator(".prompt-ask");
  await expect(ask).toHaveText("Cleared for take off!");
  await where(page, "wheel");
  await expect(page.locator(".prompt-labels")).toContainText("Car 1 of 10");
  const tool = (name: string) => page.locator(`.takeoff-tool[data-tool="${name}"]`);
  await expect(ask).toHaveText("Oh no! Here comes the wheel.");
  await child(page); // too early: only a wobble
  await expect(ask).toHaveText("Oh no! Here comes the wheel.");
  await page.keyboard.press("ArrowRight");
  await expect(tool("wheel")).toBeVisible();
  await expect(ask).toHaveText("Wheel on!");
  await child(page);
  await expect(tool("wheel")).toHaveCount(0); // on the car now
  await expect(ask).toHaveText("Now the screw.");
  await page.keyboard.press("ArrowRight");
  await expect(tool("screw")).toBeVisible();
  await expect(ask).toHaveText("Screw it!");
  await child(page);
  await expect(ask).toHaveText("And the hammer.");
  await page.keyboard.press("ArrowRight");
  await expect(tool("hammer")).toBeVisible();
  await expect(ask).toHaveText("Bang bang!");
  await child(page);
  await expect(page.locator(".takeoff-tool")).toHaveCount(0); // all fixed, tools away
  await expect(ask).toHaveText("Ready…");
  expect(await number(page, "x")).toBe(330);
  await page.keyboard.press("ArrowRight");
  await expect(ask).toHaveText("Steady…");
  await page.keyboard.press("ArrowRight");
  await expect(ask).toHaveText("Go!");
  await child(page);
  await expect.poll(() => number(page, "x")).toBeGreaterThan(500);
  await expect(ask).toHaveText("Again?");
  expect(errors).toEqual([]);
});

test("a night flight takes off past the moon, with the plane's lights blinking", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/#/play/takeoff");
  const ask = page.locator(".prompt-ask");
  await expect(ask).toHaveText("Cleared for take off!");
  await where(page, "night");
  await expect(page.locator(".takeoff-moon")).toBeVisible();
  await expect(page.locator(".takeoff-lamps")).toBeVisible();
  await expect(vehicle(page).locator(".takeoff-beacons")).toBeVisible();
  for (const [who, call] of [
    ["adult", "Cleared for take off!"],
    ["adult", "V1!"],
    ["child", "Rotate!"],
    ["adult", "Positive rate!"],
    ["child", "Gear up!"],
    ["adult", "Bye bye, plane!"],
  ] as const) {
    await expect(ask).toHaveText(call);
    if (who === "adult") await page.keyboard.press("ArrowRight");
    else await child(page);
    await page.waitForTimeout(1000);
  }
  await expect(ask).toHaveText("Again?", { timeout: 20000 });
  // Still night: the sun comes up only for a landing.
  await expect(page.locator(".takeoff-scene")).not.toHaveAttribute("data-sky", "sun");
});
