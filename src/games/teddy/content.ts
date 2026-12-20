import type { Text } from "../../lib/text";

/** Where on Teddy a thing goes. A wrong pick goes where the right one would. */
export type Slot =
  "above" | "head" | "eyes" | "neck" | "hand" | "lap" | "cover" | "feet" | "behind";

export interface Item {
  icon: string;
  /** With its article, as the adult would say it: "an umbrella", "boots". */
  word: Text;
  /** A funny sound when it is picked by mistake, instead of the boing. */
  clip?: string;
}

/** One thing Teddy needs, and what to offer beside it. */
export interface Need {
  item: Item;
  slot: Slot;
  /** Obviously wrong, for the easiest level. */
  silly: Item;
  /** Wrong, but alike in some way, for the harder levels. */
  close: Item;
  /** The adult's question while the child chooses. */
  ask: Text;
  /** The adult's question once it is on. */
  why: Text;
}

export type Weather = "rain" | "snow" | "sun" | "hungry" | "sleepy" | "muddy";

/** Teddy's trouble, and the two things that fix it. */
export interface Situation {
  weather: Weather;
  /** Plays as the trouble starts, and again on a wrong pick. */
  clip?: string;
  /** Plays once Teddy is all right. */
  fixed?: string;
  needs: [Need, Need];
  /** For the adult once everything is on. */
  done: Text;
}

/** A round visits each Teddy once. */
export const TURNS = 6;

/** 1: the right thing or a silly one. 2: or a thing like it. 3: two things in a row. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const item = (icon: string, en: string, nl: string, clip?: string): Item => ({
  icon,
  word: { en, nl },
  ...(clip ? { clip } : {}),
});

export const ITEMS = {
  umbrella: item("props/umbrella", "an umbrella", "een paraplu"),
  boots: item("props/boots", "boots", "laarzen"),
  woollyHat: item("props/woolly-hat", "a woolly hat", "een muts"),
  scarf: item("props/scarf", "a scarf", "een sjaal"),
  sunglasses: item("props/sunglasses", "sunglasses", "een zonnebril"),
  cup: item("props/cup", "a cup", "een beker"),
  bowl: item("props/bowl", "a bowl", "een kom"),
  spoon: item("props/spoon", "a spoon", "een lepel"),
  pillow: item("props/pillow", "a pillow", "een kussen"),
  blanket: item("props/blanket", "a blanket", "een deken"),
  soap: item("props/soap", "soap", "zeep"),
  towel: item("props/towel", "a towel", "een handdoek"),
  banana: item("food/banana", "a banana", "een banaan"),
  fish: item("food/fish", "a fish", "een vis"),
  carrot: item("food/carrot", "a carrot", "een wortel"),
  bone: item("food/bone", "a bone", "een bot"),
  apple: item("food/apple", "an apple", "een appel"),
  cheese: item("food/cheese", "cheese", "kaas"),
  ball: item("toys/ball", "a ball", "een bal", "ball"),
  clock: item("props/clock", "a clock", "een wekker", "alarm-clock"),
} satisfies Record<string, Item>;

const I = ITEMS;

const need = (item: Item, slot: Slot, silly: Item, close: Item, ask: Text, why: Text): Need => ({
  item,
  slot,
  silly,
  close,
  ask,
  why,
});

const WHAT = { en: "What does Teddy need?", nl: "Wat heeft Teddy nodig?" };
const both = (en: string, nl: string): Text => ({ en: `${en} ${WHAT.en}`, nl: `${nl} ${WHAT.nl}` });

export const situations: Situation[] = [
  {
    weather: "rain",
    clip: "rain",
    needs: [
      need(I.umbrella, "above", I.banana, I.woollyHat, both("Oh no, rain!", "Oh nee, regen!"), {
        en: "Why does Teddy need an umbrella?",
        nl: "Waarom heeft Teddy een paraplu nodig?",
      }),
      need(
        I.boots,
        "feet",
        I.fish,
        I.scarf,
        { en: "Look, puddles! What else?", nl: "Kijk, plassen! Wat nog meer?" },
        { en: "What do boots do in puddles?", nl: "Wat doen laarzen in plassen?" },
      ),
    ],
    done: { en: "Can Teddy jump in the puddles now?", nl: "Kan Teddy nu in de plassen springen?" },
  },
  {
    weather: "snow",
    clip: "wind",
    needs: [
      need(
        I.woollyHat,
        "head",
        I.spoon,
        I.sunglasses,
        both("Brrr, snow! Teddy is cold.", "Brrr, sneeuw! Teddy heeft het koud."),
        { en: "Why does Teddy need a hat?", nl: "Waarom heeft Teddy een muts nodig?" },
      ),
      need(
        I.scarf,
        "neck",
        I.carrot,
        I.towel,
        { en: "His neck is cold! What else?", nl: "Zijn nek is koud! Wat nog meer?" },
        { en: "Where does the scarf go?", nl: "Waar gaat de sjaal?" },
      ),
    ],
    done: { en: "Is Teddy warm now?", nl: "Heeft Teddy het nu warm?" },
  },
  {
    weather: "sun",
    fixed: "slurp",
    needs: [
      need(
        I.sunglasses,
        "eyes",
        I.bone,
        I.woollyHat,
        both("The sun is so bright!", "De zon is zo fel!"),
        { en: "Why does Teddy need sunglasses?", nl: "Waarom heeft Teddy een zonnebril nodig?" },
      ),
      need(
        I.cup,
        "hand",
        I.boots,
        I.bowl,
        { en: "Teddy is hot and thirsty!", nl: "Teddy heeft het warm en dorst!" },
        { en: "What is in the cup?", nl: "Wat zit er in de beker?" },
      ),
    ],
    done: { en: "Is Teddy hot or cold?", nl: "Heeft Teddy het warm of koud?" },
  },
  {
    weather: "hungry",
    clip: "tummy",
    needs: [
      need(
        I.bowl,
        "lap",
        I.boots,
        I.ball,
        both("Rumble rumble! Teddy is hungry.", "Rommel rommel! Teddy heeft honger."),
        { en: "What is in the bowl?", nl: "Wat zit er in de kom?" },
      ),
      need(
        I.spoon,
        "hand",
        I.umbrella,
        I.cup,
        { en: "How will Teddy eat it?", nl: "Hoe gaat Teddy het eten?" },
        { en: "What do we eat with a spoon?", nl: "Wat eten we met een lepel?" },
      ),
    ],
    done: { en: "Yum! What do you like to eat?", nl: "Lekker! Wat eet jij graag?" },
  },
  {
    weather: "sleepy",
    clip: "yawn",
    fixed: "snore",
    needs: [
      need(
        I.pillow,
        "behind",
        I.clock,
        I.ball,
        both("Yawn! Teddy is sleepy.", "Gaap! Teddy is moe."),
        { en: "Why does Teddy need a pillow?", nl: "Waarom heeft Teddy een kussen nodig?" },
      ),
      need(
        I.blanket,
        "cover",
        I.apple,
        I.towel,
        {
          en: "Teddy is cold in bed. What else?",
          nl: "Teddy heeft het koud in bed. Wat nog meer?",
        },
        { en: "Is Teddy cosy now?", nl: "Ligt Teddy nu lekker?" },
      ),
    ],
    done: {
      en: "Shhh, Teddy is sleeping. Night night, Teddy!",
      nl: "Sst, Teddy slaapt. Slaap lekker!",
    },
  },
  {
    weather: "muddy",
    fixed: "bubbles",
    needs: [
      need(
        I.soap,
        "hand",
        I.carrot,
        I.cheese,
        both("Splash! Teddy is all muddy.", "Plons! Teddy zit onder de modder."),
        { en: "What does soap do?", nl: "Wat doet zeep?" },
      ),
      need(
        I.towel,
        "hand",
        I.banana,
        I.blanket,
        { en: "Now Teddy is all wet!", nl: "Nu is Teddy helemaal nat!" },
        { en: "What do we do with a towel?", nl: "Wat doen we met een handdoek?" },
      ),
    ],
    done: {
      en: "Clean Teddy! When do you have a bath?",
      nl: "Schone Teddy! Wanneer ga jij in bad?",
    },
  },
];

export type Side = "left" | "right";

/** One choice between two things, one of them right. */
export interface Choice {
  need: Need;
  left: Item;
  right: Item;
}

/** What a level offers for a situation, in order. */
export function needsFor(situation: Situation, level: Level): Need[] {
  return level === 3 ? situation.needs : situation.needs.slice(0, 1);
}

export function wrongFor(need: Need, level: Level): Item {
  return level === 1 ? need.silly : need.close;
}

export type Pick =
  | { kind: "right"; item: Item; need: Need; done: boolean }
  | { kind: "wrong"; item: Item; need: Need };

/** One visit to Teddy: a choice for each thing he needs, in turn. */
export class Visit {
  readonly choices: Choice[];
  private index = 0;

  constructor(
    readonly situation: Situation,
    readonly level: Level,
    random: () => number = Math.random,
  ) {
    this.choices = needsFor(situation, level).map((need) => {
      const wrong = wrongFor(need, level);
      return random() < 0.5
        ? { need, left: need.item, right: wrong }
        : { need, left: wrong, right: need.item };
    });
  }

  /** Undefined once Teddy has everything. */
  get choice(): Choice | undefined {
    return this.choices[this.index];
  }

  /** The needs Teddy already has. */
  get got(): Need[] {
    return this.choices.slice(0, this.index).map((choice) => choice.need);
  }

  get done(): boolean {
    return this.index >= this.choices.length;
  }

  /** Undefined when Teddy has everything already. */
  pick(side: Side): Pick | undefined {
    const choice = this.choice;
    if (!choice) return undefined;
    const item = choice[side];
    if (item !== choice.need.item) return { kind: "wrong", item, need: choice.need };
    this.index += 1;
    return { kind: "right", item, need: choice.need, done: this.done };
  }

  /** The side the right thing is on. */
  get rightSide(): Side | undefined {
    const choice = this.choice;
    if (!choice) return undefined;
    return choice.left === choice.need.item ? "left" : "right";
  }

  /** Takes the last thing off again. Returns false when there was nothing on. */
  undo(): boolean {
    if (this.index === 0) return false;
    this.index -= 1;
    return true;
  }
}

/** "A banana? Silly! Try again." */
export function sillyText(item: Item): Text {
  const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  return {
    en: `${cap(item.word.en)}? Silly! Try again.`,
    nl: `${cap(item.word.nl ?? item.word.en)}? Gek! Probeer nog eens.`,
  };
}
