import { type Browser, expect, type Page, test } from "@playwright/test";

// One server has one TV, so these tests take turns.
test.describe.configure({ mode: "serial" });

async function open(browser: Browser, path: string, phone = false): Promise<Page> {
  const context = await browser.newContext(
    phone ? { viewport: { width: 390, height: 844 }, hasTouch: true } : {},
  );
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("close", () => expect(errors).toEqual([]));
  await page.goto(path);
  return page;
}

/** A TV showing its code, and a phone paired by typing it. */
async function pair(browser: Browser): Promise<{ tv: Page; phone: Page }> {
  const tv = await open(browser, "/#/tv");
  const code = (await tv.locator(".tv-code").textContent()) ?? "";
  expect(code).toMatch(/^\d{4}$/);
  const phone = await open(browser, "/#/remote", true);
  await phone.getByLabel("Code").fill(code);
  await phone.getByRole("button", { name: "Pair" }).click();
  await expect(phone.locator(".phone-status")).toHaveText("TV connected");
  await expect(tv.locator(".tv-phones")).toHaveText("1 phone connected");
  await tv.getByRole("button", { name: "Press OK to start" }).click();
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

  // The child's key on the phone looks in the wrong place first.
  const side = (await scene.getAttribute("data-bunny")) as "left" | "right";
  await phone.getByRole("button", { name: side === "left" ? "Right ▶" : "◀ Left" }).click();
  await expect(tv.locator('.bunny-place[data-open="true"]')).toHaveCount(1);
  await expect(phone.locator(".phone-ask")).toContainText("Who is that?");
  await expect(scene).toHaveAttribute("data-busy", "false");

  // Then the adult taps the place he points at.
  await phone.locator(`[data-pick="${side === "left" ? 0 : 1}"]`).click();
  await expect(scene).toHaveAttribute("data-phase", "found");
  await expect(phone.locator(".phone-ask")).toContainText("Peekaboo!");

  // The game's own option, and a setting, from the phone.
  await phone.getByLabel("Where Bunny hides").selectOption("garden");
  await phone.getByRole("button", { name: "Find Bunny →" }).click();
  await expect(scene).toHaveAttribute("data-room", "garden");
  await phone.locator(".phone-settings summary").click();
  await phone.getByLabel("Hide the prompt on the TV").check();
  await expect(tv.locator(".prompt")).toBeHidden();
  await phone.getByLabel("Hide the prompt on the TV").uncheck();
  await expect(tv.locator(".prompt")).toBeVisible();

  // Back to the games.
  await phone.getByRole("button", { name: "Games" }).click();
  await expect(tv.getByRole("link", { name: "Where's Bunny?" })).toBeVisible();
  await tv.close();
  await phone.close();
});

test("a phone with the wrong code can do nothing", async ({ browser }) => {
  const tv = await open(browser, "/#/tv");
  const code = (await tv.locator(".tv-code").textContent()) ?? "";
  const wrong = String((Number(code) + 1) % 10_000).padStart(4, "0");
  const phone = await open(browser, "/#/remote", true);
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
  await tv.close();
  await phone.close();
});
