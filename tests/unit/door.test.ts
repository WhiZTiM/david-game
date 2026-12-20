import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changeLevel, clueFor, peeks, visitors } from "../../src/games/door/content";

const svg = (name: string) => readFileSync(`src/assets/svg/${name}.svg`, "utf8");

it("has unique visitors", () => {
  expect(new Set(visitors.map((visitor) => visitor.id)).size).toBe(visitors.length);
});

describe.each(visitors)("$id", (visitor) => {
  it("has its picture, and its sound when it claims one", () => {
    expect(existsSync(`src/assets/svg/${visitor.icon}.svg`)).toBe(true);
    if (visitor.clip) expect(existsSync(`src/assets/audio/${visitor.clip}.m4a`)).toBe(true);
  });

  it("does not give itself away in the clue", () => {
    expect(visitor.clue.en.toLowerCase()).not.toMatch(new RegExp(`\\b${visitor.id}\\b`));
  });

  it("asks questions whose answers it can act out", () => {
    expect(visitor.questions.length).toBeGreaterThanOrEqual(2);
    const picture = svg(visitor.icon);
    for (const question of visitor.questions) {
      for (const motion of question.moves) {
        if (motion.part) expect(picture).toContain(`data-part="${motion.part}"`);
      }
      if (question.gift) expect(existsSync(`src/assets/svg/${question.gift}.svg`)).toBe(true);
      if (question.sound) expect(visitor.clip).toBeDefined();
    }
  });
});

it("plays a sound first, and speaks a clue on the hardest level", () => {
  const cow = visitors.find((visitor) => visitor.id === "cow");
  if (!cow) throw new Error("no cow");
  expect(clueFor(cow, 1)).toEqual([{ clip: "cow" }]);
  expect(clueFor(cow, 3)).toEqual([{ say: cow.clue }]);
});

it("peeks on level 2 only for visitors without a sound", () => {
  const silent = visitors.find((visitor) => !visitor.clip);
  const loud = visitors.find((visitor) => visitor.clip);
  if (!silent || !loud) throw new Error("need both kinds");
  expect(peeks(silent, 2)).toBe(true);
  expect(peeks(loud, 2)).toBe(false);
  expect(peeks(loud, 1)).toBe(true);
  expect(peeks(silent, 3)).toBe(false);
});

it("keeps levels between 1 and 3", () => {
  expect(changeLevel(1, -1)).toBe(1);
  expect(changeLevel(2, 1)).toBe(3);
  expect(changeLevel(3, 1)).toBe(3);
});
