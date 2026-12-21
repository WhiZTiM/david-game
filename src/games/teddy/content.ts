import { Deck } from "../../lib/rounds";
import type { Text } from "../../lib/text";

/** Where on Teddy, or near him, a thing goes. A wrong pick goes where the right one would. */
export type Slot =
  | "above"
  | "head"
  | "eyes"
  | "neck"
  | "body"
  | "hand"
  | "lap"
  | "cover"
  | "feet"
  | "behind"
  | "under"
  | "side"
  | "lamp"
  | "window"
  | "car-wheel"
  | "car-screw"
  | "car-bang";

export interface Item {
  icon: string;
  /** With its article, as the adult would say it: "an umbrella", "boots". */
  word: Text;
  /** A funny sound when it is picked by mistake, instead of the boing. */
  clip?: string;
  /** Drawn twice, side by side, such as socks: one for each foot. */
  pair?: boolean;
}

/** One thing Teddy needs, and what to offer beside it. */
export interface Need {
  item: Item;
  /** Other things that help just as well; a visit offers one of them, or the item. */
  or?: Item[];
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

/** The kind of trouble Teddy is in. */
export type Weather =
  | "rain"
  | "snow"
  | "sun"
  | "hungry"
  | "sleepy"
  | "muddy"
  | "cold"
  | "cold-feet"
  | "breakfast"
  | "dinner"
  | "thirsty"
  | "birthday"
  | "snack"
  | "toilet"
  | "dark"
  | "cant-see"
  | "crumbs"
  | "bored"
  | "toy-car";

/** A part of the day, offered in the menu. */
export type Stage = "morning" | "daytime" | "evening";

/** The adult's choice: one part of the day, or all of them in turn. */
export type StageChoice = Stage | "all";

export const STAGES: { id: Stage; name: Text }[] = [
  { id: "morning", name: { en: "Morning", nl: "Ochtend" } },
  { id: "daytime", name: { en: "Daytime", nl: "Overdag" } },
  { id: "evening", name: { en: "Evening", nl: "Avond" } },
];

/** Teddy's trouble, and the things that fix it, in order. */
export interface Situation {
  weather: Weather;
  stage: Stage;
  /** Plays as the trouble starts, and again on a wrong pick. */
  clip?: string;
  /** One to three things. The hardest level asks for all of them, the others for the first. */
  needs: [Need, ...Need[]];
  /** For the adult once everything is on. */
  done: Text;
}

/** A round visits each Teddy once. */
export const TURNS = 6;

/** 1: the right thing or a silly one. 2: or a thing like it. 3: the things in a row. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const item = (icon: string, en: string, nl: string, clip?: string): Item => ({
  icon,
  word: { en, nl },
  ...(clip ? { clip } : {}),
});
const pair = (icon: string, en: string, nl: string): Item => ({
  ...item(icon, en, nl),
  pair: true,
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
  fork: item("props/fork", "a fork", "een vork"),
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
  jacket: item("props/jacket", "a jacket", "een jas"),
  trousers: item("props/trousers", "trousers", "een broek"),
  socks: pair("props/sock", "socks", "sokken"),
  sock: item("props/sock", "a sock", "een sok"),
  shoes: pair("props/shoe", "shoes", "schoenen"),
  shoe: item("props/shoe", "a shoe", "een schoen"),
  glasses: item("props/glasses", "glasses", "een bril"),
  egg: item("food/egg", "an egg", "een ei"),
  meat: item("food/drumstick", "meat", "vlees"),
  milk: item("food/milk", "milk", "melk"),
  cake: item("food/cake", "a cake", "een taart"),
  cookie: item("food/cookie", "a cookie", "een koekje"),
  orange: item("food/orange", "an orange", "een sinaasappel"),
  watermelon: item("food/watermelon", "watermelon", "watermeloen"),
  potty: item("props/potty", "the potty", "het potje"),
  toiletPaper: item("props/toilet-paper", "toilet paper", "wc-papier"),
  bucket: item("props/bucket", "a bucket", "een emmer"),
  light: item("props/light-bulb", "the light", "de lamp"),
  moon: item("scenery/moon", "the moon", "de maan"),
  vacuum: item("props/vacuum-cleaner", "the vacuum cleaner", "de stofzuiger"),
  book: item("props/book", "a book", "een boek"),
  crayons: item("props/crayon", "crayons", "krijtjes"),
  wheel: item("props/wheel", "a wheel", "een wiel"),
  screw: item("props/screw", "a screw", "een schroef"),
  hammer: item("props/hammer", "a hammer", "een hamer"),
  phone: item("props/phone", "a phone", "een telefoon"),
  pen: item("props/pen", "a pen", "een pen"),
  toothbrush: item("props/toothbrush", "a toothbrush", "een tandenborstel"),
} satisfies Record<string, Item>;

const I = ITEMS;

const need = (
  item: Item | [Item, ...Item[]],
  slot: Slot,
  silly: Item,
  close: Item,
  ask: Text,
  why: Text,
): Need => {
  const [first, ...or] = Array.isArray(item) ? item : [item];
  return { item: first, ...(or.length > 0 ? { or } : {}), slot, silly, close, ask, why };
};

const WHAT = { en: "What does Teddy need?", nl: "Wat heeft Teddy nodig?" };
const both = (en: string, nl: string): Text => ({ en: `${en} ${WHAT.en}`, nl: `${nl} ${WHAT.nl}` });

export const situations: Situation[] = [
  // Morning
  {
    weather: "cold-feet",
    stage: "morning",
    needs: [
      need(
        I.socks,
        "feet",
        I.woollyHat,
        I.trousers,
        both(
          "Good morning! Brrr, Teddy has cold feet.",
          "Goedemorgen! Brrr, Teddy heeft koude voeten.",
        ),
        { en: "Where do socks go?", nl: "Waar gaan sokken?" },
      ),
      need(
        I.shoes,
        "feet",
        I.glasses,
        I.jacket,
        { en: "Teddy wants to go out. What else?", nl: "Teddy wil naar buiten. Wat nog meer?" },
        { en: "Where are your shoes?", nl: "Waar zijn jouw schoenen?" },
      ),
    ],
    done: { en: "Warm feet! Can you stamp your feet?", nl: "Warme voeten! Kun jij stampen?" },
  },
  {
    weather: "breakfast",
    stage: "morning",
    clip: "tummy",
    needs: [
      need(
        I.egg,
        "lap",
        I.sock,
        I.ball,
        both("Rumble rumble! Teddy wants breakfast.", "Rommel rommel! Teddy wil ontbijten."),
        { en: "What is in the egg cup?", nl: "Wat zit er in het eierdopje?" },
      ),
      need(
        I.spoon,
        "hand",
        I.phone,
        I.toothbrush,
        { en: "How will Teddy eat his egg?", nl: "Hoe eet Teddy zijn ei?" },
        { en: "Tap tap! What do you eat for breakfast?", nl: "Tik tik! Wat eet jij als ontbijt?" },
      ),
    ],
    done: { en: "Yum! Is Teddy full now?", nl: "Lekker! Zit Teddy nu vol?" },
  },
  {
    weather: "cold",
    stage: "morning",
    clip: "wind",
    needs: [
      need(
        I.jacket,
        "body",
        I.watermelon,
        I.towel,
        both("Brrr! It is cold outside.", "Brrr! Het is koud buiten."),
        { en: "Why does Teddy need a jacket?", nl: "Waarom heeft Teddy een jas nodig?" },
      ),
      need(
        I.woollyHat,
        "head",
        I.sock,
        I.bucket,
        { en: "His ears are cold! What else?", nl: "Zijn oren zijn koud! Wat nog meer?" },
        { en: "Where does the hat go?", nl: "Waar gaat de muts?" },
      ),
    ],
    done: { en: "Warm and cosy! Shall we go outside?", nl: "Lekker warm! Gaan we naar buiten?" },
  },
  {
    weather: "thirsty",
    stage: "morning",
    needs: [
      need(I.milk, "hand", I.hammer, I.soap, both("Teddy is thirsty.", "Teddy heeft dorst."), {
        en: "What is in the bottle?",
        nl: "Wat zit er in de fles?",
      }),
    ],
    done: { en: "Gulp gulp! What do you like to drink?", nl: "Klok klok! Wat drink jij graag?" },
  },
  {
    weather: "rain",
    stage: "morning",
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
    stage: "morning",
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

  // Daytime
  {
    weather: "sun",
    stage: "daytime",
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
    weather: "snack",
    stage: "daytime",
    clip: "tummy",
    needs: [
      need(
        [I.cookie, I.orange, I.banana, I.watermelon],
        "hand",
        I.shoe,
        I.ball,
        both("Teddy wants a snack.", "Teddy wil iets lekkers."),
        { en: "Yum! What is Teddy eating?", nl: "Mmm! Wat eet Teddy?" },
      ),
    ],
    done: { en: "Munch munch! What snack do you like?", nl: "Smikkel! Wat eet jij graag?" },
  },
  {
    weather: "bored",
    stage: "daytime",
    needs: [
      need(
        [I.book, I.crayons],
        "lap",
        I.potty,
        I.pillow,
        both("Sigh. Teddy is bored.", "Zucht. Teddy verveelt zich."),
        { en: "What is Teddy doing now?", nl: "Wat doet Teddy nu?" },
      ),
    ],
    done: { en: "Happy Teddy! What do you like to play?", nl: "Blije Teddy! Wat speel jij graag?" },
  },
  {
    weather: "toy-car",
    stage: "daytime",
    needs: [
      need(
        I.wheel,
        "car-wheel",
        I.banana,
        I.cookie,
        both("Oh no! Teddy's car lost a wheel.", "Oh nee! Teddy's auto is een wiel kwijt."),
        { en: "Where does the wheel go?", nl: "Waar gaat het wiel?" },
      ),
      need(
        I.screw,
        "car-screw",
        I.fish,
        I.carrot,
        { en: "Wobble wobble! What else?", nl: "Wiebel wiebel! Wat nog meer?" },
        { en: "Turn, turn! What does a screw do?", nl: "Draaien! Wat doet een schroef?" },
      ),
      need(
        I.hammer,
        "car-bang",
        I.sock,
        I.spoon,
        { en: "Make it strong! What else?", nl: "Goed vastmaken! Wat nog meer?" },
        { en: "Bang bang! Can you bang too?", nl: "Bam bam! Kun jij ook timmeren?" },
      ),
    ],
    done: { en: "Vroom! Teddy's car can go again!", nl: "Broem! Teddy's auto rijdt weer!" },
  },
  {
    weather: "toilet",
    stage: "daytime",
    needs: [
      need(
        I.potty,
        "under",
        I.cake,
        I.bucket,
        both("Oh! Teddy needs a wee.", "Oh! Teddy moet plassen."),
        { en: "Where does Teddy do a wee?", nl: "Waar plast Teddy?" },
      ),
      need(
        I.toiletPaper,
        "hand",
        I.phone,
        I.towel,
        { en: "All done! What else?", nl: "Klaar! Wat nog meer?" },
        { en: "What do we do after the potty?", nl: "Wat doen we na het potje?" },
      ),
    ],
    done: { en: "Well done, Teddy! Now wash your hands.", nl: "Goed zo, Teddy! Nu handen wassen." },
  },
  {
    weather: "hungry",
    stage: "daytime",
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
        I.fork,
        { en: "How will Teddy eat it?", nl: "Hoe gaat Teddy het eten?" },
        { en: "What do we eat with a spoon?", nl: "Wat eten we met een lepel?" },
      ),
    ],
    done: { en: "Yum! What do you like to eat?", nl: "Lekker! Wat eet jij graag?" },
  },
  {
    weather: "birthday",
    stage: "daytime",
    needs: [
      need(
        I.cake,
        "lap",
        I.boots,
        I.toiletPaper,
        both("It is Teddy's birthday!", "Teddy is jarig!"),
        { en: "What is on the cake?", nl: "Wat staat er op de taart?" },
      ),
    ],
    done: {
      en: "Happy birthday, Teddy! Can you blow out the candle?",
      nl: "Hoera, Teddy is jarig! Kun jij de kaars uitblazen?",
    },
  },

  // Evening
  {
    weather: "dinner",
    stage: "evening",
    clip: "tummy",
    needs: [
      need(
        I.meat,
        "lap",
        I.shoe,
        I.bone,
        both("Dinner time! Teddy is hungry.", "Etenstijd! Teddy heeft honger."),
        { en: "What is Teddy eating?", nl: "Wat eet Teddy?" },
      ),
      need(
        I.fork,
        "hand",
        I.ball,
        I.pen,
        { en: "How will Teddy eat his meat?", nl: "Hoe eet Teddy zijn vlees?" },
        { en: "What do we eat with a fork?", nl: "Wat eten we met een vork?" },
      ),
    ],
    done: { en: "Yum! What do you eat for dinner?", nl: "Lekker! Wat eet jij als avondeten?" },
  },
  {
    weather: "crumbs",
    stage: "evening",
    needs: [
      need(
        I.vacuum,
        "side",
        I.book,
        I.umbrella,
        both("Oops! Cookie crumbs everywhere.", "Oeps! Overal kruimels van het koekje."),
        { en: "Vroom! Where did the crumbs go?", nl: "Vroem! Waar zijn de kruimels?" },
      ),
    ],
    done: {
      en: "All clean! Who vacuums at your house?",
      nl: "Alles schoon! Wie stofzuigt er bij jou thuis?",
    },
  },
  {
    weather: "muddy",
    stage: "evening",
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
  {
    weather: "dark",
    stage: "evening",
    needs: [
      need(I.light, "lamp", I.fish, I.egg, both("Oh, it is so dark!", "Oh, het is zo donker!"), {
        en: "Click! What does the light do?",
        nl: "Klik! Wat doet de lamp?",
      }),
      need(
        I.moon,
        "window",
        I.shoe,
        I.banana,
        {
          en: "Look out of the window. What is in the sky at night?",
          nl: "Kijk uit het raam. Wat zie je 's nachts in de lucht?",
        },
        { en: "What is next to the moon?", nl: "Wat staat er naast de maan?" },
      ),
    ],
    done: {
      en: "Twinkle twinkle! Can you see the moon tonight?",
      nl: "Twinkel twinkel! Zie jij vanavond de maan?",
    },
  },
  {
    weather: "cant-see",
    stage: "evening",
    needs: [
      need(
        I.glasses,
        "eyes",
        I.sock,
        I.sunglasses,
        both("Teddy wants to read, but he can't see!", "Teddy wil lezen, maar hij ziet het niet!"),
        { en: "Who wears glasses?", nl: "Wie draagt er een bril?" },
      ),
      need(
        I.book,
        "lap",
        I.fish,
        I.phone,
        {
          en: "Now Teddy can see! What will he read?",
          nl: "Nu ziet Teddy het! Wat gaat hij lezen?",
        },
        { en: "What is in the book?", nl: "Wat staat er in het boek?" },
      ),
    ],
    done: { en: "Teddy can see! What can you see?", nl: "Teddy ziet het! Wat zie jij?" },
  },
  {
    weather: "sleepy",
    stage: "evening",
    clip: "yawn",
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
];

/** The troubles of a part of the day, or all of them. */
export function troublesFor(choice: StageChoice): Situation[] {
  return choice === "all" ? situations : situations.filter((s) => s.stage === choice);
}

/**
 * Deals the troubles for a round. "All day" takes one from each part of the day in
 * turn, morning, daytime, evening, so a round of six visits each part twice.
 */
export class Dealer {
  private readonly decks: Record<Stage, Deck<Situation>>;

  constructor(random: () => number = Math.random) {
    const deck = (stage: Stage) => new Deck(troublesFor(stage), random);
    this.decks = { morning: deck("morning"), daytime: deck("daytime"), evening: deck("evening") };
  }

  /** The troubles to come, each once, those not seen lately first. */
  upcoming(choice: StageChoice): Situation[] {
    if (choice !== "all") return this.decks[choice].upcoming();
    const lists = STAGES.map((stage) => this.decks[stage.id].upcoming());
    const length = Math.min(...lists.map((list) => list.length));
    return Array.from({ length }, (_, i) => lists.map((list) => list[i] as Situation)).flat();
  }

  /** Marks troubles as seen. */
  deal(seen: readonly Situation[]): void {
    for (const { id } of STAGES) {
      this.decks[id].deal(seen.filter((s) => s.stage === id));
    }
  }
}

export type Side = "left" | "right";

/** One choice between two things, one of them right. */
export interface Choice {
  need: Need;
  /** The right thing this time: the need's item, or one of the others that help as well. */
  item: Item;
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

/** Every thing that helps with a need. */
export function rightItems(need: Need): Item[] {
  return [need.item, ...(need.or ?? [])];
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
      const left = random() < 0.5;
      const items = rightItems(need);
      const item = items[Math.floor(random() * items.length)] ?? need.item;
      return left
        ? { need, item, left: item, right: wrong }
        : { need, item, left: wrong, right: item };
    });
  }

  /** Undefined once Teddy has everything. */
  get choice(): Choice | undefined {
    return this.choices[this.index];
  }

  /** The choices made already, each with the thing Teddy has. */
  get got(): Choice[] {
    return this.choices.slice(0, this.index);
  }

  get done(): boolean {
    return this.index >= this.choices.length;
  }

  /** Undefined when Teddy has everything already. */
  pick(side: Side): Pick | undefined {
    const choice = this.choice;
    if (!choice) return undefined;
    const item = choice[side];
    if (item !== choice.item) return { kind: "wrong", item, need: choice.need };
    this.index += 1;
    return { kind: "right", item, need: choice.need, done: this.done };
  }

  /** The side the right thing is on. */
  get rightSide(): Side | undefined {
    const choice = this.choice;
    if (!choice) return undefined;
    return choice.left === choice.item ? "left" : "right";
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
