import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  answerClip,
  changeLevel,
  clueFor,
  peeks,
  pickClip,
  visitors,
} from "../../src/games/door/content";

const svg = (name: string) => readFileSync(`src/assets/svg/${name}.svg`, "utf8");
const hasClip = (name: string) => existsSync(`src/assets/audio/${name}.m4a`);
const find = (id: string) => {
  const visitor = visitors.find((candidate) => candidate.id === id);
  if (!visitor) throw new Error(`no ${id}`);
  return visitor;
};

it("has unique visitors", () => {
  expect(new Set(visitors.map((visitor) => visitor.id)).size).toBe(visitors.length);
});

describe.each(visitors)("$id", (visitor) => {
  it("has its picture and every sound it names", () => {
    expect(existsSync(`src/assets/svg/${visitor.icon}.svg`)).toBe(true);
    for (const clip of visitor.clips ?? []) expect(hasClip(clip)).toBe(true);
  });

  it("does not give itself away in the clue", () => {
    expect(visitor.clue.en.toLowerCase()).not.toMatch(new RegExp(`\\b${visitor.id}\\b`));
  });

  it("asks in order when a question follows on from the last", () => {
    const keeps = visitor.questions.map((question) => question.keep === true);
    if (keeps.some(Boolean)) expect(visitor.inOrder).toBe(true);
    expect(keeps[0]).toBe(false);
  });

  it("asks questions whose answers it can act out", () => {
    expect(visitor.questions.length).toBeGreaterThanOrEqual(2);
    const picture = svg(visitor.icon);
    for (const question of visitor.questions) {
      for (const motion of question.moves) {
        if (motion.part) expect(picture).toContain(`data-part="${motion.part}"`);
      }
      if (question.gift) expect(existsSync(`src/assets/svg/${question.gift}.svg`)).toBe(true);
      if (question.sound === true) expect(visitor.clips?.length).toBeGreaterThan(0);
      if (typeof question.sound === "string") expect(hasClip(question.sound)).toBe(true);
    }
  });
});

it("picks one of a visitor's sounds per visit", () => {
  const train = find("train");
  expect(pickClip(train, () => 0)).toBe("train");
  expect(pickClip(train, () => 0.99)).toBe("train-chuff");
  expect(pickClip(find("whale"))).toBeUndefined();
});

it("plays the picked sound first, and speaks a clue on the hardest level", () => {
  const cow = find("cow");
  expect(clueFor(cow, 1, "cow")).toEqual([{ clip: "cow" }]);
  expect(clueFor(cow, 3, "cow")).toEqual([{ say: cow.clue }]);
  expect(clueFor(find("whale"), 1, undefined)).toEqual([]);
});

it("answers with the visit's sound, or the one a question names", () => {
  const [anyQuestion] = find("cow").questions.filter((question) => question.sound === true);
  const horn = find("train").questions.find((question) => question.sound === "train-horn");
  if (!anyQuestion || !horn) throw new Error("missing questions");
  expect(answerClip(anyQuestion, "cow")).toBe("cow");
  expect(answerClip(horn, "train-chuff")).toBe("train-horn");
});

it("peeks on level 2 only for visitors without a sound", () => {
  expect(peeks(find("whale"), 2)).toBe(true);
  expect(peeks(find("cow"), 2)).toBe(false);
  expect(peeks(find("cow"), 1)).toBe(true);
  expect(peeks(find("whale"), 3)).toBe(false);
});

it("keeps levels between 1 and 3", () => {
  expect(changeLevel(1, -1)).toBe(1);
  expect(changeLevel(2, 1)).toBe(3);
  expect(changeLevel(3, 1)).toBe(3);
});
