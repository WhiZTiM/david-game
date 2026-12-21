import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BUNNY,
  changeLevel,
  clueText,
  emptyText,
  foundText,
  friends,
  type Level,
  places,
  Search,
  type Spot,
  TURNS,
  whereText,
} from "../../src/games/bunny/content";

function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const LEVELS: Level[] = [1, 2, 3];
const svg = (icon: string) => readFileSync(`src/assets/svg/${icon}.svg`, "utf8");

describe("places and friends", () => {
  it("has two places for each word: in, under and behind", () => {
    for (const relation of ["in", "under", "behind"]) {
      expect(places.filter((p) => p.relation === relation)).toHaveLength(2);
    }
  });

  it("draws every place with a colour to change and a cover that opens", () => {
    const covers = {
      flaps: ["flap-left", "flap-right"],
      lift: ["cover"],
      part: ["curtain-left", "curtain-right"],
      none: [],
    };
    for (const place of places) {
      const art = svg(place.icon);
      expect(art, place.id).toContain('data-part="paint"');
      for (const part of covers[place.opening])
        expect(art, place.id).toContain(`data-part="${part}"`);
      // Whoever hides there stands inside the picture.
      expect(place.hide.y).toBeLessThanOrEqual(200);
      expect(place.hide.size).toBeGreaterThan(60);
      // Places it rises out of peek less than it rises.
      if (place.rise) expect(place.peek).toBeLessThan(place.rise);
      else expect(place.peek).toBeLessThan(1);
    }
  });

  it("has friends that make a sound, and a Bunny with ears to wiggle", () => {
    for (const friend of friends) {
      expect(existsSync(`src/assets/svg/${friend.icon}.svg`), friend.icon).toBe(true);
      expect(existsSync(`src/assets/audio/${friend.clip}.m4a`), friend.clip).toBe(true);
    }
    expect(svg(BUNNY)).toContain('data-part="ear-left"');
    expect(svg(BUNNY)).toContain('data-part="ear-right"');
  });

  it("speaks English and Dutch", () => {
    for (const level of LEVELS) {
      const search = new Search(level, seeded(level));
      for (const text of [clueText(search), foundText(search)]) {
        expect(text.nl, text.en).toBeTruthy();
        expect(text.en).toContain("Bunny");
        expect(text.nl).toContain("Konijntje");
      }
    }
  });
});

describe("a search", () => {
  it("hides Bunny in exactly one place, with friends in the others", () => {
    const random = seeded(2);
    for (const level of LEVELS) {
      for (let i = 0; i < 100; i++) {
        const search = new Search(level, random);
        expect(search.spots).toHaveLength(level === 1 ? 2 : 3);
        expect(search.spots.filter((s) => s.who === "bunny")).toHaveLength(1);
        expect(search.spots[search.bunny]?.who).toBe("bunny");
        const icons = search.spots.map((s) => (s.who === "bunny" ? BUNNY : s.who.icon));
        expect(new Set(icons).size).toBe(icons.length);
        expect(new Set(search.spots.map((s) => s.paint)).size).toBe(icons.length);
      }
    }
  });

  it("gives each word once at level 2, so the word alone finds Bunny", () => {
    const random = seeded(3);
    for (let i = 0; i < 100; i++) {
      const search = new Search(2, random);
      expect(new Set(search.spots.map((s) => s.place.relation)).size).toBe(3);
      expect(clueText(search).en).toMatch(/^Bunny is (in|under|behind) something\./);
    }
  });

  it("puts Bunny in one of two alike places at level 3, so the colour matters", () => {
    const random = seeded(4);
    for (let i = 0; i < 100; i++) {
      const search = new Search(3, random);
      const bunnySpot = search.spots[search.bunny] as Spot;
      const twins = search.spots.filter((s) => s.place === bunnySpot.place);
      expect(twins).toHaveLength(2);
      const clue = clueText(search).en;
      expect(clue).toContain(whereText(bunnySpot, true).en);
      expect(clue).toMatch(/(red|blue|yellow|green)/);
    }
  });

  it("puts Bunny on either side, and somewhere new each time", () => {
    const random = seeded(5);
    const sides = new Set<number>();
    let last: string | undefined;
    for (let i = 0; i < 100; i++) {
      const search = new Search(1, random, last);
      const here = search.spots[search.bunny]?.place.id;
      expect(here).not.toBe(last);
      sides.add(search.bunny);
      last = here;
    }
    expect([...sides].sort()).toEqual([0, 1]);
  });

  it("opens places until Bunny is found, then stops", () => {
    const search = new Search(2, seeded(6));
    const empty = [0, 1, 2].find((i) => i !== search.bunny) as number;
    expect(search.pick(empty)?.kind).toBe("empty");
    expect(search.isOpen(empty)).toBe(true);
    expect(search.emptied).toEqual([empty]);
    expect(search.found).toBe(false);
    expect(search.pick(search.bunny)?.kind).toBe("found");
    expect(search.found).toBe(true);
    expect(search.pick(empty)).toBeUndefined();

    search.unfind();
    expect(search.found).toBe(false);
    expect(search.isOpen(search.bunny)).toBe(false);
    expect(search.isOpen(empty)).toBe(true);
    search.close();
    expect(search.emptied).toEqual([]);
  });

  it("says where in words a child uses", () => {
    const search = new Search(3, seeded(7));
    const spot = search.spots[search.bunny] as Spot;
    expect(whereText(spot, false).en).toMatch(/^(in|under|behind) the [a-z]+$/);
    expect(whereText(spot, true).nl).toMatch(
      /^(in|onder|achter) (de|het) (rode|blauwe|gele|groene) /,
    );
    const other = search.spots.find((s) => s.who !== "bunny") as Spot;
    expect(emptyText(other).en).toMatch(/^Not (in|under|behind) the .*! Who is that\?$/);
    expect(foundText(search).en).toMatch(/^Peekaboo! Bunny was .*! Where was Bunny\?$/);
  });

  it("keeps the level between 1 and 3, and a round is six searches", () => {
    expect(changeLevel(1, -1)).toBe(1);
    expect(changeLevel(2, 1)).toBe(3);
    expect(changeLevel(3, 1)).toBe(3);
    expect(TURNS).toBe(6);
  });
});
