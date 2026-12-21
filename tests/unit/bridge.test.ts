import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  askText,
  Crossing,
  changeLevel,
  crossers,
  FIXES,
  type Level,
  makeGaps,
  missText,
  RATIOS,
  STAGES,
  stageOf,
  TURNS,
  WAYS,
  WIDTHS,
  wayNames,
  wayText,
  whyText,
} from "../../src/games/bridge/content";
import {
  DECK,
  GROUND,
  LEDGE,
  layout,
  PILLAR,
  WIDTH,
  waitingAt,
} from "../../src/games/bridge/layout";
import { RATCHET } from "../../src/games/bridge/sounds";
import { TREADS } from "../../src/games/bridge/steps";

const LEVELS: Level[] = [1, 2, 3];

/** A seeded random, so each test sees many different turns but always the same ones. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

describe("crossers", () => {
  it("has more than a round's worth, animals and vehicles", () => {
    expect(crossers.length).toBeGreaterThan(TURNS);
    expect(crossers.some((c) => c.icon.startsWith("animals/"))).toBe(true);
    expect(crossers.some((c) => c.icon.startsWith("vehicles/"))).toBe(true);
    expect(new Set(crossers.map((c) => c.icon)).size).toBe(crossers.length);
  });

  it("draws and plays everything it uses", () => {
    for (const crosser of crossers) {
      expect(existsSync(`src/assets/svg/${crosser.icon}.svg`), crosser.icon).toBe(true);
      if (crosser.treat) {
        expect(existsSync(`src/assets/svg/${crosser.treat.icon}.svg`), crosser.treat.icon).toBe(
          true,
        );
      }
      for (const clip of [crosser.clip, crosser.moving]) {
        if (clip) expect(existsSync(`src/assets/audio/${clip}.m4a`), clip).toBe(true);
      }
    }
    for (const clip of ["splash", "thud", "munch", "boing"]) {
      expect(existsSync(`src/assets/audio/${clip}.m4a`), clip).toBe(true);
    }
  });

  it("gives animals a treat to cross for, and vehicles just drive", () => {
    for (const crosser of crossers) {
      expect(crosser.treat === undefined, crosser.icon).toBe(crosser.gait === "drive");
    }
  });

  it("stands its feet in its picture", () => {
    for (const crosser of crossers) {
      expect(crosser.feet).toBeGreaterThan(100);
      expect(crosser.feet).toBeLessThanOrEqual(200);
    }
  });

  it("asks in English and Dutch", () => {
    for (const crosser of crossers) {
      expect(crosser.word.nl).toBeTruthy();
      expect(crosser.done.nl).toBeTruthy();
      if (crosser.treat) expect(crosser.treat.word.nl).toBeTruthy();
      const ask = askText(new Crossing(crosser, 1));
      expect(ask.en).toMatch(/^[A-Z].* Which bridge fits\?$/);
      expect(ask.nl).toMatch(/^[A-Z].* Welke brug past\?$/);
    }
  });
});

describe("gaps and bridges", () => {
  it("offers one bridge that fits exactly, and others clearly too short or long", () => {
    const random = seeded();
    for (const level of LEVELS) {
      for (let i = 0; i < 200; i++) {
        for (const gap of makeGaps(level, random)) {
          expect(WIDTHS[level]).toContain(gap.width);
          const fits = gap.planks.filter((plank) => plank.fit === "right");
          expect(fits).toHaveLength(1);
          expect(fits[0]?.length).toBe(gap.width);
          for (const plank of gap.planks) {
            // Too short falls past the ledges; too long cannot get between the pillars.
            if (plank.fit === "short") expect(plank.length).toBeLessThan(gap.width - 2 * LEDGE);
            if (plank.fit === "long") expect(plank.length).toBeGreaterThan(gap.width * 1.25);
          }
          expect(new Set(gap.planks.map((plank) => plank.paint)).size).toBe(gap.planks.length);
        }
      }
    }
  });

  it("has two bridges, then three, then two gaps of different widths", () => {
    const random = seeded(3);
    expect(makeGaps(1, random)).toHaveLength(1);
    expect(makeGaps(1, random)[0]?.planks).toHaveLength(2);
    const three = makeGaps(2, random)[0]
      ?.planks.map((plank) => plank.fit)
      .sort();
    expect(three).toEqual(["long", "right", "short"]);
    const two = makeGaps(3, random);
    expect(two).toHaveLength(2);
    expect(two[0]?.width).not.toBe(two[1]?.width);
  });

  it("puts the bridge that fits on either side, and the wrong one is short or long", () => {
    const random = seeded(5);
    const sides = new Set<number>();
    const wrongs = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const [gap] = makeGaps(1, random);
      sides.add(gap?.planks.findIndex((plank) => plank.fit === "right") ?? -1);
      for (const plank of gap?.planks ?? []) wrongs.add(plank.fit);
    }
    expect([...sides].sort()).toEqual([0, 1]);
    expect([...wrongs].sort()).toEqual(["long", "right", "short"]);
  });

  it("makes harder levels closer in size", () => {
    expect(RATIOS[2].short).toBeGreaterThan(RATIOS[1].short);
    expect(RATIOS[2].long).toBeLessThan(RATIOS[1].long);
  });

  it("keeps the level between 1 and 3", () => {
    expect(changeLevel(1, -1)).toBe(1);
    expect(changeLevel(1, 1)).toBe(2);
    expect(changeLevel(3, 1)).toBe(3);
  });
});

describe("a crossing", () => {
  const horse = crossers.find((c) => c.icon === "animals/horse");
  if (!horse) throw new Error("no horse");

  it("stays on the gap until the bridge that fits is picked", () => {
    const crossing = new Crossing(horse, 1, seeded(7));
    const right = crossing.rightIndex as number;
    const wrong = 1 - right;
    const miss = crossing.pick(wrong);
    expect(miss?.kind).toMatch(/short|long/);
    expect(crossing.built).toBe(0);
    const hit = crossing.pick(right);
    expect(hit).toMatchObject({ kind: "right", done: true });
    expect(crossing.done).toBe(true);
    expect(crossing.pick(0)).toBeUndefined();
    expect(crossing.rightIndex).toBeUndefined();
  });

  it("bridges two gaps in a row at level 3, and goes back one at a time", () => {
    const crossing = new Crossing(horse, 3, seeded(9));
    expect(crossing.pick(crossing.rightIndex as number)).toMatchObject({ done: false });
    expect(crossing.built).toBe(1);
    expect(askText(crossing).en).toContain("One more gap");
    expect(crossing.pick(crossing.rightIndex as number)).toMatchObject({ done: true });
    expect(crossing.undo()).toBe(true);
    expect(crossing.undo()).toBe(true);
    expect(crossing.undo()).toBe(false);
    expect(crossing.built).toBe(0);
  });

  it("asks about the ones that did not fit", () => {
    const random = seeded(11);
    for (let i = 0; i < 50; i++) {
      for (const level of LEVELS) {
        for (const gap of makeGaps(level, random)) {
          const why = whyText(gap).en;
          for (const fit of ["short", "long"] as const) {
            const offered = gap.planks.some((plank) => plank.fit === fit);
            expect(why.includes(`too ${fit}`), why).toBe(offered);
          }
        }
      }
    }
    expect(missText("short").en).toContain("Too short");
    expect(missText("long").nl).toContain("Te lang");
  });
});

describe("layout", () => {
  it("fits every level on the scene, with room on both banks", () => {
    const random = seeded(13);
    for (const level of LEVELS) {
      for (let i = 0; i < 50; i++) {
        const gaps = makeGaps(level, random);
        for (const crosser of crossers) {
          const places = layout(
            gaps.map((gap) => gap.width),
            crosser.size,
            crosser.treat !== undefined,
          );
          const size = crosser.size * places.scale;
          const first = places.gaps[0];
          const last = places.gaps.at(-1);
          if (!first || !last) throw new Error("no gaps");
          // It starts on the near bank, before the first pillar.
          const start = places.stops[0] as number;
          expect(start - size / 2).toBeGreaterThanOrEqual(0);
          expect(start).toBeLessThan(first.left - PILLAR.width);
          // It ends on the far bank, and the treat is on the scene.
          const end = places.stops.at(-1) as number;
          expect(end).toBeGreaterThan(last.right + PILLAR.width);
          expect(places.treat + places.treatSize / 2).toBeLessThanOrEqual(WIDTH);
          // One stop per gap, plus the start.
          expect(places.stops).toHaveLength(gaps.length + 1);
        }
        // Waiting bridges do not touch each other or leave the scene.
        const gap = gaps[0];
        if (!gap) throw new Error("no gap");
        const centres = waitingAt(gap.planks.length);
        gap.planks.forEach((plank, j) => {
          const left = (centres[j] as number) - plank.length / 2;
          const right = (centres[j] as number) + plank.length / 2;
          expect(left).toBeGreaterThanOrEqual(0);
          expect(right).toBeLessThanOrEqual(WIDTH);
          const next = gap.planks[j + 1];
          if (next) expect(right).toBeLessThan((centres[j + 1] as number) - next.length / 2);
        });
      }
    }
  });

  it("keeps the deck below the ground line and the pillars above it", () => {
    expect(DECK).toBeGreaterThan(LEDGE);
    expect(GROUND - PILLAR.height).toBeGreaterThan(0);
  });
});

describe("footsteps", () => {
  it("sounds lower and longer for heavy feet", () => {
    expect(TREADS.heavy.pitch).toBeLessThan(TREADS.light.pitch);
    expect(TREADS.light.pitch).toBeLessThan(TREADS.tiny.pitch);
    expect(TREADS.heavy.ring).toBeGreaterThan(TREADS.tiny.ring);
  });
});

describe("stages", () => {
  it("goes through every stage in turn, or stays on the one chosen", () => {
    const seen = Array.from({ length: STAGES.length }, (_, turn) => stageOf("all", turn));
    expect(seen).toEqual(["sunny", "rain", "night", "fix"]);
    expect(stageOf("all", STAGES.length)).toBe("sunny");
    for (const { id } of STAGES) {
      for (let turn = 0; turn < TURNS; turn++) expect(stageOf(id, turn)).toBe(id);
    }
  });

  it("names every stage in English and Dutch, and draws the night", () => {
    for (const { name } of STAGES) expect(name.nl).toBeTruthy();
    for (const icon of ["scenery/moon", "props/star", "scenery/cloud"]) {
      expect(existsSync(`src/assets/svg/${icon}.svg`), icon).toBe(true);
    }
    expect(existsSync("src/assets/audio/rain.m4a")).toBe(true);
  });
});

describe("fixing the bridge", () => {
  const elephant = crossers.find((c) => c.icon === "animals/elephant");
  if (!elephant) throw new Error("no elephant");

  it("bangs, turns the screw, then puts the nut on, one press each", () => {
    expect(FIXES.map((fix) => fix.tool)).toEqual(["hammer", "screw", "nut"]);
    for (const fix of FIXES) {
      expect(existsSync(`src/assets/svg/${fix.icon}.svg`), fix.icon).toBe(true);
      expect(fix.ask.nl).toBeTruthy();
      expect(fix.name.nl).toBeTruthy();
    }
    const crossing = new Crossing(elephant, 1, seeded(21), true);
    expect(crossing.needsFix).toBe(false); // no bridge yet
    crossing.pick(crossing.rightIndex as number);
    expect(crossing.needsFix).toBe(true);
    expect(crossing.go("walk")).toBe(false); // nobody crosses a wobbly bridge
    expect(crossing.fix()?.tool).toBe("hammer");
    expect(crossing.fix()?.tool).toBe("screw");
    expect(crossing.fixed).toBe(2);
    expect(crossing.fix()?.tool).toBe("nut");
    expect(crossing.fix()).toBeUndefined();
    expect(crossing.needsFix).toBe(false);
    expect(crossing.go("march")).toBe(true);
  });

  it("needs no fixing on other stages, and can be fixed at once or undone", () => {
    const plain = new Crossing(elephant, 1, seeded(22));
    plain.pick(plain.rightIndex as number);
    expect(plain.needsFix).toBe(false);
    expect(plain.fix()).toBeUndefined();

    const crossing = new Crossing(elephant, 3, seeded(23), true);
    crossing.pick(crossing.rightIndex as number);
    crossing.fixAll();
    expect(crossing.fixed).toBe(FIXES.length);
    crossing.unfix();
    expect(crossing.fixed).toBe(0);
    crossing.fixAll();
    crossing.go("run");
    // The second bridge needs its own fixing.
    crossing.pick(crossing.rightIndex as number);
    expect(crossing.needsFix).toBe(true);
    crossing.undo();
    expect(crossing.needsFix).toBe(false);
    expect(crossing.way).toBe("run");
  });

  it("ratchets for a moment, not too long", () => {
    expect(RATCHET.clicks * RATCHET.apart).toBeLessThan(0.8);
  });
});

describe("walk, run or march", () => {
  it("offers the three ways left to right, so Space is run", () => {
    expect(WAYS).toEqual(["walk", "run", "march"]);
  });

  it("asks with the crosser's own name, in English and Dutch", () => {
    for (const crosser of crossers) {
      for (const fixed of [false, true]) {
        const ask = wayText(crosser, fixed);
        expect(ask.en).toContain(crosser.word.en);
        expect(ask.nl).toContain(crosser.word.nl as string);
        expect(ask.en).toMatch(fixed ? /^Fixed!/ : /^It fits!/);
      }
      const names = wayNames(crosser);
      expect(names).toHaveLength(WAYS.length);
      for (const name of names) expect(name.nl).toBeTruthy();
    }
    const elephant = crossers.find((c) => c.icon === "animals/elephant");
    expect(elephant && wayText(elephant, false).en).toBe(
      "It fits! Should the elephant walk, run or march?",
    );
    const car = crossers.find((c) => c.icon === "vehicles/car");
    expect(car && wayNames(car).map((name) => name.en)).toEqual(["Slowly", "Fast", "Honk"]);
  });

  it("goes over each bridge once, the way chosen, and back again", () => {
    const horse = crossers.find((c) => c.icon === "animals/horse");
    if (!horse) throw new Error("no horse");
    const crossing = new Crossing(horse, 1, seeded(31));
    expect(crossing.canGo).toBe(false);
    crossing.pick(crossing.rightIndex as number);
    expect(crossing.canGo).toBe(true);
    expect(crossing.go("march")).toBe(true);
    expect(crossing.way).toBe("march");
    expect(crossing.go("run")).toBe(false);
    crossing.unGo();
    expect(crossing.way).toBeUndefined();
    expect(crossing.go("own")).toBe(true);
  });
});
