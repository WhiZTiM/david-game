import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changeLevel, clueFor, visitors } from "../../src/games/door/content";

describe.each(visitors)("$id", (visitor) => {
  it("has its picture and sound", () => {
    expect(existsSync(`src/assets/svg/${visitor.icon}.svg`)).toBe(true);
    expect(existsSync(`src/assets/audio/${visitor.id}.m4a`)).toBe(true);
  });

  it("does not give itself away in the clue", () => {
    expect(visitor.clue.en.toLowerCase()).not.toMatch(new RegExp(`\\b${visitor.id}\\b`));
  });
});

it("plays a sound first, and speaks a clue on the hardest level", () => {
  const cow = visitors[0];
  if (!cow) throw new Error("no visitors");
  expect(clueFor(cow, 1)).toEqual({ clip: "cow" });
  expect(clueFor(cow, 3)).toEqual({ say: cow.clue });
});

it("keeps levels between 1 and 3", () => {
  expect(changeLevel(1, -1)).toBe(1);
  expect(changeLevel(2, 1)).toBe(3);
  expect(changeLevel(3, 1)).toBe(3);
});
