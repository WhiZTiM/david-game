import { expect, test } from "@playwright/test";
import { TURNS, visitors } from "../../src/games/door/content";
import { nightVisitors, seaVisitors } from "../../src/games/door/stages";

test("plays a full round by keyboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Who's Behind the Door?" }).click();
  const scene = page.locator(".door-scene");

  // Play the first door fully, then skip through the rest of the round.
  await expect(scene).toHaveAttribute("data-state", "closed");
  await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-state", "open");
  // Answer each question, then move on, until the next door closes.
  while ((await scene.getAttribute("data-state")) === "open") {
    await page.keyboard.press("Space", { delay: 450 });
    await page.keyboard.press("ArrowRight");
  }
  const seen = new Set<string | null>();
  for (let turn = 1; turn < TURNS; turn++) {
    await expect(scene).toHaveAttribute("data-state", "closed");
    seen.add(await scene.locator(".door-visitor title").textContent());
    await page.keyboard.press("Shift+ArrowRight");
  }
  expect(seen.size).toBe(TURNS - 1); // no visitor twice in a round
  await expect(scene).toHaveAttribute("data-state", "done");
  await expect(page.getByText("All done!")).toBeVisible();

  await page.keyboard.press("ArrowRight"); // one more
  await expect(scene).toHaveAttribute("data-state", "closed");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Let's play" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mashing and holding keys never skips ahead", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await expect(scene).toHaveAttribute("data-state", "closed");
  const visitor = await scene.locator(".door-visitor title").textContent();

  for (const key of "asdfjkl") await page.keyboard.down(key);
  for (let i = 0; i < 20; i++) await page.keyboard.down("a"); // auto-repeat
  for (const key of "asdfjkl") await page.keyboard.up(key);
  for (let i = 0; i < 10; i++) await page.keyboard.press("Space");

  await expect(scene).toHaveAttribute("data-state", "open");
  await expect(scene.locator(".door-visitor title")).toHaveText(visitor ?? "");
});

test("levels change the clue, within limits", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await expect(scene).toHaveAttribute("data-level", "1");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
  await expect(scene).toHaveAttribute("data-level", "3");
  await page.keyboard.press("ArrowDown");
  await expect(scene).toHaveAttribute("data-level", "2");
});

test("remembers the name and language", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Who is playing?").fill("Sam");
  await page.keyboard.press("Tab");
  await page.getByLabel("Language").selectOption("nl");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Let's play, Sam!" })).toBeVisible();
  await page.getByRole("link", { name: "Who's Behind the Door?" }).click();
  await expect(page.getByText("Wie zou het zijn?")).toBeVisible();
});

for (const voice of [false, true]) {
  test(`speaks only when spoken words are ${voice ? "on" : "off"}`, async ({ page }) => {
    await page.addInitScript(() => {
      const spoken: string[] = [];
      Object.assign(window, { spoken });
      window.speechSynthesis.speak = (utterance) => {
        spoken.push(utterance.text);
      };
    });
    await page.goto("/");
    if (voice) await page.getByLabel("Spoken words").check();
    await expect(page.getByLabel("Spoken words")).toBeChecked({ checked: voice });
    await page.getByRole("link", { name: "Who's Behind the Door?" }).click();
    await expect(page.locator(".door-scene")).toHaveAttribute("data-state", "closed");
    await page.keyboard.press("Space");
    await expect(page.locator(".door-scene")).toHaveAttribute("data-state", "open");
    const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
    if (voice) await expect.poll(spoken).toContain("Hello!");
    else expect(await spoken()).toEqual([]);
  });
}

test("shows the riddle to the adult on the hardest level", async ({ page }) => {
  await page.goto("/#/play/door");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  const title = await page.locator(".door-visitor title").textContent();
  const clue = visitors.find((visitor) => visitor.icon.endsWith(`/${title}`))?.clue.en;
  await expect(page.locator(".prompt-ask")).toHaveText(clue ?? "missing clue");
});

test("a press acts out the answer to the question", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await page.keyboard.press("Space", { delay: 450 });
  await expect(scene).toHaveAttribute("data-question", "0");
  const running = () =>
    page.evaluate(
      () =>
        document
          .querySelector(".door-visitor svg")
          ?.getAnimations({ subtree: true })
          .filter((animation) => animation.playState === "running").length ?? 0,
    );
  const before = await page.locator(".prompt-ask").textContent();
  await page.waitForTimeout(1000); // let the door finish opening
  await page.keyboard.press("Space");
  await expect.poll(running).toBeGreaterThan(0);
  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-question", "1");
  await expect(page.locator(".prompt-ask")).not.toHaveText(before ?? "");
});

test("settings change mid-game without restarting it", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-state", "open");
  const visitor = await scene.locator(".door-visitor title").textContent();

  await page.getByRole("button", { name: "☰ Menu" }).click();
  await page.getByLabel("Language").selectOption("nl");
  await page.getByLabel("Spoken words").check();
  await page.keyboard.press("Space"); // the child's key must not untick the box
  await expect(page.getByLabel("Spoken words")).toBeChecked();
  await expect(page.locator(".prompt-labels")).toContainText("Spatie: antwoord");
  await expect(scene.locator(".door-visitor title")).toHaveText(visitor ?? "");

  await page.reload();
  await page.getByRole("button", { name: "☰ Menu" }).click();
  await expect(page.getByLabel("Spoken words")).toBeChecked();
});

test("the adult can click the door and the visitor", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await scene.locator(".door-panel").click();
  await expect(scene).toHaveAttribute("data-state", "open");
  await page.waitForTimeout(1000); // let the door finish opening
  await scene.locator(".door-visitor").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelector(".door-visitor svg")?.getAnimations({ subtree: true }).length ?? 0,
      ),
    )
    .toBeGreaterThan(0);
});

test("back is the exact reverse of next", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  const title = () => scene.locator(".door-visitor title").textContent();
  const ask = () => page.locator(".prompt-ask").textContent();
  await expect(scene).toHaveAttribute("data-state", "closed");
  const first = await title();

  await page.keyboard.press("Space");
  const firstQuestion = await ask();
  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-question", "1");
  await page.keyboard.press("ArrowLeft");
  await expect(scene).toHaveAttribute("data-question", "0");
  expect(await ask()).toBe(firstQuestion);
  await page.keyboard.press("ArrowLeft");
  await expect(scene).toHaveAttribute("data-state", "closed");
  expect(await title()).toBe(first);

  // Through to the next door, then back to the first visitor's last question.
  await page.waitForTimeout(450); // presses closer together count as mashing
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-state", "open");
  while ((await scene.getAttribute("data-state")) === "open")
    await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-state", "closed");
  expect(await title()).not.toBe(first);
  await page.keyboard.press("ArrowLeft");
  await expect(scene).toHaveAttribute("data-state", "open");
  expect(await title()).toBe(first);
  expect(Number(await scene.getAttribute("data-question"))).toBeGreaterThan(0);

  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft"); // at the very start, nothing more happens
  await expect(scene).toHaveAttribute("data-state", "closed");
  expect(await title()).toBe(first);
});

test("→ opens a closed door, and Shift skips whole doors", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  const title = () => scene.locator(".door-visitor title").textContent();
  await expect(scene).toHaveAttribute("data-state", "closed");
  const first = await title();

  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-state", "open");
  await expect(scene).toHaveAttribute("data-question", "0");

  await page.keyboard.press("Shift+ArrowRight");
  await expect(scene).toHaveAttribute("data-state", "closed");
  const second = await title();
  expect(second).not.toBe(first);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowLeft"); // restarts the open door
  await expect(scene).toHaveAttribute("data-state", "closed");
  expect(await title()).toBe(second);

  await page.keyboard.press("Shift+ArrowLeft"); // previous door, closed
  await expect(scene).toHaveAttribute("data-state", "closed");
  expect(await title()).toBe(first);
});

test("the menu drives the game and pauses the child's keys", async ({ page }) => {
  await page.goto("/#/play/door");
  const scene = page.locator(".door-scene");
  await expect(scene).toHaveAttribute("data-state", "closed");
  await page.getByRole("button", { name: "☰ Menu" }).click();
  const menu = page.getByRole("complementary", { name: "Menu" });
  await expect(menu).toBeInViewport();

  await page.keyboard.press("Space"); // paused while the menu is open
  await expect(scene).toHaveAttribute("data-state", "closed");

  await menu.getByRole("button", { name: "Next →" }).click();
  await expect(scene).toHaveAttribute("data-state", "open");
  await menu.getByRole("button", { name: "Harder" }).click();
  await menu.getByRole("button", { name: "Next door ⇥" }).click();
  await expect(scene).toHaveAttribute("data-state", "closed");
  await expect(scene).toHaveAttribute("data-level", "2");

  await page.keyboard.press("Escape"); // closes the menu, stays in the game
  await expect(menu).not.toBeInViewport();
  await expect(scene).toBeVisible();
  await page.keyboard.press("Space");
  await expect(scene).toHaveAttribute("data-state", "open");
});

test.describe("the airplane", () => {
  test.beforeEach(async ({ page }) => {
    // Make the airplane the first visitor, and keep its questions in order.
    const index = visitors.findIndex((visitor) => visitor.id === "airplane");
    await page.addInitScript((first) => {
      let calls = 0;
      Math.random = () => (calls++ === first ? 0 : 0.5);
    }, index);
    await page.goto("/#/play/door");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".door-scene")).toHaveAttribute("data-state", "open");
  });

  const answer = async (page: import("@playwright/test").Page, ask: RegExp) => {
    while (!ask.test((await page.locator(".prompt-ask").textContent()) ?? "")) {
      await page.keyboard.press("ArrowRight");
    }
    await page.waitForTimeout(450);
    await page.keyboard.press("Space");
  };

  test("gear up stays up", async ({ page }) => {
    await answer(page, /gear up/);
    await page.waitForTimeout(1500); // well after the fold has finished
    const height = await page
      .locator('.door-visitor [data-part="gear"]')
      .evaluate((gear) => gear.getBoundingClientRect().height);
    expect(height).toBeLessThan(5);

    await page.keyboard.press("ArrowRight"); // the next question puts it back
    const after = await page
      .locator('.door-visitor [data-part="gear"]')
      .evaluate((gear) => gear.getBoundingClientRect().height);
    expect(after).toBeGreaterThan(20);
  });

  test("takes off, shrinks and leaves the screen", async ({ page }) => {
    await answer(page, /rotate/);
    const plane = page.locator(".door-visitor svg");
    const start = await plane.boundingBox();
    await page.waitForTimeout(5800);
    const end = await plane.boundingBox();
    if (!start || !end) throw new Error("no plane");
    expect(end.width).toBeLessThan(start.width / 3);
    const viewport = page.viewportSize();
    expect(end.y + end.height < 0 || end.x > (viewport?.width ?? 0)).toBe(true);
  });
});

for (const [where, count] of [
  ["sea", seaVisitors.length],
  ["night", nightVisitors.length],
] as const) {
  test(`plays a round at the ${where} door by keyboard`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/#/play/door");
    const scene = page.locator(".door-scene");
    await page.locator(".drawer-toggle").click();
    await page.getByLabel("Which door").selectOption(where);
    await page.keyboard.press("Escape");
    await expect(scene).toHaveAttribute("data-stage", where);
    await expect(scene).toHaveAttribute("data-state", "closed");
    const first = await scene.locator(".door-visitor title").textContent();

    // The first door fully: open it, and act out every answer.
    await page.keyboard.press("Space", { delay: 450 });
    await expect(scene).toHaveAttribute("data-state", "open");
    let lit = false;
    while ((await scene.getAttribute("data-state")) === "open") {
      await page.keyboard.press("Space", { delay: 450 });
      if ((await scene.getAttribute("data-light")) === "on") lit = true;
      await page.keyboard.press("ArrowRight");
    }
    // At night, everyone but the moon has the light turned on.
    if (where === "night" && first !== "moon") expect(lit).toBe(true);

    const seen = new Set([first]);
    for (let turn = 1; turn < Math.min(TURNS, count); turn++) {
      await expect(scene).toHaveAttribute("data-state", "closed");
      await expect(scene).toHaveAttribute("data-stage", where);
      seen.add(await scene.locator(".door-visitor title").textContent());
      await page.keyboard.press("Shift+ArrowRight");
    }
    expect(seen.size).toBe(Math.min(TURNS, count)); // no visitor twice in a round
    await expect(scene).toHaveAttribute("data-state", "done");
    expect(errors).toEqual([]);
  });
}
