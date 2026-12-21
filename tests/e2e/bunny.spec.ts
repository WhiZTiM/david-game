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
    // Every stage in turn: Bunny, or a lost thing.
    await expect(ask(page)).toContainText("Can you see");
    await expect(page.locator(".bunny-place")).toHaveCount(2);
    const side = await bunnySide(page);
    await child(page, side === "left" ? KEYS.right : KEYS.left);
    await expect(ask(page)).toContainText("Who is that?");
    await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
    await expect(scene(page)).toHaveAttribute("data-busy", "false");
    await child(page, KEYS[side]);
    await expect(scene(page)).toHaveAttribute("data-phase", "found");
    await expect(ask(page)).toContainText("Peekaboo!");
    await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(2);
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Picks a stage in the menu, then plays a round by keyboard, wrong place first. */
async function playStage(
  page: Page,
  stage: string,
  turn: (found: string) => void | Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#/play/bunny");
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await page.locator(".drawer-toggle").click();
  await page.getByLabel("Where Bunny hides").selectOption(stage);
  await page.keyboard.press("Escape");
  await expect(scene(page)).toHaveAttribute("data-stage", stage);
  for (let i = 1; i <= 6; i++) {
    await expect(scene(page)).toHaveAttribute("data-phase", "seek");
    await expect(scene(page)).toHaveAttribute("data-stage", stage);
    await expect(page.locator(".bunny-place")).toHaveCount(2);
    const side = await bunnySide(page);
    await child(page, side === "left" ? KEYS.right : KEYS.left);
    await expect(ask(page)).toContainText("Who is that?");
    await expect(scene(page)).toHaveAttribute("data-busy", "false");
    await child(page, KEYS[side]);
    await expect(scene(page)).toHaveAttribute("data-phase", "found");
    await expect(page.locator('.bunny-place[data-open="true"]')).toHaveCount(2);
    await turn((await ask(page).textContent()) ?? "");
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByRole("heading", { name: "All done!" })).toBeVisible();
  expect(errors).toEqual([]);
}

test("plays a round on the stairs", async ({ page }) => {
  test.setTimeout(60_000);
  const hall = ["stairs", "door", "jacket", "shoe", "vacuum-cleaner", "box", "basket"];
  await playStage(page, "stairs", async (found) => {
    expect(found).toMatch(/^Peekaboo! Bunny was (in|on|under|behind) the /);
    for (const place of await page
      .locator(".bunny-place")
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.place))) {
      expect(hall).toContain(place);
    }
  });
});

test("plays a round of finding the keys, a new thing each time", async ({ page }) => {
  test.setTimeout(60_000);
  const lost: string[] = [];
  await playStage(page, "keys", async (found) => {
    const thing = (await scene(page).getAttribute("data-thing")) ?? "";
    lost.push(thing);
    // The thing's word is the star: it comes first.
    expect(found).toMatch(new RegExp(`^The ${thing}! Peekaboo! (It|They) (was|were) `));
    await expect(page.locator('.bunny-who[data-who="bunny"] title')).toHaveCount(1);
  });
  expect(new Set(lost)).toEqual(new Set(["keys", "phone", "remote", "glasses", "shoe", "sock"]));
});

test("the adult clicks where the child points, at three places", async ({ page }) => {
  await page.goto("/#/play/bunny");
  await expect(scene(page)).toHaveAttribute("data-phase", "seek");
  await page.keyboard.press("ArrowUp");
  await expect(scene(page)).toHaveAttribute("data-level", "2");
  await expect(page.locator(".bunny-place")).toHaveCount(3);
  await expect(ask(page)).toContainText(
    /(Bunny is|The [a-z]+ (is|are)) (in|under|behind|on) something/,
  );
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
