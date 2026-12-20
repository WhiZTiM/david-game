import { expect, test } from "@playwright/test";

test("plays a full round by keyboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Who's Behind the Door?" }).click();
  const scene = page.locator(".door-scene");

  for (let turn = 0; turn < 3; turn++) {
    await expect(scene).toHaveAttribute("data-state", "closed");
    await page.keyboard.press("Space", { delay: 450 });
    await expect(scene).toHaveAttribute("data-state", "open");
    await page.keyboard.press("ArrowRight");
  }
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
