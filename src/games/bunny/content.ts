import { shuffle } from "../../lib/rounds";
import type { Text } from "../../lib/text";

/** Where Bunny can be: the words this game is about. */
export type Relation = "in" | "under" | "behind";

/** How a place opens to show who is there. */
export type Opening = "flaps" | "lift" | "part" | "none";

export interface Place {
  id: string;
  icon: string;
  relation: Relation;
  noun: { en: string; nl: string; article: "de" | "het" };
  /** Where whoever hides here sits, in the place's own 200 units: middle, feet and size. */
  hide: { x: number; y: number; size: number };
  /** How far up whoever hides here pops out when found, in the place's units. */
  rise: number;
  opening: Opening;
  /**
   * The peek at the easiest level: how far up Bunny comes for places it rises from, or
   * how much of the cover stays down (1 is closed) for the others.
   */
  peek: number;
}

const place = (
  id: string,
  relation: Relation,
  noun: Place["noun"],
  hide: Place["hide"],
  opening: Opening,
  rise: number,
  peek: number,
): Place => ({ id, icon: `props/${id}`, relation, noun, hide, rise, opening, peek });

export const places: Place[] = [
  place(
    "box",
    "in",
    { en: "box", nl: "doos", article: "de" },
    { x: 100, y: 188, size: 96 },
    "flaps",
    86,
    46,
  ),
  place(
    "basket",
    "in",
    { en: "basket", nl: "mand", article: "de" },
    { x: 100, y: 186, size: 94 },
    "none",
    80,
    30,
  ),
  place(
    "table",
    "under",
    { en: "table", nl: "tafel", article: "de" },
    { x: 100, y: 192, size: 100 },
    "lift",
    0,
    0.74,
  ),
  place(
    "bed",
    "under",
    { en: "bed", nl: "bed", article: "het" },
    { x: 108, y: 192, size: 84 },
    "lift",
    0,
    0.7,
  ),
  place(
    "sofa",
    "behind",
    { en: "sofa", nl: "bank", article: "de" },
    { x: 100, y: 156, size: 90 },
    "none",
    72,
    26,
  ),
  place(
    "curtain",
    "behind",
    { en: "curtain", nl: "gordijn", article: "het" },
    { x: 100, y: 192, size: 120 },
    "part",
    0,
    0.84,
  ),
];

export type Paint = "red" | "blue" | "yellow" | "green";
export const PAINTS: Paint[] = ["red", "blue", "yellow", "green"];
const COLOUR: Record<Paint, { en: string; nl: string }> = {
  red: { en: "red", nl: "rode" },
  blue: { en: "blue", nl: "blauwe" },
  yellow: { en: "yellow", nl: "gele" },
  green: { en: "green", nl: "groene" },
};

/** Who hides where Bunny is not, and pops out instead. */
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
  paint: Paint;
  /** Bunny, or a friend. */
  who: Friend | "bunny";
}

/** A round has six searches. */
export const TURNS = 6;

/** 1: two places and Bunny peeks out. 2: three, one of each word. 3: two of a kind, in colours. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const RELATIONS: Relation[] = ["in", "under", "behind"];

export type Pick = { kind: "found"; spot: Spot } | { kind: "empty"; spot: Spot };

/** One search for Bunny. */
export class Search {
  readonly spots: Spot[];
  readonly bunny: number;
  private readonly opened = new Set<number>();
  private bunnyFound = false;

  /** `avoid` is the place Bunny hid last time, so it hides somewhere new. */
  constructor(
    readonly level: Level,
    random: () => number = Math.random,
    avoid?: string,
  ) {
    const fresh = places.filter((p) => p.id !== avoid);
    let chosen: Place[];
    let bunnyAt: number[];
    if (level === 1) {
      chosen = shuffle(places, random).slice(0, 2);
      bunnyAt = [0, 1];
    } else if (level === 2) {
      chosen = RELATIONS.map((relation) => {
        const options = places.filter((p) => p.relation === relation);
        return options[Math.floor(random() * options.length)] as Place;
      });
      bunnyAt = [0, 1, 2];
    } else {
      const pair = shuffle(fresh, random)[0] as Place;
      const other = shuffle(
        places.filter((p) => p.relation !== pair.relation),
        random,
      )[0] as Place;
      chosen = [pair, pair, other];
      bunnyAt = [0, 1];
    }
    // Bunny does not hide in the same place twice in a row, if it can help it.
    const allowed = bunnyAt.filter((i) => chosen[i]?.id !== avoid);
    const options = allowed.length > 0 ? allowed : bunnyAt;
    const bunnyIndex = options[Math.floor(random() * options.length)] as number;
    const paints = shuffle(PAINTS, random);
    const others = shuffle(friends, random);
    const spots = chosen.map(
      (p, i): Spot => ({
        place: p,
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

const RELATION_NL: Record<Relation, string> = { in: "in", under: "onder", behind: "achter" };

/** "the box", "the blue box" / "de doos", "de blauwe doos". */
export function placeText(spot: Spot, withColour: boolean): Text {
  const { noun } = spot.place;
  const colour = COLOUR[spot.paint];
  return withColour
    ? { en: `the ${colour.en} ${noun.en}`, nl: `${noun.article} ${colour.nl} ${noun.nl}` }
    : { en: `the ${noun.en}`, nl: `${noun.article} ${noun.nl}` };
}

/** "under the table" / "onder de tafel". */
export function whereText(spot: Spot, withColour: boolean): Text {
  const the = placeText(spot, withColour);
  return {
    en: `${spot.place.relation} ${the.en}`,
    nl: `${RELATION_NL[spot.place.relation]} ${the.nl}`,
  };
}

const bunnySpot = (search: Search): Spot => search.spots[search.bunny] as Spot;

/** The adult's clue while the child looks: more words, and less to see, as it gets harder. */
export function clueText(search: Search): Text {
  const spot = bunnySpot(search);
  if (search.level === 1) {
    return {
      en: "Bunny is hiding! Can you see Bunny?",
      nl: "Konijntje verstopt zich! Zie jij Konijntje?",
    };
  }
  if (search.level === 2) {
    return {
      en: `Bunny is ${spot.place.relation} something. Where's Bunny?`,
      nl: `Konijntje zit ergens ${RELATION_NL[spot.place.relation]}. Waar is Konijntje?`,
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

export function foundText(search: Search): Text {
  const where = whereText(bunnySpot(search), search.level === 3);
  return {
    en: `Peekaboo! Bunny was ${where.en}! Where was Bunny?`,
    nl: `Kiekeboe! Konijntje zat ${where.nl}! Waar zat Konijntje?`,
  };
}
