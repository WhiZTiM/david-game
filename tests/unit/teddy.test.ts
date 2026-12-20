import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHIMES } from "../../src/games/teddy/chime";
import {
  changeLevel,
  ITEMS,
  needsFor,
  type Situation,
  sillyText,
  situations,
  TURNS,
  Visit,
  wrongFor,
} from "../../src/games/teddy/content";

const always = (value: number) => () => value;

describe("situations", () => {
  it("starts with six troubles, each a different kind", () => {
    expect(situations).toHaveLength(6);
    expect(new Set(situations.map((s) => s.weather)).size).toBe(6);
    expect(TURNS).toBe(situations.length);
  });

  it("never offers the right thing as the wrong one", () => {
    for (const situation of situations) {
      for (const need of situation.needs) {
        expect(need.silly).not.toBe(need.item);
        expect(need.close).not.toBe(need.item);
        expect(need.silly).not.toBe(need.close);
      }
      // Two things in a row are two different things.
      expect(situation.needs[0].item).not.toBe(situation.needs[1].item);
    }
  });

  it("draws every thing it offers", () => {
    for (const item of Object.values(ITEMS)) {
      expect(existsSync(`src/assets/svg/${item.icon}.svg`), item.icon).toBe(true);
      if (item.clip) expect(existsSync(`src/assets/audio/${item.clip}.m4a`)).toBe(true);
    }
    for (const situation of situations) {
      if (situation.clip) expect(existsSync(`src/assets/audio/${situation.clip}.m4a`)).toBe(true);
    }
  });

  it("asks in English and Dutch", () => {
    for (const situation of situations) {
      expect(situation.done.nl).toBeTruthy();
      for (const need of situation.needs) {
        expect(need.ask.nl).toBeTruthy();
        expect(need.why.nl).toBeTruthy();
      }
    }
  });
});

describe("levels", () => {
  const [rain] = situations as [Situation];

  it("offers a silly thing, then one alike, then two things in a row", () => {
    expect(needsFor(rain, 1)).toHaveLength(1);
    expect(needsFor(rain, 2)).toHaveLength(1);
    expect(needsFor(rain, 3)).toHaveLength(2);
    expect(wrongFor(rain.needs[0], 1)).toBe(rain.needs[0].silly);
    expect(wrongFor(rain.needs[0], 2)).toBe(rain.needs[0].close);
    expect(wrongFor(rain.needs[1], 3)).toBe(rain.needs[1].close);
  });

  it("stays between 1 and 3", () => {
    expect(changeLevel(1, -1)).toBe(1);
    expect(changeLevel(1, 1)).toBe(2);
    expect(changeLevel(3, 1)).toBe(3);
  });
});

describe("a visit", () => {
  const [rain] = situations as [Situation];

  it("puts the right thing on either side", () => {
    expect(new Visit(rain, 1, always(0.2)).rightSide).toBe("left");
    expect(new Visit(rain, 1, always(0.8)).rightSide).toBe("right");
  });

  it("lets a wrong pick be tried again", () => {
    const visit = new Visit(rain, 1, always(0.2));
    expect(visit.pick("right")).toMatchObject({ kind: "wrong", item: ITEMS.banana });
    expect(visit.got).toEqual([]);
    expect(visit.pick("left")).toMatchObject({ kind: "right", item: ITEMS.umbrella, done: true });
    expect(visit.done).toBe(true);
    expect(visit.pick("left")).toBeUndefined();
  });

  it("asks for two things in a row on the hardest level, and can take them off", () => {
    const visit = new Visit(rain, 3, always(0.8));
    expect(visit.pick("right")).toMatchObject({ item: ITEMS.umbrella, done: false });
    expect(visit.choice?.need.item).toBe(ITEMS.boots);
    expect(visit.pick("left")).toMatchObject({ kind: "wrong", item: ITEMS.scarf });
    expect(visit.pick("right")).toMatchObject({ item: ITEMS.boots, done: true });
    expect(visit.got.map((need) => need.item)).toEqual([ITEMS.umbrella, ITEMS.boots]);
    expect(visit.undo()).toBe(true);
    expect(visit.choice?.need.item).toBe(ITEMS.boots);
    expect(visit.undo()).toBe(true);
    expect(visit.undo()).toBe(false);
  });
});

it("laughs gently at a silly pick", () => {
  expect(sillyText(ITEMS.banana)).toEqual({
    en: "A banana? Silly! Try again.",
    nl: "Een banaan? Gek! Probeer nog eens.",
  });
});

it("chimes rise", () => {
  for (const notes of Object.values(CHIMES)) {
    notes.slice(1).forEach((note, i) => {
      expect(note.at).toBeGreaterThan(notes[i]?.at ?? 0);
      expect(note.pitch).toBeGreaterThan(notes[i]?.pitch ?? 0);
    });
  }
});
