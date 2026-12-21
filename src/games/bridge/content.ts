import { shuffle } from "../../lib/rounds";
import type { Text } from "../../lib/text";

/** How a crosser moves over: each has its own pace and bob. */
export type Gait = "walk" | "plod" | "scurry" | "creep" | "waddle" | "drive";

/** An animal or vehicle that wants to get over the river. */
export interface Crosser {
  icon: string;
  /** With its article: "the horse". */
  word: Text;
  /** How big it is on the scene, in scene units across. */
  size: number;
  /** Where its feet or wheels touch the ground, in its own 200 units from the top. */
  feet: number;
  gait: Gait;
  /** Its own sound, played when it calls and when it gets there. */
  clip?: string;
  /** Plays while it crosses, instead of footsteps made in code. */
  moving?: string;
  /** What waits on the other bank, for animals. Vehicles just want to get over. */
  treat?: { icon: string; word: Text };
  /** The adult's question once it is over. */
  done: Text;
}

/** A round has six turns. */
export const TURNS = 6;

/** 1: two bridges. 2: three bridges. 3: two gaps, one after the other. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const animal = (
  name: string,
  en: string,
  nl: string,
  size: number,
  feet: number,
  gait: Gait,
  treat: [icon: string, en: string, nl: string],
  done: Text,
  clip?: string,
  moving?: string,
): Crosser => ({
  icon: `animals/${name}`,
  word: { en, nl },
  size,
  feet,
  gait,
  treat: { icon: treat[0], word: { en: treat[1], nl: treat[2] } },
  done,
  ...(clip ? { clip } : {}),
  ...(moving ? { moving } : {}),
});

const vehicle = (
  name: string,
  en: string,
  nl: string,
  size: number,
  feet: number,
  done: Text,
  clip: string,
  moving: string,
): Crosser => ({
  icon: `vehicles/${name}`,
  word: { en, nl },
  size,
  feet,
  gait: "drive",
  clip,
  moving,
  done,
});

export const crossers: Crosser[] = [
  animal(
    "elephant",
    "the elephant",
    "de olifant",
    230,
    188,
    "plod",
    ["food/banana", "the banana", "de banaan"],
    {
      en: "The elephant has the banana! Is the elephant big or small?",
      nl: "De olifant heeft de banaan! Is de olifant groot of klein?",
    },
    "elephant",
  ),
  animal(
    "horse",
    "the horse",
    "het paard",
    210,
    188,
    "walk",
    ["food/carrot", "the carrot", "de wortel"],
    {
      en: "Crunch, a carrot! What does the horse say?",
      nl: "Knabbel, een wortel! Wat zegt het paard?",
    },
    "horse",
    "horse-walk",
  ),
  animal(
    "mouse",
    "the mouse",
    "de muis",
    130,
    164,
    "scurry",
    ["food/cheese", "the cheese", "de kaas"],
    {
      en: "Cheese for the mouse! Is the mouse big or small?",
      nl: "Kaas voor de muis! Is de muis groot of klein?",
    },
    "mouse",
  ),
  animal(
    "tortoise",
    "the tortoise",
    "de schildpad",
    160,
    174,
    "creep",
    ["food/leaves", "the leaves", "de blaadjes"],
    {
      en: "The tortoise made it! Was the tortoise fast or slow?",
      nl: "De schildpad is er! Was de schildpad snel of langzaam?",
    },
  ),
  animal(
    "zebra",
    "the zebra",
    "de zebra",
    210,
    188,
    "walk",
    ["food/grass", "the grass", "het gras"],
    {
      en: "Yum, grass! What colours is the zebra?",
      nl: "Lekker, gras! Welke kleuren heeft de zebra?",
    },
    undefined,
    "horse-walk",
  ),
  animal(
    "penguin",
    "the penguin",
    "de pinguïn",
    160,
    195,
    "waddle",
    ["food/fish", "the fish", "de vis"],
    {
      en: "A fish for the penguin! How does the penguin walk?",
      nl: "Een vis voor de pinguïn! Hoe loopt de pinguïn?",
    },
  ),
  vehicle(
    "car",
    "the car",
    "de auto",
    200,
    168,
    { en: "Beep beep! Where is the car going?", nl: "Toet toet! Waar gaat de auto naartoe?" },
    "honk-car",
    "car-go",
  ),
  vehicle(
    "fire-truck",
    "the fire truck",
    "de brandweerauto",
    220,
    170,
    {
      en: "Nee-naw! Where is the fire truck going?",
      nl: "Tatuu! Waar gaat de brandweerauto naartoe?",
    },
    "honk-fire-truck",
    "fire-truck",
  ),
  vehicle(
    "police-car",
    "the police car",
    "de politieauto",
    200,
    168,
    {
      en: "The police car is over the river! What sound does it make?",
      nl: "De politieauto is over de rivier! Welk geluid maakt hij?",
    },
    "honk-police",
    "police-car",
  ),
  vehicle(
    "train",
    "the train",
    "de trein",
    220,
    188,
    { en: "Choo choo! Who is on the train?", nl: "Tsjoek tsjoek! Wie zit er in de trein?" },
    "train-horn",
    "train-chuff",
  ),
];

export type Fit = "short" | "right" | "long";
/** Each bridge has its own colour, so the child can say "the blue one". */
export type Paint = "red" | "yellow" | "blue";
export const PAINTS: Paint[] = ["red", "yellow", "blue"];

/** A bridge waiting to be picked: its length in scene units. */
export interface Plank {
  fit: Fit;
  length: number;
  paint: Paint;
}

/** A gap in the river bank, and the bridges offered for it, left to right. */
export interface Gap {
  width: number;
  planks: Plank[];
}

/** How much shorter or longer the wrong bridges are, by level. Closer is harder. */
export const RATIOS: Record<Level, { short: number; long: number }> = {
  1: { short: 0.5, long: 1.6 },
  2: { short: 0.7, long: 1.35 },
  3: { short: 0.55, long: 1.5 },
};

/** The gaps a level can have, in scene units. */
export const WIDTHS: Record<Level, number[]> = {
  1: [180, 240, 300],
  2: [170, 210, 250],
  3: [160, 220],
};

const pickOne = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length) % items.length] as T;

/** The gaps for one turn, with their bridges in a random order. */
export function makeGaps(level: Level, random: () => number = Math.random): Gap[] {
  const plank = (fit: Fit, width: number, paint: Paint): Plank => ({
    fit,
    paint,
    length: Math.round(fit === "right" ? width : width * RATIOS[level][fit]),
  });
  const offer = (width: number, fits: Fit[]): Gap => {
    const paints = shuffle(PAINTS, random);
    return {
      width,
      planks: shuffle(fits, random).map((fit, i) => plank(fit, width, paints[i] as Paint)),
    };
  };
  const wrong = (): Fit => (random() < 0.5 ? "short" : "long");
  if (level === 1) return [offer(pickOne(WIDTHS[1], random), ["right", wrong()])];
  if (level === 2) return [offer(pickOne(WIDTHS[2], random), ["short", "right", "long"])];
  return shuffle(WIDTHS[3], random).map((width) => offer(width, ["right", wrong()]));
}

export type Pick =
  | { kind: "right"; plank: Plank; gap: Gap; done: boolean }
  | { kind: "short"; plank: Plank; gap: Gap }
  | { kind: "long"; plank: Plank; gap: Gap };

/**
 * One crosser's turn: a bridge for each gap, in turn. Each bridge that fits is fixed
 * first when `fixing`, and then the crosser goes over it the way the child chose.
 */
export class Crossing {
  readonly gaps: Gap[];
  private index = 0;
  /** For each bridge built: how many fixing steps are done. */
  private fixes: number[] = [];
  /** For each bridge built: how the crosser goes over it, once chosen. */
  private ways: (Way | "own" | undefined)[] = [];

  constructor(
    readonly crosser: Crosser,
    readonly level: Level,
    random: () => number = Math.random,
    readonly fixing = false,
  ) {
    this.gaps = makeGaps(level, random);
  }

  /** The gap to bridge now; undefined once every gap has a bridge. */
  get gap(): Gap | undefined {
    return this.gaps[this.index];
  }

  /** How many gaps have a bridge. */
  get built(): number {
    return this.index;
  }

  get done(): boolean {
    return this.index >= this.gaps.length;
  }

  pick(index: number): Pick | undefined {
    const gap = this.gap;
    const plank = gap?.planks[index];
    if (!gap || !plank) return undefined;
    if (plank.fit === "short") return { kind: "short", plank, gap };
    if (plank.fit === "long") return { kind: "long", plank, gap };
    this.fixes[this.index] = 0;
    this.ways[this.index] = undefined;
    this.index += 1;
    return { kind: "right", plank, gap, done: this.done };
  }

  /** Where the bridge that fits is waiting. */
  get rightIndex(): number | undefined {
    const index = this.gap?.planks.findIndex((plank) => plank.fit === "right");
    return index === -1 ? undefined : index;
  }

  /** Takes the last bridge away again. Returns false when there was none. */
  undo(): boolean {
    if (this.index === 0) return false;
    this.index -= 1;
    this.fixes.length = this.index;
    this.ways.length = this.index;
    return true;
  }

  /** How many fixing steps the newest bridge has had. */
  get fixed(): number {
    return this.index === 0 ? 0 : (this.fixes[this.index - 1] ?? 0);
  }

  /** The newest bridge is in, but nobody may cross until it is fixed. */
  get needsFix(): boolean {
    return this.fixing && this.index > 0 && this.fixed < FIXES.length;
  }

  /** The next fixing step on the newest bridge, done; undefined when there is none. */
  fix(): Fix | undefined {
    if (!this.needsFix) return undefined;
    const step = FIXES[this.fixed];
    this.fixes[this.index - 1] = this.fixed + 1;
    return step;
  }

  /** Every fixing step at once, when the adult moves on. */
  fixAll(): void {
    while (this.fix());
  }

  /** The newest bridge wobbly again, from before the first step. */
  unfix(): void {
    if (this.index > 0) this.fixes[this.index - 1] = 0;
  }

  /** How the crosser goes over the newest bridge; undefined until chosen. */
  get way(): Way | "own" | undefined {
    return this.index === 0 ? undefined : this.ways[this.index - 1];
  }

  /** The crosser may go over the newest bridge: it is in, fixed, and not yet crossed. */
  get canGo(): boolean {
    return this.index > 0 && !this.needsFix && this.way === undefined;
  }

  /** Chooses how the crosser goes over the newest bridge. False when it may not go. */
  go(way: Way | "own"): boolean {
    if (!this.canGo) return false;
    this.ways[this.index - 1] = way;
    return true;
  }

  /** Back to before the crosser went over the newest bridge. */
  unGo(): void {
    if (this.index > 0) this.ways[this.index - 1] = undefined;
  }
}

const cap = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The adult's question while the child chooses. */
export function askText(crossing: Crossing): Text {
  const { crosser } = crossing;
  if (crossing.built > 0) {
    return { en: "One more gap! Which bridge fits now?", nl: "Nog een gat! Welke brug past nu?" };
  }
  const nl = crosser.word.nl ?? crosser.word.en;
  const wants = crosser.treat
    ? {
        en: `${cap(crosser.word.en)} wants ${crosser.treat.word.en}!`,
        nl: `${cap(nl)} wil ${crosser.treat.word.nl ?? crosser.treat.word.en}!`,
      }
    : {
        en: `${cap(crosser.word.en)} wants to go over the river.`,
        nl: `${cap(nl)} wil over de rivier.`,
      };
  return {
    en: `${wants.en} Which bridge fits?`,
    nl: `${wants.nl} Welke brug past?`,
  };
}

/** What the adult reads when a bridge does not fit. */
export function missText(fit: "short" | "long"): Text {
  return fit === "short"
    ? { en: "Too short! Splash! Try again.", nl: "Te kort! Plons! Probeer nog eens." }
    : {
        en: "Too long! It doesn't fit. Try again.",
        nl: "Te lang! Hij past niet. Probeer nog eens.",
      };
}

/** The adult's question once the bridge fits: about the ones that did not. */
export function whyText(gap: Gap): Text {
  const wrong = new Set(gap.planks.map((plank) => plank.fit));
  if (wrong.has("short") && wrong.has("long")) {
    return {
      en: "Just right! Which one was too long? And too short?",
      nl: "Precies goed! Welke was te lang? En te kort?",
    };
  }
  return wrong.has("short")
    ? { en: "Just right! Which one was too short?", nl: "Precies goed! Welke was te kort?" }
    : { en: "Just right! Which one was too long?", nl: "Precies goed! Welke was te lang?" };
}

// ---- Stages: the weather, or a bridge that needs fixing ----

/** Where a turn happens: in the sun, the rain or at night, or with a bridge to fix. */
export type Stage = "sunny" | "rain" | "night" | "fix";

/** In the order "Every stage, in turn" goes through them. */
export const STAGES: { id: Stage; name: Text }[] = [
  { id: "sunny", name: { en: "Sunny", nl: "Zonnig" } },
  { id: "rain", name: { en: "Rain", nl: "Regen" } },
  { id: "night", name: { en: "Night", nl: "Nacht" } },
  { id: "fix", name: { en: "Fix it", nl: "Repareren" } },
];

/** The stage of a turn, counted from 0: the one chosen, or each in turn. */
export function stageOf(choice: Stage | "all", turn: number): Stage {
  if (choice !== "all") return choice;
  const index = ((turn % STAGES.length) + STAGES.length) % STAGES.length;
  return (STAGES[index] as (typeof STAGES)[number]).id;
}

// ---- Fixing the bridge: one press for each tool ----

export type Tool = "hammer" | "screw" | "nut";

export interface Fix {
  tool: Tool;
  icon: string;
  /** For the phone remote's button. */
  name: Text;
  /** What the adult says while this tool waits. */
  ask: Text;
}

export const FIXES: Fix[] = [
  {
    tool: "hammer",
    icon: "props/hammer",
    name: { en: "Hammer", nl: "Hamer" },
    ask: {
      en: "The bridge is wobbly! Bang it with the hammer.",
      nl: "De brug wiebelt! Timmer erop met de hamer.",
    },
  },
  {
    tool: "screw",
    icon: "props/screw",
    name: { en: "Screw", nl: "Schroef" },
    ask: { en: "Bang bang! Now turn the screw.", nl: "Bam bam! Nu de schroef draaien." },
  },
  {
    tool: "nut",
    icon: "props/nut",
    name: { en: "Nut", nl: "Moer" },
    ask: { en: "Turn, turn! Now put the nut on.", nl: "Draai, draai! Nu de moer erop." },
  },
];

// ---- Walk, run or march ----

/** How the child chose the crosser goes over; "own" is its usual way, when skipped. */
export type Way = "walk" | "run" | "march";
export const WAYS: Way[] = ["walk", "run", "march"];

const isVehicle = (crosser: Crosser) => crosser.gait === "drive";

/** The names of the three ways, left to right, for the phone and the cards. */
export function wayNames(crosser: Crosser): Text[] {
  return isVehicle(crosser)
    ? [
        { en: "Slowly", nl: "Langzaam" },
        { en: "Fast", nl: "Snel" },
        { en: "Honk", nl: "Toeter" },
      ]
    : [
        { en: "Walk", nl: "Lopen" },
        { en: "Run", nl: "Rennen" },
        { en: "March", nl: "Marcheren" },
      ];
}

/** The adult's question once the bridge is in, and fixed if it had to be. */
export function wayText(crosser: Crosser, fixed: boolean): Text {
  const nl = crosser.word.nl ?? crosser.word.en;
  const lead = fixed ? { en: "Fixed!", nl: "Gemaakt!" } : { en: "It fits!", nl: "Hij past!" };
  return isVehicle(crosser)
    ? {
        en: `${lead.en} Should ${crosser.word.en} go slowly, go fast, or honk and go?`,
        nl: `${lead.nl} Moet ${nl} langzaam rijden, snel rijden, of toeteren?`,
      }
    : {
        en: `${lead.en} Should ${crosser.word.en} walk, run or march?`,
        nl: `${lead.nl} Moet ${nl} lopen, rennen of marcheren?`,
      };
}
