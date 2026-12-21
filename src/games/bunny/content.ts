import { type Deck, shuffle } from "../../lib/rounds";
import type { Text } from "../../lib/text";

/** Where Bunny can be: the words this game is about. */
export type Relation = "in" | "under" | "behind" | "on";

/**
 * How a place opens to show who is there:
 * - flaps fold back, a lid swings up, or nothing moves, and whoever is in it pops up;
 * - bubbles or sand shrink and whoever is in it pops up; leaves scatter;
 * - a cloth or flap lifts, curtains part, doors swing open, a duvet is pulled down;
 * - the whole thing lifts up, or is tossed aside, to show who is under it;
 * - whoever is behind steps out;
 * - a little door under the stairs swings open (hatch), a cushion lifts off the sofa, a
 *   jacket on its hook swings aside (swing), or whoever is in a pocket pops up out of it.
 */
export type Opening =
  | "flaps"
  | "lid"
  | "none"
  | "bubbles"
  | "scatter"
  | "lift"
  | "part"
  | "doors"
  | "duvet"
  | "raise"
  | "toss"
  | "slide"
  | "hatch"
  | "cushion"
  | "swing"
  | "pocket";

/** One way to hide at a place: "in the box", "under the box", "behind the box". */
export interface Way {
  relation: Relation;
  /** Where whoever hides sits, in the place's own 200 units: middle, feet and size. */
  hide: { x: number; y: number; size: number };
  /** How far up whoever hides pops out when found, in the place's units. */
  rise: number;
  opening: Opening;
  /**
   * The peek at the easiest level: how far up Bunny comes (rise), how far the place lifts
   * (raise, toss) or Bunny steps out (slide), or how much of the cover stays closed, 1
   * being shut.
   */
  peek: number;
  /** What Bunny was doing there, if more than hiding: "sleeping" / "sliep". */
  doing?: { en: string; nl: string };
  /** How far right whoever hides moves as it comes out, in the place's units. */
  shift?: number;
}

/** A stage: a room Bunny hides in, the hall with the stairs, or a lost thing to find. */
export type RoomId = "living" | "bedroom" | "bathroom" | "kitchen" | "garden" | "stairs" | "keys";

/** The room drawn behind a stage. */
export type Backdrop = "living" | "bedroom" | "bathroom" | "kitchen" | "garden" | "hall";

export interface Room {
  id: RoomId;
  /** "the kitchen" without "the": "kitchen" / "keuken". All Dutch rooms take "de". */
  name: { en: string; nl: string };
  /** The adult's name for the stage, in the menu. */
  label: string;
  backdrop: Backdrop;
  /** A thing is lost here, and the search is for it instead of Bunny. */
  lost?: boolean;
}

const LIVING = { en: "living room", nl: "woonkamer" };

export const ROOMS: Room[] = [
  { id: "living", name: LIVING, label: "Living room", backdrop: "living" },
  {
    id: "bedroom",
    name: { en: "bedroom", nl: "slaapkamer" },
    label: "Bedroom",
    backdrop: "bedroom",
  },
  {
    id: "bathroom",
    name: { en: "bathroom", nl: "badkamer" },
    label: "Bathroom",
    backdrop: "bathroom",
  },
  { id: "kitchen", name: { en: "kitchen", nl: "keuken" }, label: "Kitchen", backdrop: "kitchen" },
  { id: "garden", name: { en: "garden", nl: "tuin" }, label: "Garden", backdrop: "garden" },
  { id: "stairs", name: { en: "hall", nl: "gang" }, label: "The stairs", backdrop: "hall" },
  { id: "keys", name: LIVING, label: "Where are the keys?", backdrop: "living", lost: true },
];

/** Something everyday that gets lost, and is found in the "Where are the keys?" stage. */
export interface Thing {
  icon: string;
  /** Without "the". Every one takes "de" in Dutch. */
  name: { en: string; nl: string };
  /** "the keys are" / "de sleutels zijn", but "the glasses are" / "de bril is". */
  plural: { en: boolean; nl: boolean };
}

const thing = (name: string, en: string, nl: string, plural = { en: false, nl: false }) => ({
  icon: `props/${name}`,
  name: { en, nl },
  plural,
});

export const THINGS: Thing[] = [
  thing("keys", "keys", "sleutels", { en: true, nl: true }),
  thing("phone", "phone", "telefoon"),
  thing("remote", "remote", "afstandsbediening"),
  thing("glasses", "glasses", "bril", { en: true, nl: false }),
  thing("shoe", "shoe", "schoen"),
  thing("sock", "sock", "sok"),
];

/** A lost thing is drawn smaller than Bunny, in the same hiding place. */
export const THING_SCALE = 0.8;

export interface Place {
  id: string;
  icon: string;
  noun: { en: string; nl: string; article: "de" | "het" };
  ways: Way[];
  rooms: RoomId[];
  /** Whether it comes in colours, so two of them can be told apart by colour. */
  painted: boolean;
  /**
   * The inside, seen through an open door, in the place's 200 units. Round if `round`.
   * Dark unless `lit`, like a fridge.
   */
  inside?: { x: number; y: number; width: number; height: number; round?: boolean; lit?: boolean };
}

const way = (
  relation: Relation,
  hide: Way["hide"],
  opening: Opening,
  rise: number,
  peek: number,
  doing?: Way["doing"],
): Way => ({ relation, hide, opening, rise, peek, ...(doing ? { doing } : {}) });

const place = (
  icon: string,
  noun: Place["noun"],
  rooms: RoomId[],
  ways: Way[],
  more: { painted?: boolean; inside?: Place["inside"]; id?: string } = {},
): Place => ({
  id: more.id ?? (icon.split("/")[1] as string),
  icon,
  noun,
  ways,
  rooms,
  painted: more.painted ?? true,
  ...(more.inside ? { inside: more.inside } : {}),
});

/** Stepping out from behind something that stands on the floor. */
const behind = (size = 104) => way("behind", { x: 100, y: 192, size }, "slide", 0, 58);

export const places: Place[] = [
  place(
    "props/box",
    { en: "box", nl: "doos", article: "de" },
    ["living", "bedroom", "kitchen", "stairs"],
    [
      way("in", { x: 100, y: 188, size: 96 }, "flaps", 86, 46),
      way("under", { x: 100, y: 192, size: 116 }, "raise", 0, 24),
      behind(110),
    ],
  ),
  place(
    "props/basket",
    { en: "basket", nl: "mand", article: "de" },
    ["living", "bedroom", "kitchen", "stairs", "keys"],
    [
      way("in", { x: 100, y: 186, size: 94 }, "none", 80, 30),
      way("under", { x: 100, y: 192, size: 100 }, "raise", 0, 24),
      behind(100),
    ],
  ),
  place(
    "props/table",
    { en: "table", nl: "tafel", article: "de" },
    ["living", "kitchen", "keys"],
    [way("under", { x: 100, y: 192, size: 100 }, "lift", 0, 0.74)],
  ),
  place(
    "props/bed",
    { en: "bed", nl: "bed", article: "het" },
    ["bedroom"],
    [
      way("under", { x: 108, y: 192, size: 84 }, "lift", 0, 0.7),
      way("in", { x: 118, y: 126, size: 92 }, "duvet", 0, 0.5, { en: "sleeping", nl: "sliep" }),
      behind(110),
    ],
  ),
  place(
    "props/sofa",
    { en: "sofa", nl: "bank", article: "de" },
    ["living"],
    [way("behind", { x: 100, y: 156, size: 90 }, "none", 72, 26)],
  ),
  place(
    "props/curtain",
    { en: "curtain", nl: "gordijn", article: "het" },
    ["living", "bedroom", "bathroom", "keys"],
    [way("behind", { x: 100, y: 192, size: 120 }, "part", 0, 0.84)],
  ),
  place(
    "props/cupboard",
    { en: "cupboard", nl: "kast", article: "de" },
    ["bedroom", "kitchen"],
    [way("in", { x: 100, y: 170, size: 108 }, "doors", 0, 0.8), behind(112)],
    { inside: { x: 36, y: 26, width: 128, height: 142 } },
  ),
  place(
    "scenery/door",
    { en: "door", nl: "deur", article: "de" },
    ["living", "bedroom", "bathroom", "kitchen", "stairs"],
    [behind(110)],
    { painted: false },
  ),
  place(
    "props/toy-chest",
    { en: "toy box", nl: "speelgoedkist", article: "de" },
    ["living", "bedroom", "keys"],
    [way("in", { x: 100, y: 186, size: 96 }, "lid", 88, 40)],
  ),
  place(
    "props/blanket-heap",
    { en: "blanket", nl: "deken", article: "de" },
    ["living", "bedroom", "keys"],
    [way("under", { x: 100, y: 192, size: 104 }, "toss", 0, 22)],
  ),
  place(
    "props/plant",
    { en: "plant", nl: "plant", article: "de" },
    ["living", "bedroom", "bathroom"],
    [behind(104)],
  ),
  place(
    "props/bath",
    { en: "bath", nl: "bad", article: "het" },
    ["bathroom"],
    [
      way("in", { x: 104, y: 170, size: 104 }, "bubbles", 62, 44, {
        en: "splashing",
        nl: "spetterde",
      }),
    ],
  ),
  place(
    "props/washing-machine",
    { en: "washing machine", nl: "wasmachine", article: "de" },
    ["bathroom"],
    [way("in", { x: 100, y: 180, size: 100 }, "doors", 0, 0.8)],
    { inside: { x: 50, y: 72, width: 100, height: 100, round: true } },
  ),
  place(
    "props/laundry-basket",
    { en: "laundry basket", nl: "wasmand", article: "de" },
    ["bathroom"],
    [way("in", { x: 100, y: 186, size: 96 }, "lid", 84, 40)],
  ),
  place(
    "props/towel-heap",
    { en: "towel", nl: "handdoek", article: "de" },
    ["bathroom"],
    [way("under", { x: 100, y: 192, size: 104 }, "toss", 0, 22)],
  ),
  place(
    "props/bucket",
    { en: "bucket", nl: "emmer", article: "de" },
    ["bathroom", "kitchen", "garden"],
    [way("under", { x: 100, y: 192, size: 112 }, "raise", 0, 24)],
  ),
  place("props/toilet", { en: "toilet", nl: "wc", article: "de" }, ["bathroom"], [behind(104)], {
    painted: false,
  }),
  place(
    "props/fridge",
    { en: "fridge", nl: "koelkast", article: "de" },
    ["kitchen"],
    [way("in", { x: 100, y: 180, size: 100 }, "doors", 0, 0.8), behind(112)],
    { inside: { x: 40, y: 76, width: 120, height: 104, lit: true } },
  ),
  place("scenery/tree", { en: "tree", nl: "boom", article: "de" }, ["garden"], [behind(104)], {
    painted: false,
  }),
  place(
    "scenery/bush",
    { en: "bush", nl: "struik", article: "de" },
    ["garden"],
    [way("in", { x: 100, y: 180, size: 96 }, "none", 84, 34), behind(104)],
    { painted: false },
  ),
  place(
    "props/doghouse",
    { en: "doghouse", nl: "hondenhok", article: "het" },
    ["garden"],
    [way("in", { x: 100, y: 190, size: 90 }, "lift", 0, 0.7), behind(112)],
    { inside: { x: 58, y: 96, width: 84, height: 96 } },
  ),
  place(
    "props/sandpit",
    { en: "sandpit", nl: "zandbak", article: "de" },
    ["garden"],
    [way("in", { x: 96, y: 176, size: 100 }, "bubbles", 76, 40)],
  ),
  place(
    "scenery/leaf-pile",
    { en: "leaves", nl: "bladeren", article: "de" },
    ["garden"],
    [way("under", { x: 100, y: 192, size: 100 }, "scatter", 0, 0.7)],
    { painted: false },
  ),
  place(
    "toys/toy-car",
    { en: "car", nl: "auto", article: "de" },
    ["garden"],
    [
      way("in", { x: 92, y: 194, size: 90 }, "none", 66, 28),
      // Standing on the far side, feet hidden by the body, not between the wheels.
      way("behind", { x: 100, y: 166, size: 96 }, "slide", 0, 58),
    ],
  ),
  // The hall.
  place(
    "scenery/stairs",
    { en: "stairs", nl: "trap", article: "de" },
    ["stairs"],
    [
      // Out of sight behind the cupboard under the stairs, then up onto the top step.
      { ...way("on", { x: 140, y: 186, size: 64 }, "none", 122, 66), shift: 30 },
      way("under", { x: 148, y: 188, size: 64 }, "hatch", 0, 0.7),
    ],
    { painted: false, inside: { x: 120, y: 126, width: 56, height: 62 } },
  ),
  place(
    "props/jacket",
    { en: "jacket", nl: "jas", article: "de" },
    ["stairs"],
    [way("behind", { x: 100, y: 192, size: 100 }, "swing", 0, 0.75)],
    { painted: false },
  ),
  place(
    "props/shoe",
    { en: "shoe", nl: "schoen", article: "de" },
    ["stairs"],
    [way("in", { x: 142, y: 150, size: 80 }, "none", 72, 30)],
    { painted: false },
  ),
  place(
    "props/vacuum-cleaner",
    { en: "vacuum cleaner", nl: "stofzuiger", article: "de" },
    ["stairs", "keys"],
    [way("behind", { x: 112, y: 172, size: 84 }, "slide", 0, 58)],
    { painted: false },
  ),
  // Where lost things are, in the living room.
  place(
    "props/tv",
    { en: "TV", nl: "tv", article: "de" },
    ["keys"],
    [way("behind", { x: 100, y: 140, size: 96 }, "none", 104, 34)],
    { painted: false },
  ),
  place(
    "props/jacket",
    { en: "pocket", nl: "jaszak", article: "de" },
    ["keys"],
    [way("in", { x: 100, y: 176, size: 66 }, "pocket", 76, 28)],
    { painted: false, id: "pocket" },
  ),
  place(
    "props/book",
    { en: "book", nl: "boek", article: "het" },
    ["keys"],
    [way("under", { x: 100, y: 192, size: 100 }, "raise", 0, 24)],
    { painted: false },
  ),
  place(
    "props/sofa",
    { en: "cushion", nl: "kussen", article: "het" },
    ["keys"],
    [way("under", { x: 100, y: 150, size: 62 }, "cushion", 0, 22)],
    { id: "cushion" },
  ),
];

/** Every way to hide, with its place. */
export const hidingWays: { place: Place; way: Way }[] = places.flatMap((p) =>
  p.ways.map((w) => ({ place: p, way: w })),
);

/** The ways to hide in one room. */
export function roomWays(room: RoomId): { place: Place; way: Way }[] {
  return hidingWays.filter((h) => h.place.rooms.includes(room));
}

function pick<T>(options: T[], random: () => number): T | undefined {
  return options[Math.floor(random() * options.length)];
}

/** The room for the next search: the one chosen, or a different one each time. */
export function nextRoom(
  choice: RoomId | "all",
  random: () => number = Math.random,
  last?: RoomId,
): RoomId {
  if (choice !== "all") return choice;
  const others = ROOMS.filter((r) => r.id !== last);
  return (pick(others, random) as Room).id;
}

export type Paint = "red" | "blue" | "yellow" | "green";
export const PAINTS: Paint[] = ["red", "blue", "yellow", "green"];
const COLOUR: Record<Paint, { en: string; nl: string }> = {
  red: { en: "red", nl: "rode" },
  blue: { en: "blue", nl: "blauwe" },
  yellow: { en: "yellow", nl: "gele" },
  green: { en: "green", nl: "groene" },
};

/** Who hides where Bunny, or the lost thing, is not, and pops out instead. */
export interface Friend {
  icon: string;
  clip: string;
}

export const friends: Friend[] = [
  "cat",
  "dog",
  "duck",
  "mouse",
  "frog",
  "chicken",
  "pig",
  "owl",
].map((name) => ({ icon: `animals/${name}`, clip: name }));

export const BUNNY = "toys/bunny";

/** One hiding place on the screen: what it is, its colour, and who is in it. */
export interface Spot {
  place: Place;
  way: Way;
  paint: Paint;
  /** Whoever is looked for (Bunny, or the lost thing), or a friend. */
  who: Friend | "bunny";
}

/** A round has six searches. */
export const TURNS = 6;

/** 1: two places and Bunny peeks out. 2: three, one of each word. 3: two of a kind, in colours. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const RELATIONS: Relation[] = ["in", "under", "behind", "on"];

export type Pick = { kind: "found"; spot: Spot } | { kind: "empty"; spot: Spot };

/** One search for Bunny, or for a lost thing. In the spots, "bunny" marks either. */
export class Search {
  readonly spots: Spot[];
  readonly bunny: number;
  private readonly opened = new Set<number>();
  private bunnyFound = false;

  readonly room: Room;
  /** What is lost, in a stage where a thing is looked for instead of Bunny. */
  readonly thing?: Thing;

  /**
   * `avoid` is the place Bunny hid last time, so it hides somewhere new. The search is in
   * `room`, or in any room. Where things get lost, `thing` is lost, or any thing.
   */
  constructor(
    readonly level: Level,
    random: () => number = Math.random,
    avoid?: string,
    room?: RoomId,
    thing?: Thing,
  ) {
    this.room = ROOMS.find((r) => r.id === room) ?? (pick(ROOMS, random) as Room);
    if (this.room.lost) this.thing = thing ?? (pick(THINGS, random) as Thing);
    const here = this.room.id;
    const hidingWays = roomWays(here);
    type Hiding = { place: Place; way: Way };
    const any = (options: Hiding[]): Hiding => pick(options, random) as Hiding;
    let chosen: Hiding[];
    let bunnyAt: number[];
    if (level === 1) {
      const [first] = shuffle(hidingWays, random) as [Hiding];
      chosen = [first, any(hidingWays.filter((h) => h.place !== first.place))];
      bunnyAt = [0, 1];
    } else if (level === 2) {
      // Three of the words, each at its own place.
      chosen = [];
      for (const relation of shuffle(RELATIONS, random)) {
        const used = chosen.map((h) => h.place);
        const options = hidingWays.filter(
          (h) => h.way.relation === relation && !used.includes(h.place),
        );
        if (chosen.length < 3 && options.length > 0) chosen.push(any(options));
      }
      bunnyAt = [0, 1, 2];
    } else {
      // Two alike places, told apart by their colour.
      const painted = hidingWays.filter((h) => h.place.painted);
      const fresh = painted.filter((h) => h.place.id !== avoid);
      const pair = any(fresh.length > 0 ? fresh : painted);
      const other = any(
        hidingWays.filter((h) => h.way.relation !== pair.way.relation && h.place !== pair.place),
      );
      chosen = [pair, pair, other];
      bunnyAt = [0, 1];
    }
    // Bunny does not hide in the same place twice in a row, if it can help it.
    const allowed = bunnyAt.filter((i) => chosen[i]?.place.id !== avoid);
    const options = allowed.length > 0 ? allowed : bunnyAt;
    const bunnyIndex = options[Math.floor(random() * options.length)] as number;
    const paints = shuffle(PAINTS, random);
    const others = shuffle(friends, random);
    const spots = chosen.map(
      (h, i): Spot => ({
        place: h.place,
        way: h.way,
        paint: paints[i] as Paint,
        who: i === bunnyIndex ? "bunny" : (others[i] as Friend),
      }),
    );
    const order = shuffle(
      spots.map((_, i) => i),
      random,
    );
    this.spots = order.map((i) => spots[i] as Spot);
    this.bunny = order.indexOf(bunnyIndex);
  }

  get found(): boolean {
    return this.bunnyFound;
  }

  /** The places looked in so far, not counting Bunny's. */
  get emptied(): number[] {
    return [...this.opened].filter((i) => i !== this.bunny);
  }

  isOpen(index: number): boolean {
    return this.opened.has(index) || (index === this.bunny && this.bunnyFound);
  }

  /** Looks in a place. Undefined once Bunny is found. */
  pick(index: number): Pick | undefined {
    const spot = this.spots[index];
    if (!spot || this.bunnyFound) return undefined;
    this.opened.add(index);
    if (spot.who === "bunny") {
      this.bunnyFound = true;
      return { kind: "found", spot };
    }
    return { kind: "empty", spot };
  }

  /** Hides Bunny again, leaving the places already looked in open. */
  unfind(): void {
    this.bunnyFound = false;
    this.opened.delete(this.bunny);
  }

  /** Closes every place again. */
  close(): void {
    this.bunnyFound = false;
    this.opened.clear();
  }
}

const RELATION_NL: Record<Relation, string> = {
  in: "in",
  under: "onder",
  behind: "achter",
  on: "op",
};

/** "the box", "the blue box" / "de doos", "de blauwe doos". Only painted places have a colour. */
export function placeText(spot: Spot, withColour: boolean): Text {
  const { noun } = spot.place;
  const colour = COLOUR[spot.paint];
  return withColour && spot.place.painted
    ? { en: `the ${colour.en} ${noun.en}`, nl: `${noun.article} ${colour.nl} ${noun.nl}` }
    : { en: `the ${noun.en}`, nl: `${noun.article} ${noun.nl}` };
}

/** "under the table" / "onder de tafel". */
export function whereText(spot: Spot, withColour: boolean): Text {
  const the = placeText(spot, withColour);
  return {
    en: `${spot.way.relation} ${the.en}`,
    nl: `${RELATION_NL[spot.way.relation]} ${the.nl}`,
  };
}

const bunnySpot = (search: Search): Spot => search.spots[search.bunny] as Spot;

const capital = (text: string) => text.replace(/^./, (c) => c.toUpperCase());

/** The words for a lost thing: "the keys", "are", "were", "they" and their Dutch. */
function thingWords(thing: Thing) {
  const { en, nl } = thing.plural;
  return {
    the: { en: `the ${thing.name.en}`, nl: `de ${thing.name.nl}` },
    /** "The keys are lost", "Where are the keys?" / "De sleutels zijn kwijt", "Waar zijn..." */
    is: { en: en ? "are" : "is", nl: nl ? "zijn" : "is" },
    /** "The keys are under something" / "De sleutels zitten ergens onder". */
    sits: { en: en ? "are" : "is", nl: nl ? "zitten" : "zit" },
    was: { en: en ? "were" : "was", nl: nl ? "zaten" : "zat" },
    /** Every lost thing takes "de", so it is "hij" in Dutch. */
    it: { en: en ? "they" : "it", nl: nl ? "ze" : "hij" },
  };
}

/** The adult's clue while the child looks: more words, and less to see, as it gets harder. */
export function clueText(search: Search): Text {
  const spot = bunnySpot(search);
  if (search.thing) {
    const w = thingWords(search.thing);
    if (search.level === 1) {
      return {
        en: `Oh no, ${w.the.en} ${w.is.en} lost! Can you see ${w.the.en}?`,
        nl: `Oh nee, ${w.the.nl} ${w.is.nl} kwijt! Zie jij ${w.the.nl}?`,
      };
    }
    const where =
      search.level === 2
        ? { en: `${spot.way.relation} something`, nl: `ergens ${RELATION_NL[spot.way.relation]}` }
        : whereText(spot, true);
    return {
      en: `${capital(w.the.en)} ${w.sits.en} ${where.en}. Where ${w.is.en} ${w.the.en}?`,
      nl: `${capital(w.the.nl)} ${w.sits.nl} ${where.nl}. Waar ${w.is.nl} ${w.the.nl}?`,
    };
  }
  if (search.level === 1) {
    const room = search.room.name;
    return {
      en: `Bunny is hiding in the ${room.en}! Can you see Bunny?`,
      nl: `Konijntje verstopt zich in de ${room.nl}! Zie jij Konijntje?`,
    };
  }
  if (search.level === 2) {
    return {
      en: `Bunny is ${spot.way.relation} something. Where's Bunny?`,
      nl: `Konijntje zit ergens ${RELATION_NL[spot.way.relation]}. Waar is Konijntje?`,
    };
  }
  const where = whereText(spot, true);
  return {
    en: `Bunny is ${where.en}. Where's Bunny?`,
    nl: `Konijntje zit ${where.nl}. Waar is Konijntje?`,
  };
}

/** When a place has a friend in it instead. */
export function emptyText(spot: Spot): Text {
  const where = whereText(spot, false);
  return {
    en: `Not ${where.en}! Who is that?`,
    nl: `Niet ${where.nl}! Wie is dat?`,
  };
}

/** Found: the thing's word first, as the star of the moment. */
export function foundText(search: Search): Text {
  const spot = bunnySpot(search);
  const where = whereText(spot, search.level === 3);
  if (search.thing) {
    const w = thingWords(search.thing);
    return {
      en: `${capital(w.the.en)}! Peekaboo! ${capital(w.it.en)} ${w.was.en} ${where.en}. Where ${w.was.en} ${w.the.en}?`,
      nl: `${capital(w.the.nl)}! Kiekeboe! ${capital(w.it.nl)} ${w.was.nl} ${where.nl}. Waar ${w.was.nl} ${w.the.nl}?`,
    };
  }
  const doing = spot.way.doing;
  return {
    en: `Peekaboo! Bunny was ${doing ? `${doing.en} ` : ""}${where.en}! Where was Bunny?`,
    nl: `Kiekeboe! Konijntje ${doing ? doing.nl : "zat"} ${where.nl}! Waar zat Konijntje?`,
  };
}

/** The picture of whoever is looked for: Bunny, or the lost thing. */
export function soughtIcon(search: Search): string {
  return search.thing?.icon ?? BUNNY;
}

/**
 * The next search of a round: in the stage chosen, or the next stage in turn, with Bunny
 * somewhere new, and the next lost thing from `things`, unless `keep` is lost again.
 */
export function nextSearch(
  level: Level,
  choice: RoomId | "all",
  things: Deck<Thing>,
  before?: Search,
  random: () => number = Math.random,
  keep?: Thing,
): Search {
  const avoid = before?.spots[before.bunny]?.place.id;
  const room = nextRoom(choice, random, before?.room.id);
  let thing = keep;
  if (!thing && ROOMS.find((r) => r.id === room)?.lost) {
    thing = things.upcoming()[0] as Thing;
    things.deal([thing]);
  }
  return new Search(level, random, avoid, room, thing);
}
