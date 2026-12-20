import { expect, type Page, test } from "@playwright/test";

const STOP_LINE = 612;

/** The front bumper of every car on the road. */
const fronts = (page: Page) =>
  page
    .locator(".traffic-car")
    .evaluateAll((cars) => cars.map((car) => Number((car as SVGElement).dataset.front)));

test("cars wait on red, go on green, and slow down and stop on yellow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Traffic Lights" }).click();
  const scene = page.locator(".traffic-scene");

  // Red at the start: the cars wait at the line.
  await expect(scene).toHaveAttribute("data-light", "red");
  await expect(page.locator(".prompt-ask")).toHaveText("Red! Stop!");
  await page.waitForTimeout(1000);
  for (const front of await fronts(page)) expect(front).toBeLessThanOrEqual(STOP_LINE);

  // Green: they drive over the line.
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-light", "green");
  await expect.poll(async () => Math.max(...(await fronts(page)))).toBeGreaterThan(STOP_LINE + 50);

  // Yellow, then red. Every car before the line ends up waiting behind it.
  await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-light", "yellow");
  await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-light", "red");
  // A car arrives at the line and stays there.
  const atLine = async () =>
    (await fronts(page)).find((front) => front > STOP_LINE - 4 && front <= STOP_LINE);
  await expect.poll(atLine, { timeout: 12000 }).toBeDefined();
  const waiting = await atLine();
  await page.waitForTimeout(800);
  expect(await fronts(page)).toContain(waiting);
  expect(errors).toEqual([]);
});

test("the adult can let the lights change by themselves", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-light", "red");
  await page.getByRole("button", { name: "☰ Menu" }).click();
  await page.getByLabel("Change by themselves").check();
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(page.locator(".prompt-labels")).toContainText("Lights change by themselves");
  await expect(scene).toHaveAttribute("data-light", "green", { timeout: 9000 });
});

test("arrow keys step the light, and up makes the road busier", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-light", "red");
  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-light", "green");
  await page.keyboard.press("ArrowLeft");
  await expect(scene).toHaveAttribute("data-light", "red");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".prompt-labels")).toContainText("Busy road");
});

test("clicking a car honks it, and leaves the light alone", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-light", "red");
  await page.evaluate(() => {
    (window as unknown as { played: string[] }).played = [];
    HTMLMediaElement.prototype.play = function () {
      (window as unknown as { played: string[] }).played.push(this.src);
      return Promise.resolve();
    };
  });
  await page.locator(".traffic-car").first().click();
  await expect(scene).toHaveAttribute("data-light", "red");
  const played = await page.evaluate(() => (window as unknown as { played: string[] }).played);
  expect(played.some((src) => /honk-/.test(src))).toBe(true);
});

test("a honk and the green light's sound play over each other", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-light", "red");
  await page.evaluate(() => {
    const log = { played: [] as string[], paused: [] as string[] };
    (window as unknown as { log: typeof log }).log = log;
    // Clips "play" until paused, so a sound cut off by another shows up as paused.
    HTMLMediaElement.prototype.play = function () {
      log.played.push(this.src);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      log.paused.push(this.src);
    };
  });
  await page.locator(".traffic-car").first().click();
  await page.keyboard.press("Space"); // red to green
  await expect(scene).toHaveAttribute("data-light", "green");
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { log: { played: string[] } }).log.played),
    )
    .toContainEqual(expect.stringMatching(/car-go/));
  const { paused } = await page.evaluate(
    () => (window as unknown as { log: { paused: string[] } }).log,
  );
  expect(paused.filter((src) => /honk-/.test(src))).toEqual([]);
});

test("cars waiting at red idle their engines", async ({ page }) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { looped: string[] }).looped = log;
    HTMLMediaElement.prototype.play = function () {
      if (this.loop) log.push(this.src);
      return Promise.resolve();
    };
  });
  await page.goto("/#/play/traffic");
  await expect(page.locator(".traffic-scene")).toHaveAttribute("data-light", "red");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { looped: string[] }).looped))
    .toContainEqual(expect.stringMatching(/engine-idle/));
});
