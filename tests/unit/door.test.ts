import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  answerClip,
  changeLevel,
  clueFor,
  peeks,
  pickClip,
  TURNS,
  type Visitor,
  visitors,
} from "../../src/games/door/content";
import { dealRound, type StageId, stages } from "../../src/games/door/stages";
import { Deck } from "../../src/lib/rounds";

const svg = (name: string) => readFileSync(`src/assets/svg/${name}.svg`, "utf8");
const hasClip = (name: string) => existsSync(`src/assets/audio/${name}.m4a`);
const find = (id: string) => {
  const visitor = visitors.find((candidate) => candidate.id === id);
  if (!visitor) throw new Error(`no ${id}`);
  return visitor;
};

/** Every visitor of every stage, once each, named by stage. */
const everyone = stages.flatMap((stage) =>
  stage.visitors.map((visitor) => ({ ...visitor, where: `${stage.id}/${visitor.id}` })),
);

it("has unique visitors at each door", () => {
  for (const stage of stages) {
    const ids = stage.visitors.map((visitor) => visitor.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
});

describe.each(everyone)("$where", (visitor) => {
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
      for (const motion of question.giftMoves ?? []) {
        expect(question.gift).toBeDefined();
        expect(svg(question.gift ?? "")).toContain(`data-part="${motion.part}"`);
      }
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

const random = (seed: number) => () => {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280;
};

/** Deals rounds the way the game does: a deck per stage, and what was seen goes back. */
const play = (choice: StageId | "all", rounds: number, seed: number) => {
  const decks = Object.fromEntries(
    stages.map((stage) => [stage.id, new Deck(stage.visitors, random(seed + stage.id.length))]),
  ) as Record<StageId, Deck<Visitor>>;
  const dealt = [];
  for (let i = 0; i < rounds; i++) {
    const turns = dealRound(choice, (id) => decks[id].upcoming()).slice(0, TURNS);
    dealt.push(turns);
    for (const stage of stages) {
      decks[stage.id].deal(turns.filter((t) => t.stage === stage.id).map((t) => t.visitor));
    }
  }
  return dealt;
};

describe.each(stages)("the $id stage", (stage) => {
  it("deals full rounds without repeats", () => {
    for (const turns of play(stage.id, 5, 7)) {
      expect(turns).toHaveLength(Math.min(TURNS, stage.visitors.length));
      expect(turns.every((turn) => turn.stage === stage.id)).toBe(true);
      expect(new Set(turns.map((turn) => turn.visitor)).size).toBe(turns.length);
    }
  });
});

it("in turn, takes the doors one after another, and never shows anyone twice", () => {
  for (const turns of play("all", 5, 3)) {
    expect(turns).toHaveLength(TURNS);
    expect(turns.slice(0, 6).map((turn) => turn.stage)).toEqual([
      "front",
      "sea",
      "night",
      "front",
      "sea",
      "night",
    ]);
    expect(new Set(turns.map((turn) => turn.visitor.icon)).size).toBe(TURNS);
  }
});

it("starts the turns at the front door, with the front door's first visitor", () => {
  const [first] = dealRound("all", (id) => (id === "front" ? [visitors[3] as Visitor] : []));
  expect(first).toEqual({ stage: "front", visitor: visitors[3] });
});

it("has the new visitors with their clues and questions", () => {
  const at = (stageId: StageId, id: string) =>
    stages.find((stage) => stage.id === stageId)?.visitors.find((visitor) => visitor.id === id);
  for (const id of ["phone", "keys", "vacuum-cleaner"]) {
    expect(at("front", id)?.questions.length).toBeGreaterThanOrEqual(3);
    expect(at("front", id)?.noise).toBeDefined();
  }
  for (const id of ["starfish", "jellyfish", "octopus", "orca"]) {
    const visitor = at("sea", id);
    expect(visitor?.clue.en).toBeTruthy();
    expect(visitor?.questions.length).toBeGreaterThanOrEqual(3);
  }
  const night = stages.find((stage) => stage.id === "night")?.visitors ?? [];
  expect(night.length).toBeGreaterThanOrEqual(6);
  expect(night.filter((visitor) => visitor.yawns).length).toBeGreaterThanOrEqual(6);
  for (const visitor of night.filter((each) => each.yawns)) {
    expect(visitor.questions.some((question) => question.effect === "light-on")).toBe(true);
  }
  expect(find("elephant").questions.some((question) => question.ask.en.includes("march"))).toBe(
    true,
  );
});

it("hears the phone, the keys and the vacuum cleaner, so they need no peek on level 2", () => {
  expect(peeks(find("phone"), 2)).toBe(false);
  expect(peeks(find("keys"), 2)).toBe(false);
});
