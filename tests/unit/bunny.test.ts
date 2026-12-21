import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BUNNY,
  changeLevel,
  clueText,
  emptyText,
  foundText,
  friends,
  hidingWays,
  type Level,
  nextRoom,
  nextSearch,
  type Opening,
  places,
  ROOMS,
  type RoomId,
  roomWays,
  Search,
  type Spot,
  THINGS,
  TURNS,
  whereText,
} from "../../src/games/bunny/content";
import { Deck } from "../../src/lib/rounds";

function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const LEVELS: Level[] = [1, 2, 3];
/** The stages where Bunny hides, not a lost thing. */
const BUNNY_ROOMS = ROOMS.filter((r) => !r.lost).map((r) => r.id);
const anyBunnyRoom = (random: () => number) =>
  BUNNY_ROOMS[Math.floor(random() * BUNNY_ROOMS.length)] as RoomId;
const svg = (icon: string) => readFileSync(`src/assets/svg/${icon}.svg`, "utf8");

describe("places and friends", () => {
  it("hides in, under and behind, in several places each", () => {
    for (const relation of ["in", "under", "behind"]) {
      const ways = hidingWays.filter((h) => h.way.relation === relation);
      expect(new Set(ways.map((h) => h.place)).size, relation).toBeGreaterThanOrEqual(3);
    }
    // A place has each word at most once.
    for (const place of places) {
      const words = place.ways.map((w) => w.relation);
      expect(new Set(words).size, place.id).toBe(words.length);
    }
  });

  it("draws every place with a colour to change and a cover that opens", () => {
    const covers: Partial<Record<Opening, string[]>> = {
      flaps: ["flap-left", "flap-right"],
      lift: ["cover"],
      part: ["curtain-left", "curtain-right"],
      lid: ["lid"],
      scatter: ["heap"],
    };
    for (const { place, way } of hidingWays) {
      const name = `${way.relation} the ${place.id}`;
      const art = svg(place.icon);
      if (place.painted) expect(art, name).toContain('data-part="paint"');
      if (way.opening === "doors") expect(art, name).toMatch(/data-part="door(-left)?"/);
      if (way.opening === "bubbles") expect(art, name).toMatch(/data-part="(bubbles|heap)"/);
      for (const part of covers[way.opening] ?? [])
        expect(art, name).toContain(`data-part="${part}"`);
      // Whoever hides there stands inside the picture.
      expect(way.hide.y, name).toBeLessThanOrEqual(200);
      expect(way.hide.size, name).toBeGreaterThan(60);
      // Bunny peeks out less than it comes out.
      if (way.rise) expect(way.peek, name).toBeLessThan(way.rise);
      else if (["slide", "raise", "toss", "cushion"].includes(way.opening))
        expect(way.peek, name).toBeLessThan(100);
      else expect(way.peek, name).toBeLessThan(1);
    }
  });

  it("has every word in every room, at different places, and colours to tell apart", () => {
    for (const room of ROOMS) {
      const ways = roomWays(room.id);
      for (const relation of ["in", "under", "behind"]) {
        expect(
          ways.some((h) => h.way.relation === relation),
          `${relation} in the ${room.id}`,
        ).toBe(true);
      }
      expect(new Set(ways.map((h) => h.place)).size, room.id).toBeGreaterThanOrEqual(5);
      expect(
        ways.some((h) => h.place.painted),
        room.id,
      ).toBe(true);
    }
  });

  it("searches in the room asked for, or a new room each time", () => {
    const random = seeded(8);
    for (const room of ROOMS) {
      for (const level of LEVELS) {
        for (let i = 0; i < 30; i++) {
          const search = new Search(level, random, undefined, room.id);
          expect(search.room).toBe(room);
          for (const spot of search.spots) expect(spot.place.rooms).toContain(room.id);
        }
      }
    }
    let last: RoomId | undefined;
    for (let i = 0; i < 50; i++) {
      const next = nextRoom("all", random, last);
      expect(next).not.toBe(last);
      last = next;
    }
    expect(nextRoom("garden", random, "garden")).toBe("garden");
    expect(clueText(new Search(1, random, undefined, "kitchen")).en).toContain("in the kitchen");
  });

  it("sleeps in the bed, with eyes that close", () => {
    const bed = hidingWays.find((h) => h.place.id === "bed" && h.way.relation === "in");
    expect(bed?.way.doing?.en).toBe("sleeping");
    expect(svg(BUNNY)).toContain('data-part="eyes-closed"');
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
      const search = new Search(level, seeded(level), undefined, "living");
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
      const search = new Search(2, random, undefined, anyBunnyRoom(random));
      expect(new Set(search.spots.map((s) => s.way.relation)).size).toBe(3);
      expect(clueText(search).en).toMatch(/^Bunny is (in|under|behind|on) something\./);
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
    const search = new Search(3, seeded(7), undefined, "living");
    const spot = search.spots[search.bunny] as Spot;
    expect(whereText(spot, false).en).toMatch(/^(in|under|behind|on) the [a-zA-Z ]+$/);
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

describe("stages", () => {
  it("deals full rounds in every stage, without the same place twice in a row", () => {
    const random = seeded(9);
    for (const choice of [...ROOMS.map((r) => r.id), "all" as const]) {
      for (const level of LEVELS) {
        const things = new Deck(THINGS, random);
        for (let round = 0; round < 20; round++) {
          const searches: Search[] = [];
          for (let turn = 0; turn < TURNS; turn++) {
            const search = nextSearch(level, choice, things, searches.at(-1), random);
            searches.push(search);
            const name = `${choice} at level ${level}`;
            if (choice !== "all") expect(search.room.id, name).toBe(choice);
            expect(search.spots, name).toHaveLength(level === 1 ? 2 : 3);
            if (level === 2) {
              expect(new Set(search.spots.map((s) => s.way.relation)).size, name).toBe(3);
            }
            const who = search.spots.map((s) => (s.who === "bunny" ? "sought" : s.who.icon));
            expect(new Set(who).size, name).toBe(who.length);
            for (const spot of search.spots)
              expect(spot.place.rooms, name).toContain(search.room.id);
            expect(Boolean(search.thing), name).toBe(Boolean(search.room.lost));
          }
          // Somewhere new each time, and a different stage each time when in turn.
          for (let i = 1; i < searches.length; i++) {
            const [before, now] = [searches[i - 1] as Search, searches[i] as Search];
            if (now.room === before.room) {
              expect(now.spots[now.bunny]?.place).not.toBe(before.spots[before.bunny]?.place);
            }
            if (choice === "all") expect(now.room).not.toBe(before.room);
          }
          // A round of lost things finds every thing once.
          if (choice === "keys") {
            const lost = searches.map((s) => s.thing?.icon);
            expect(new Set(lost).size).toBe(THINGS.length);
          }
        }
      }
    }
  });

  it("has the stairs, with Bunny on, under and behind things in the hall", () => {
    const hall = roomWays("stairs");
    const ways = hall.map((h) => `${h.way.relation} ${h.place.id}`);
    for (const way of ["on stairs", "under stairs", "behind door", "behind jacket", "in shoe"]) {
      expect(ways).toContain(way);
    }
    const search = new Search(1, seeded(10), undefined, "stairs");
    expect(clueText(search).en).toBe("Bunny is hiding in the hall! Can you see Bunny?");
    expect(ROOMS.find((r) => r.id === "stairs")?.label).toBe("The stairs");
  });

  it("names the lost thing in its clue and when it is found, in both languages", () => {
    const random = seeded(11);
    for (const thing of THINGS) {
      expect(existsSync(`src/assets/svg/${thing.icon}.svg`), thing.icon).toBe(true);
      for (const level of LEVELS) {
        const search = new Search(level, random, undefined, "keys", thing);
        expect(search.thing).toBe(thing);
        for (const text of [clueText(search), foundText(search)]) {
          expect(text.en).toContain(`the ${thing.name.en}`);
          expect(text.nl).toContain(`de ${thing.name.nl}`);
          expect(text.en).not.toContain("Bunny");
          expect(text.nl).not.toContain("Konijntje");
        }
        // The thing's word comes first when it is found.
        expect(foundText(search).en.startsWith(`The ${thing.name.en}! Peekaboo!`)).toBe(true);
        expect(foundText(search).nl?.startsWith(`De ${thing.name.nl}! Kiekeboe!`)).toBe(true);
      }
    }
    const keys = THINGS[0] as (typeof THINGS)[number];
    const glasses = THINGS.find((t) => t.name.en === "glasses") as typeof keys;
    const phone = THINGS.find((t) => t.name.en === "phone") as typeof keys;
    expect(clueText(new Search(1, random, undefined, "keys", keys))).toEqual({
      en: "Oh no, the keys are lost! Can you see the keys?",
      nl: "Oh nee, de sleutels zijn kwijt! Zie jij de sleutels?",
    });
    expect(clueText(new Search(1, random, undefined, "keys", glasses)).nl).toBe(
      "Oh nee, de bril is kwijt! Zie jij de bril?",
    );
    const search = new Search(2, random, undefined, "keys", phone);
    const where = whereText(search.spots[search.bunny] as Spot, false);
    expect(clueText(search).en).toMatch(
      /^The phone is (in|under|behind) something\. Where is the phone\?$/,
    );
    expect(foundText(search).en).toBe(
      `The phone! Peekaboo! It was ${where.en}. Where was the phone?`,
    );
    expect(foundText(search).nl).toBe(
      `De telefoon! Kiekeboe! Hij zat ${where.nl}. Waar zat de telefoon?`,
    );
  });

  it("names unpainted places without a colour, even at level 3", () => {
    const random = seeded(12);
    for (let i = 0; i < 50; i++) {
      const search = new Search(3, random, undefined, "stairs");
      for (const spot of search.spots) {
        if (!spot.place.painted)
          expect(whereText(spot, true).en).not.toMatch(/red|blue|yellow|green/);
      }
    }
  });
});
