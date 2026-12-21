import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type Choice,
  changeLevel,
  Dealer,
  ITEMS,
  type Need,
  needsFor,
  rightItems,
  type Situation,
  STAGES,
  type StageChoice,
  sillyText,
  situations,
  TURNS,
  troublesFor,
  Visit,
  wrongFor,
} from "../../src/games/teddy/content";
import { CHIMES } from "../../src/lib/chime";
import { Rounds } from "../../src/lib/rounds";

const always = (value: number) => () => value;

describe("situations", () => {
  it("are each a different kind of trouble", () => {
    expect(new Set(situations.map((s) => s.weather)).size).toBe(situations.length);
  });

  it("has a full round of troubles in each part of the day", () => {
    for (const { id } of STAGES) {
      expect(troublesFor(id).length, id).toBeGreaterThanOrEqual(TURNS);
    }
    expect(troublesFor("all")).toHaveLength(situations.length);
  });

  it("has a right thing and a silly one for every trouble, never the same", () => {
    for (const situation of situations) {
      expect(situation.needs.length).toBeGreaterThanOrEqual(1);
      expect(situation.needs.length).toBeLessThanOrEqual(3);
      for (const need of situation.needs) {
        const right = rightItems(need);
        expect(right, situation.weather).not.toContain(need.silly);
        expect(right, situation.weather).not.toContain(need.close);
        expect(need.silly).not.toBe(need.close);
      }
      // Things in a row are different things.
      const items = situation.needs.flatMap(rightItems);
      expect(new Set(items).size, situation.weather).toBe(items.length);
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
    for (const item of Object.values(ITEMS)) expect(item.word.nl, item.icon).toBeTruthy();
    for (const situation of situations) {
      expect(situation.done.nl).toBeTruthy();
      for (const need of situation.needs) {
        expect(need.ask.nl).toBeTruthy();
        expect(need.why.nl).toBeTruthy();
      }
    }
  });
});

describe("stages", () => {
  const seeded = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const choices: StageChoice[] = ["all", ...STAGES.map((s) => s.id)];

  it("deals full rounds without repeats at every level", () => {
    for (const choice of choices) {
      for (const seed of [1, 2, 3, 42]) {
        const dealer = new Dealer(seeded(seed));
        for (let round = 0; round < 3; round++) {
          const rounds = new Rounds(dealer.upcoming(choice), TURNS);
          const dealt: Situation[] = [];
          do {
            const situation = rounds.current as Situation;
            dealt.push(situation);
            if (choice !== "all") expect(situation.stage).toBe(choice);
            for (const level of [1, 2, 3] as const) {
              const visit = new Visit(situation, level, seeded(seed + level));
              expect(visit.choices).toHaveLength(needsFor(situation, level).length);
              while (!visit.done) {
                const { left, right } = visit.choice as Choice;
                expect(left).not.toBe(right);
                const side = visit.rightSide as "left" | "right";
                expect(visit.pick(side === "left" ? "right" : "left")?.kind).toBe("wrong");
                expect(visit.pick(side)?.kind).toBe("right");
              }
            }
          } while (rounds.next() && rounds.current);
          expect(dealt).toHaveLength(TURNS);
          expect(new Set(dealt).size).toBe(TURNS);
          dealer.deal(dealt);
        }
      }
    }
  });

  it("goes through the day in turn: morning, daytime, evening", () => {
    const upcoming = new Dealer(seeded(5)).upcoming("all");
    expect(upcoming.slice(0, 6).map((s) => s.stage)).toEqual([
      "morning",
      "daytime",
      "evening",
      "morning",
      "daytime",
      "evening",
    ]);
  });

  it("offers one of the snacks, any of them right", () => {
    const snack = situations.find((s) => s.weather === "snack") as Situation;
    const offered = new Set(
      [0.1, 0.3, 0.6, 0.9].map((r) => new Visit(snack, 1, always(r)).choice?.item),
    );
    expect(offered).toEqual(new Set(rightItems(snack.needs[0])));
  });

  it("mends the toy car in three steps on the hardest level", () => {
    const car = situations.find((s) => s.weather === "toy-car") as Situation;
    expect(needsFor(car, 3).map((n) => n.item)).toEqual([ITEMS.wheel, ITEMS.screw, ITEMS.hammer]);
    expect(needsFor(car, 1).map((n) => n.item)).toEqual([ITEMS.wheel]);
  });
});

describe("levels", () => {
  const rain = situations.find((s) => s.weather === "rain") as Situation & {
    needs: [Need, Need];
  };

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
  const rain = situations.find((s) => s.weather === "rain") as Situation & {
    needs: [Need, Need];
  };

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
    expect(visit.got.map((choice) => choice.item)).toEqual([ITEMS.umbrella, ITEMS.boots]);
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
