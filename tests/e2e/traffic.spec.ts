import { expect, type Page, test } from "@playwright/test";

const STOP_LINE = 612;

/** The front bumper of every car on the road. */
const fronts = (page: Page) =>
  page
    .locator(".traffic-car")
    .evaluateAll((cars) => cars.map((car) => Number((car as SVGElement).dataset.front)));

// The lights change by themselves at first. Tests that step them by hand turn that off,
// as an adult would.
test.beforeEach(async ({ page }, info) => {
  if (info.title.includes("by themselves")) return;
  await page.addInitScript(() =>
    localStorage.setItem("game-options", JSON.stringify({ traffic: { timed: false } })),
  );
});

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
  // A car comes to a stop right at the line, and stays there.
  await expect.poll(async () => fronts(page), { timeout: 12000 }).toContain(STOP_LINE);
  await page.waitForTimeout(800);
  expect(await fronts(page)).toContain(STOP_LINE);
  expect(errors).toEqual([]);
});

test("the lights change by themselves, until the adult turns it off", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-light", "red");
  await expect(page.locator(".prompt-labels")).toContainText("Lights change by themselves");
  await expect(scene).toHaveAttribute("data-light", "green", { timeout: 9000 });

  // Off, and it stays off next time in this browser.
  await page.getByRole("button", { name: "☰ Menu" }).click();
  await page.getByLabel("Change by themselves").uncheck();
  await page.reload();
  await expect(page.locator(".prompt-labels")).toContainText("Space: change the light");
  await page.getByRole("button", { name: "☰ Menu" }).click();
  await expect(page.getByLabel("Change by themselves")).not.toBeChecked();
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

/** Opens the game on one stage, with the lights changed by hand. */
async function openStage(page: Page, stage: string) {
  await page.addInitScript(
    (stage) =>
      localStorage.setItem("game-options", JSON.stringify({ traffic: { timed: false, stage } })),
    stage,
  );
  await page.goto("/#/play/traffic");
  await expect(page.locator(".traffic-scene")).toHaveAttribute("data-stage", stage);
}

test("people cross on red for cars, walking, running and marching", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openStage(page, "crossing");
  const scene = page.locator(".traffic-scene");
  const people = page.locator(".traffic-people");
  await expect(scene).toHaveAttribute("data-light", "red");

  /** Waits for them to cross on red, checking the cars wait behind the line meanwhile. */
  async function cross(gait: string, to: string) {
    await expect(people).toHaveAttribute("data-crossing", "true", { timeout: 10000 });
    await expect(scene).toHaveAttribute("data-walk", "true");
    await expect(people).toHaveAttribute("data-gait", gait);
    for (const front of await fronts(page)) {
      if (front <= STOP_LINE) continue;
      // Anything past the line is well beyond the crossing.
      expect(front).toBeGreaterThan(900);
    }
    await expect(people).toHaveAttribute("data-side", to, { timeout: 10000 });
    await expect(people).toHaveAttribute("data-crossing", "false");
  }

  // The cars have stopped at red: the walking man turns green and they walk over.
  await expect(people).toHaveAttribute("data-gait", "walk");
  await cross("walk", "far");
  await expect(scene).toHaveAttribute("data-walk", "false");

  // A click on them: they will run next time. The light stays red.
  await page.locator(".traffic-child").click();
  await expect(people).toHaveAttribute("data-gait", "run");
  await expect(scene).toHaveAttribute("data-light", "red");
  await expect(page.locator(".prompt-labels")).toContainText("Run");

  // Green for cars: the red man shows, and they wait.
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-light", "green");
  await page.waitForTimeout(1500);
  await expect(scene).toHaveAttribute("data-walk", "false");
  await expect(people).toHaveAttribute("data-crossing", "false");
  await expect(people).toHaveAttribute("data-side", "far");

  // Red again: they run back.
  await page.keyboard.press("Space", { delay: 450 });
  await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-light", "red");
  await cross("run", "near");

  // And march over on the next red.
  await page.locator(".traffic-child").click();
  await expect(people).toHaveAttribute("data-gait", "march");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-light", "red");
  await cross("march", "far");
  expect(errors).toEqual([]);
});

test("the rain and night stages show, and the adult picks them in the menu", async ({ page }) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  // Every stage in turn, starting on a sunny day at the crossroads, with nobody crossing.
  await expect(scene).toHaveAttribute("data-stage", "sunny");
  await expect(page.locator(".traffic-people")).toHaveAttribute("data-hidden", "");

  await page.getByRole("button", { name: "☰ Menu" }).click();
  await page.getByLabel("Where").selectOption("rain");
  await expect(scene).toHaveAttribute("data-stage", "rain");
  await expect(page.locator(".traffic-people")).toHaveAttribute("data-umbrella", "");
  await expect(page.locator(".traffic-umbrella")).toHaveCSS("opacity", "1");
  await expect(page.locator(".traffic-rain")).toHaveCSS("opacity", "1");
  expect(await page.locator(".traffic-rain line").count()).toBeGreaterThan(10);

  await page.getByLabel("Where").selectOption("night");
  await expect(scene).toHaveAttribute("data-stage", "night");
  await expect(page.locator(".traffic-moon")).toHaveCSS("opacity", "1");
  await expect(page.locator(".traffic-stars")).toHaveCSS("opacity", "1");
  await expect(page.locator(".traffic-beam").first()).toHaveCSS("opacity", "1");
  await expect(page.locator(".traffic-people")).not.toHaveAttribute("data-umbrella", "");

  // The choice is remembered for next time.
  const saved = await page.evaluate(() => localStorage.getItem("game-options") ?? "");
  expect(JSON.parse(saved).traffic.stage).toBe("night");
});

test("every stage in turn: after the light goes round twice, the crossing comes", async ({
  page,
}) => {
  await page.goto("/#/play/traffic");
  const scene = page.locator(".traffic-scene");
  await expect(scene).toHaveAttribute("data-stage", "sunny");
  // Green, yellow, red, green: still sunny. Then yellow: the crossing.
  for (let i = 0; i < 4; i++) await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-light", "green");
  await expect(scene).toHaveAttribute("data-stage", "sunny");
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-stage", "crossing");
  await expect(page.locator(".traffic-people")).not.toHaveAttribute("data-hidden", "");
});
