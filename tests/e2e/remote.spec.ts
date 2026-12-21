import { type Browser, expect, type Page, test } from "@playwright/test";

// One server has one TV, so these tests take turns.
test.describe.configure({ mode: "serial" });

const PHONE = { width: 390, height: 844 };

async function open(
  browser: Browser,
  path: string,
  phone?: { width: number; height: number },
): Promise<Page> {
  const context = await browser.newContext(phone ? { viewport: phone, hasTouch: true } : {});
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("close", () => expect(errors).toEqual([]));
  await page.goto(path);
  return page;
}

/** A TV showing its code, and a phone paired by typing it. */
async function pair(
  browser: Browser,
  { start = true, viewport = PHONE } = {},
): Promise<{ tv: Page; phone: Page }> {
  const tv = await open(browser, "/#/tv");
  const code = (await tv.locator(".tv-code").textContent()) ?? "";
  expect(code).toMatch(/^\d{4}$/);
  const phone = await open(browser, "/#/remote", viewport);
  await phone.getByLabel("Code").fill(code);
  await phone.getByRole("button", { name: "Pair" }).click();
  await expect(phone.locator(".phone-status")).toHaveText("TV connected");
  await expect(tv.locator(".tv-phones")).toHaveText("1 phone connected");
  if (start) await tv.getByRole("button", { name: "Press OK to start" }).click();
  return { tv, phone };
}

test("a phone pairs with the TV and plays a round of Where's Bunny?", async ({ browser }) => {
  const { tv, phone } = await pair(browser);
  await phone.getByRole("button", { name: "Where's Bunny?" }).click();
  const scene = tv.locator(".bunny-scene");
  await expect(scene).toHaveAttribute("data-phase", "seek");
  // The phone shows the adult's clue, as the TV does.
  await expect(phone.locator(".phone-ask")).toHaveText(
    (await tv.locator(".prompt-ask").textContent()) ?? "",
  );

  // The child's row names the places, left to right, and the level and round show.
  await expect(phone.locator(".phone-child [data-pick]")).toHaveCount(2);
  await expect(phone.locator('[data-stepper="level"]')).toContainText("1 · Bunny peeks");
  await expect(phone.locator('[data-stepper="round"]')).toContainText("1 of");

  // The child taps the wrong place first.
  const side = (await scene.getAttribute("data-bunny")) as "left" | "right";
  await phone.locator(`[data-pick="${side === "left" ? 1 : 0}"]`).click();
  await expect(tv.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
  await expect(phone.locator(".phone-ask")).toContainText("Who is that?");
  await expect(scene).toHaveAttribute("data-busy", "false");

  // Then the place he points at.
  await phone.locator(`[data-pick="${side === "left" ? 0 : 1}"]`).click();
  await expect(scene).toHaveAttribute("data-phase", "found");
  await expect(phone.locator(".phone-ask")).toContainText("Peekaboo!");
  // Nothing to pick now: the child's row is plain again.
  await expect(phone.locator(".phone-child [data-pick]")).toHaveCount(0);
  await expect(phone.locator(".phone-child button")).toHaveCount(3);

  // Harder, from the Level stepper.
  await phone.getByRole("button", { name: "Harder" }).click();
  await expect(phone.locator('[data-stepper="level"]')).toContainText("2 ·");

  // The game's own option, and a setting, from the folded-away settings.
  await phone.locator(".phone-settings summary").click();
  await phone.getByLabel("Where Bunny hides").selectOption("garden");
  await phone.getByRole("button", { name: "Find Bunny →" }).click();
  await expect(scene).toHaveAttribute("data-room", "garden");
  await phone.getByLabel("Hide the prompt on the TV").check();
  await expect(tv.locator(".prompt")).toBeHidden();
  await phone.getByLabel("Hide the prompt on the TV").uncheck();
  await expect(tv.locator(".prompt")).toBeVisible();

  // Back to the games: the first tap only asks.
  await phone.getByRole("button", { name: "Games" }).click();
  await expect(phone.getByRole("button", { name: "Leave?" })).toBeVisible();
  await expect(tv).toHaveURL(/#\/play\/bunny$/);
  await phone.getByRole("button", { name: "Leave?" }).click();
  await expect(tv.getByRole("link", { name: "Where's Bunny?" })).toBeVisible();
  await tv.close();
  await phone.close();
});

test("a phone with the wrong code can do nothing", async ({ browser }) => {
  const tv = await open(browser, "/#/tv");
  const code = (await tv.locator(".tv-code").textContent()) ?? "";
  const wrong = String((Number(code) + 1) % 10_000).padStart(4, "0");
  const phone = await open(browser, "/#/remote", PHONE);
  await phone.getByLabel("Code").fill(wrong);
  await phone.getByRole("button", { name: "Pair" }).click();
  await expect(phone.locator(".phone-pair")).toContainText("not the code");
  await expect(phone.locator(".phone-pad")).toBeHidden();
  await tv.close();
  await phone.close();
});

test("a second TV takes over, and the first can take it back", async ({ browser }) => {
  const { tv, phone } = await pair(browser);
  const other = await open(browser, "/#/tv");
  await expect(tv.getByText("The games are on another screen now.")).toBeVisible();
  await expect(phone.locator(".phone-status")).toHaveText("TV connected");
  await other.close();
  await tv.getByRole("button", { name: "Play here" }).click();
  await expect(tv.getByText("The games are on another screen now.")).toBeHidden();
  // The phone is still paired, so it plays on at once.
  await phone.getByRole("button", { name: "Take Off!" }).click();
  await expect(tv).toHaveURL(/#\/play\/takeoff$/);
  // A one-key game: one big button for the child, and only a next round.
  await expect(phone.locator(".phone-child button")).toHaveText(["Answer the call"]);
  await phone.locator(".phone-child button").click();
  await expect(phone.locator('[data-stepper="round"] [data-action="skip"]')).toBeVisible();
  await expect(phone.locator('[data-stepper="round"] [data-action="skip-back"]')).toHaveCount(0);
  await tv.close();
  await phone.close();
});

test("the phone's buttons stay in place through a whole round", async ({ browser }) => {
  // A small phone, where a long title would wrap.
  const { tv, phone } = await pair(browser, {
    start: false,
    viewport: { width: 320, height: 568 },
  });
  await phone.getByRole("button", { name: "Where's Bunny?" }).click();
  const scene = tv.locator(".bunny-scene");
  await expect(scene).toHaveAttribute("data-phase", "seek");
  await expect(phone.locator(".phone-child [data-pick]")).toHaveCount(2);
  await expect(phone.locator(".phone-warn")).toBeVisible();

  // The adult's buttons, and the child's row as a whole, whatever is in it.
  const buttons = phone.locator(
    ".phone-main button, .phone-bar button, .phone-stepper button, .phone-child",
  );
  const places = (which = buttons) =>
    which.evaluateAll((all) =>
      all.map((each) => {
        const box = each.getBoundingClientRect();
        const name = each.matches("button") ? each.textContent : "child row";
        return [name, box.x, box.y, box.width, box.height];
      }),
    );
  const before = await places();
  expect(before.length).toBeGreaterThan(7);
  const title = phone.locator(".phone-bar h2");
  // One line at most, cut short with "…" when it does not fit.
  expect(await title.evaluate((each) => getComputedStyle(each).whiteSpace)).toBe("nowrap");
  expect((await title.boundingBox())?.height).toBeLessThan(40);

  // A press on the TV starts it, so the reminder goes.
  await tv.keyboard.press("Shift");
  await expect(phone.locator(".phone-warn")).toBeHidden();
  expect(await places()).toEqual(before);

  // A wrong place, then the right one: the prompt changes and the picks go.
  const side = (await scene.getAttribute("data-bunny")) as "left" | "right";
  await phone.locator(`[data-pick="${side === "left" ? 1 : 0}"]`).click();
  await expect(phone.locator(".phone-ask")).toContainText("Who is that?");
  expect(await places()).toEqual(before);
  await expect(scene).toHaveAttribute("data-busy", "false");
  await phone.locator(`[data-pick="${side === "left" ? 0 : 1}"]`).click();
  await expect(scene).toHaveAttribute("data-phase", "found");
  await expect(phone.locator(".phone-child [data-pick]")).toHaveCount(0);
  expect(await places()).toEqual(before);

  // The settings open in the middle, which scrolls; the bar and the dock stay.
  const docked = phone.locator(".phone-main button, .phone-bar button, .phone-child");
  const dockedBefore = await places(docked);
  await phone.locator(".phone-settings summary").click();
  await phone.getByLabel("Hide the prompt on the TV").scrollIntoViewIfNeeded();
  expect(await places(docked)).toEqual(dockedBefore);
  await tv.close();
  await phone.close();
});
