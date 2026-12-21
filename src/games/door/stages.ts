import type { Motion } from "../../lib/motion";
import type { Text } from "../../lib/text";
import { all, openMouth, part, type Question, q, type Visitor, visitors } from "./content";

/**
 * Where the visitors knock. The front door is the everyday door; the sea has a porthole
 * on blue water; at night the front door stands under the moon and stars.
 */
export type StageId = "front" | "sea" | "night";
export type StageChoice = StageId | "all";

export interface Stage {
  id: StageId;
  name: Text;
  visitors: Visitor[];
}

/** One door of a round: who is behind it, and where. */
export interface Turn {
  stage: StageId;
  visitor: Visitor;
}

const front = (id: string): Visitor => {
  const visitor = visitors.find((candidate) => candidate.id === id);
  if (!visitor) throw new Error(`no visitor ${id}`);
  return visitor;
};

export const seaVisitors: Visitor[] = [
  {
    id: "starfish",
    icon: "animals/starfish",
    clue: {
      en: "It lives in the sea. It has five arms, and it looks like a star.",
      nl: "Het woont in de zee. Het heeft vijf armen, en het lijkt op een ster.",
    },
    reveal: { en: "It's a starfish!", nl: "Het is een zeester!" },
    questions: [
      q("Spin, starfish, spin!", "Draai, zeester, draai!", [all("spin")], { noise: "whoosh" }),
      q(
        "Count the arms! One, two, three, four, five!",
        "Tel de armen! Een, twee, drie, vier, vijf!",
        [part("body", "swell")],
        {
          say: { en: "One, two, three, four, five!", nl: "Een, twee, drie, vier, vijf!" },
        },
      ),
      q("Can the starfish smile?", "Kan de zeester lachen?", [openMouth]),
      q("Wave hello!", "Zwaai maar!", [all("wiggle")], { effect: "bubbles" }),
    ],
  },
  {
    id: "jellyfish",
    icon: "animals/jellyfish",
    clue: {
      en: "It is soft and wobbly. It floats in the sea, and it can glow.",
      nl: "Het is zacht en wiebelig. Het drijft in de zee, en het kan licht geven.",
    },
    reveal: { en: "It's a jellyfish!", nl: "Het is een kwal!" },
    questions: [
      q("Wobble, jellyfish, wobble!", "Wiebel, kwal, wiebel!", [
        part("body", "swell"),
        part("tentacles", "wiggle", { origin: "50% 0%" }),
      ]),
      q("Glow, jellyfish, glow!", "Geef licht, kwal!", [part("body", "swell")], {
        effect: "glow",
        noise: "sparkle",
      }),
      q("Float up and down!", "Drijf op en neer!", [all("bob")], {
        effect: "bubbles",
        sound: "bubbles",
      }),
      q("Wiggle the long tentacles!", "Wiebel met de lange tentakels!", [
        part("tentacles", "wiggle", { origin: "50% 0%" }),
      ]),
    ],
  },
  {
    id: "octopus",
    icon: "animals/octopus",
    clue: {
      en: "It lives in the sea. It has eight long, wiggly arms.",
      nl: "Het woont in de zee. Het heeft acht lange, kronkelige armen.",
    },
    reveal: { en: "It's an octopus!", nl: "Het is een octopus!" },
    questions: [
      q("Wave your arms, octopus!", "Zwaai met je armen, octopus!", [
        part("arms", "wiggle", { origin: "50% 0%" }),
      ]),
      q("Eight arms! Can you count them?", "Acht armen! Kun jij ze tellen?", [
        part("arms", "swell"),
      ]),
      q("Blow bubbles! Blub blub!", "Blaas bellen! Blub blub!", [openMouth], {
        effect: "bubbles",
        sound: "bubbles",
      }),
      q("Swim, octopus, swim!", "Zwem, octopus, zwem!", [all("swim")], { effect: "bubbles" }),
    ],
  },
  {
    id: "orca",
    icon: "animals/orca",
    clue: {
      en: "It is big, black and white, and it jumps out of the water.",
      nl: "Het is groot, zwart en wit, en het springt uit het water.",
    },
    reveal: { en: "It's an orca!", nl: "Het is een orka!" },
    questions: [
      q(
        "Splash with the tail!",
        "Spetter met je staart!",
        [part("tail", "wiggle", { origin: "100% 50%" })],
        { effect: "splash", sound: "splash" },
      ),
      q("Jump, orca, jump!", "Spring, orka, spring!", [all("hop")], {
        effect: "splash",
        sound: "splash",
      }),
      q("Where is the big fin?", "Waar is de grote vin?", [
        part("fin", "wiggle", { origin: "50% 100%" }),
      ]),
      q("Open wide! Say hello!", "Wijd open! Zeg hallo!", [openMouth], {
        say: { en: "Hello!", nl: "Hallo!" },
      }),
    ],
  },
  front("whale"),
  front("shark"),
];

const bulb = (move: Motion["move"]): Motion[] => [part("glow", move), part("rays", move)];

const lightOn = q(
  "It's dark! Can you turn on the light?",
  "Het is donker! Kun jij het licht aandoen?",
  [part("eyes", "blink")],
  { gift: "props/light-bulb", giftMoves: bulb("switch-on"), sound: "click", effect: "light-on" },
);

/** Night, light off: follows on from `lightOn`, so the bulb is still there. */
const lightOff = (en: string, nl: string, moves: Motion[], sound = "snore"): Question =>
  q(en, nl, moves, {
    gift: "props/light-bulb",
    giftMoves: bulb("switch-off"),
    sound,
    effect: "light-off",
    keep: true,
  });

/**
 * A front-door visitor at night: its sound, a yawn, the light on, then good night.
 * `the` and `word` are its name with and without "the", for the questions.
 */
const sleepy = (id: string, word: Text, the: Text): Visitor => {
  const base = front(id);
  const sound = base.questions.find((question) => question.sound === true) ?? base.questions[0];
  return {
    ...base,
    inOrder: true,
    yawns: true,
    questions: [
      ...(sound ? [sound] : []),
      q(
        `Can ${the.en} yawn? Aaah!`,
        `Kan ${the.nl} gapen? Aaah!`,
        [openMouth, part("eyes", "blink")],
        {
          sound: "yawn",
        },
      ),
      lightOn,
      lightOff(`Good night, ${word.en}! Light off.`, `Welterusten, ${word.nl}! Licht uit.`, [
        part("eyes", "blink"),
      ]),
    ],
  };
};

const owl = front("owl");

export const nightVisitors: Visitor[] = [
  sleepy("cow", { en: "cow", nl: "koe" }, { en: "the cow", nl: "de koe" }),
  sleepy("sheep", { en: "sheep", nl: "schaap" }, { en: "the sheep", nl: "het schaap" }),
  sleepy("dog", { en: "dog", nl: "hond" }, { en: "the dog", nl: "de hond" }),
  sleepy("cat", { en: "cat", nl: "poes" }, { en: "the cat", nl: "de poes" }),
  sleepy("mouse", { en: "mouse", nl: "muis" }, { en: "the mouse", nl: "de muis" }),
  sleepy("lion", { en: "lion", nl: "leeuw" }, { en: "the lion", nl: "de leeuw" }),
  sleepy("hippo", { en: "hippo", nl: "nijlpaard" }, { en: "the hippo", nl: "het nijlpaard" }),
  sleepy("pig", { en: "pig", nl: "varken" }, { en: "the pig", nl: "het varken" }),
  {
    ...owl,
    inOrder: true,
    reveal: {
      en: "It's an owl! The owl stays awake at night.",
      nl: "Het is een uil! De uil blijft 's nachts wakker.",
    },
    questions: [
      ...owl.questions.filter((question) => question.sound === true),
      q("Big eyes in the dark! Blink!", "Grote ogen in het donker! Knipper!", [
        part("eyes", "blink"),
      ]),
      lightOn,
      lightOff(
        "Good night, owl! Light off.",
        "Welterusten, uil! Licht uit.",
        [
          part("wing-left", "flap", { origin: "100% 0%" }),
          part("wing-right", "flap", { mirror: true, origin: "0% 0%" }),
        ],
        "click",
      ),
    ],
  },
  {
    id: "moon",
    icon: "scenery/moon",
    inOrder: true,
    clue: {
      en: "It shines in the sky at night. Sometimes it is round, sometimes thin like a banana.",
      nl: "Hij schijnt 's nachts aan de hemel. Soms is hij rond, soms dun als een banaan.",
    },
    reveal: { en: "It's the moon!", nl: "Het is de maan!" },
    questions: [
      q("Shine, moon, shine!", "Schijn maar, maan!", [part("moon", "swell")], {
        effect: "glow",
        noise: "sparkle",
      }),
      q("Where are the stars? Twinkle, twinkle!", "Waar zijn de sterren? Twinkel, twinkel!", [], {
        effect: "twinkle",
        noise: "sparkle",
      }),
      q("Good night, moon!", "Welterusten, maan!", [all("nod")], {
        say: { en: "Good night, moon!", nl: "Welterusten, maan!" },
      }),
    ],
  },
];

export const stages: Stage[] = [
  { id: "front", name: { en: "The front door", nl: "De voordeur" }, visitors },
  { id: "sea", name: { en: "The sea", nl: "De zee" }, visitors: seaVisitors },
  { id: "night", name: { en: "Night", nl: "Nacht" }, visitors: nightVisitors },
];

/**
 * The doors of a round, from each stage's visitors in the order they come up (asked
 * stage by stage, front door first). One stage
 * keeps to its own visitors. "all" takes turns, front door, sea, night, and so on, and
 * never shows the same picture twice, so the whale comes to the front door or the sea,
 * not both. A stage that runs out drops out of the turn.
 */
export function dealRound(
  choice: StageChoice,
  upcoming: (stage: StageId) => readonly Visitor[],
): Turn[] {
  if (choice !== "all") return upcoming(choice).map((visitor) => ({ stage: choice, visitor }));
  const queues = stages.map(({ id }) => ({ stage: id, left: [...upcoming(id)] }));
  const shown = new Set<string>();
  const turns: Turn[] = [];
  for (let i = 0; queues.some((queue) => queue.left.length); i++) {
    const queue = queues[i % queues.length];
    if (!queue) break;
    let visitor = queue.left.shift();
    while (visitor && shown.has(visitor.icon)) visitor = queue.left.shift();
    if (!visitor) continue;
    shown.add(visitor.icon);
    turns.push({ stage: queue.stage, visitor });
  }
  return turns;
}
