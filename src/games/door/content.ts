import type { Step } from "../../lib/audio";
import type { Motion } from "../../lib/motion";
import type { Text } from "../../lib/text";

/** Something for the adult to ask. The child's next press acts out the answer. */
export interface Question {
  ask: Text;
  moves: Motion[];
  /** `true`: the visitor's sound for this visit. A clip name: that sound, e.g. the horn. */
  sound?: true | string;
  /** Words to speak, when spoken words are on. */
  say?: Text;
  /** A picture that appears beside the visitor, e.g. "food/grass". */
  gift?: string;
  /**
   * Keeps what the last answer left, such as a light that is on, so this answer can
   * undo it: "Turn it off!"
   */
  keep?: true;
  /** A sound made in code, such as the phone's ring. */
  noise?: Noise;
  /** Something drawn in code at the press, such as bubbles or the light coming on. */
  effect?: Effect;
  /** Moves for the gift's own parts, such as the light bulb's glow coming on. */
  giftMoves?: Motion[];
  /** Crumbs lie on the floor while this is asked, for the press to suck up. */
  crumbs?: true;
}

/** Sounds made in code, so no file is needed. */
export type Noise = "ring" | "jingle" | "hum" | "suck" | "puff" | "stomp" | "sparkle" | "whoosh";

/** Things drawn in code beside the visitor. */
export type Effect = "bubbles" | "splash" | "glow" | "suck" | "light-on" | "light-off" | "twinkle";

export interface Visitor {
  id: string;
  icon: string;
  /**
   * Recordings of the visitor's own sound. Each visit picks one, and uses it for both the
   * clue and the reveal.
   */
  clips?: string[];
  /** A sound made in code, heard before the door opens and at the reveal. */
  noise?: Noise;
  /** Yawns after its reveal, at night. */
  yawns?: true;
  /** Spoken clue for the hardest level. Never names the visitor. */
  clue: Text;
  reveal: Text;
  questions: Question[];
  /** Asks the questions in the order written, for one that follows on from another. */
  inOrder?: true;
}

export const TURNS = 10;

/** 1: sound and a peek. 2: sound only (a peek if there is no sound). 3: spoken clue. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

export function pickClip(visitor: Visitor, random: () => number = Math.random): string | undefined {
  const clips = visitor.clips ?? [];
  return clips[Math.floor(random() * clips.length)];
}

/** What plays before the door opens. `clip` is the sound picked for this visit. */
export function clueFor(visitor: Visitor, level: Level, clip: string | undefined): Step[] {
  if (level === 3) return [{ say: visitor.clue }];
  return clip ? [{ clip }] : [];
}

/** The clip a question's answer plays, if any. */
export function answerClip(question: Question, clip: string | undefined): string | undefined {
  return question.sound === true ? clip : question.sound;
}

export function peeks(visitor: Visitor, level: Level): boolean {
  return level === 1 || (level === 2 && !visitor.clips?.length && !visitor.noise);
}

export const q = (
  en: string,
  nl: string,
  moves: Motion[],
  extra: Omit<Question, "ask" | "moves"> = {},
): Question => ({
  ask: { en, nl },
  moves,
  ...extra,
});

export const all = (move: Motion["move"]): Motion => ({ move });
export const part = (name: string, move: Motion["move"], more: Partial<Motion> = {}): Motion => ({
  part: name,
  move,
  ...more,
});

/** Both ears, each turning where it meets the head. `origin` is the left ear's pivot. */
const ears = (move: Motion["move"], origin = "100% 100%"): Motion[] => {
  const [x = "100%", y = "100%"] = origin.split(" ");
  const mirrored = x === "100%" ? "0%" : x === "0%" ? "100%" : x;
  return [
    part("ear-left", move, { origin }),
    part("ear-right", move, { mirror: true, origin: `${mirrored} ${y}` }),
  ];
};

/** Opens the mouth for a moment, as when making its sound. */
/** Legs that take turns stepping, for animals on two legs. */
const steps = [part("leg-left", "step"), part("leg-right", "step", { mirror: true })];
export const openMouth = part("mouth-open", "open");
/** A pair of wings, flapping together. */
const wings = [
  part("wing-left", "flap", { origin: "100% 100%" }),
  part("wing-right", "flap", { mirror: true, origin: "0% 100%" }),
];

export const visitors: Visitor[] = [
  {
    id: "cow",
    icon: "animals/cow",
    clips: ["cow"],
    clue: {
      en: "It's big. It eats grass, and it gives us milk.",
      nl: "Het is groot. Het eet gras, en het geeft ons melk.",
    },
    reveal: { en: "It's a cow!", nl: "Het is een koe!" },
    questions: [
      q("What does the cow say?", "Wat zegt de koe?", [openMouth], { sound: true }),
      q("What does a cow eat?", "Wat eet een koe?", [all("nod")], { gift: "food/grass" }),
      q("Can the cow wiggle its ears?", "Kan de koe met haar oren wiebelen?", ears("wiggle")),
    ],
  },
  {
    id: "dog",
    icon: "animals/dog",
    clips: ["dog"],
    clue: {
      en: "It has a tail. It likes to run and catch a ball.",
      nl: "Het heeft een staart. Het rent graag achter een bal aan.",
    },
    reveal: { en: "It's a dog!", nl: "Het is een hond!" },
    questions: [
      q("What does the dog say?", "Wat zegt de hond?", [openMouth], { sound: true }),
      q("Throw the ball!", "Gooi de bal!", [all("hop")], { gift: "toys/ball" }),
      q("What does a dog like to chew?", "Waar kauwt een hond graag op?", [all("nod")], {
        gift: "food/bone",
      }),
      q("Floppy ears! Can they wiggle?", "Flaporen! Kunnen ze wiebelen?", ears("wiggle", "50% 0%")),
    ],
  },
  {
    id: "duck",
    icon: "animals/duck",
    clips: ["duck"],
    clue: {
      en: "It is yellow. It swims in the water.",
      nl: "Het is geel. Het zwemt in het water.",
    },
    reveal: { en: "It's a duck!", nl: "Het is een eend!" },
    questions: [
      q(
        "What does the duck say?",
        "Wat zegt de eend?",
        [
          part("beak-top", "flap", { origin: "0% 100%" }),
          part("beak-bottom", "flap", { mirror: true, origin: "0% 0%" }),
        ],
        { sound: true },
      ),
      q("Flap your wings!", "Klap met je vleugels!", [part("wing", "flap")]),
      q("Can you waddle like a duck?", "Kun jij waggelen als een eend?", [all("waddle"), ...steps]),
    ],
  },
  {
    id: "lion",
    icon: "animals/lion",
    clips: ["lion"],
    clue: {
      en: "It is a big cat. It has lots of hair around its face.",
      nl: "Het is een grote kat. Het heeft veel haar om zijn gezicht.",
    },
    reveal: { en: "It's a lion!", nl: "Het is een leeuw!" },
    questions: [
      q("How does a lion roar?", "Hoe brult een leeuw?", [openMouth, part("mane", "swell")], {
        sound: true,
      }),
      q("Sleepy lion. Can it blink?", "Slaperige leeuw. Kan hij knipperen?", [
        part("eyes", "blink"),
      ]),
      q("Shake that big mane!", "Schud die grote manen!", [all("shake")]),
    ],
  },
  {
    id: "tiger",
    icon: "animals/tiger",
    clips: ["tiger"],
    clue: {
      en: "It is a big orange cat with black stripes.",
      nl: "Het is een grote oranje kat met zwarte strepen.",
    },
    reveal: { en: "It's a tiger!", nl: "Het is een tijger!" },
    questions: [
      q("How does a tiger roar?", "Hoe brult een tijger?", [openMouth], {
        sound: true,
      }),
      q("Where are the stripes?", "Waar zijn de strepen?", [part("stripes", "flash")]),
      q("Can the tiger wiggle its ears?", "Kan de tijger met zijn oren wiebelen?", ears("wiggle")),
    ],
  },
  {
    id: "zebra",
    icon: "animals/zebra",
    clue: {
      en: "It looks like a horse, with black and white stripes.",
      nl: "Het lijkt op een paard, met zwarte en witte strepen.",
    },
    reveal: { en: "It's a zebra!", nl: "Het is een zebra!" },
    questions: [
      q("Black and white! Where are the stripes?", "Zwart en wit! Waar zijn de strepen?", [
        part("stripes", "flash"),
      ]),
      q("What does a zebra eat?", "Wat eet een zebra?", [all("nod")], { gift: "food/grass" }),
      q("Can the zebra wiggle its ears?", "Kan de zebra met zijn oren wiebelen?", ears("wiggle")),
    ],
  },
  {
    id: "elephant",
    icon: "animals/elephant",
    clips: ["elephant"],
    clue: {
      en: "It is very big and grey, with a long, long nose.",
      nl: "Het is heel groot en grijs, met een lange, lange neus.",
    },
    reveal: { en: "It's an elephant!", nl: "Het is een olifant!" },
    questions: [
      q(
        "What does the elephant say?",
        "Wat zegt de olifant?",
        [part("trunk", "wiggle", { origin: "50% 0%" })],
        { sound: true },
      ),
      q("Big ears! Flap them!", "Grote oren! Laat ze wapperen!", [
        part("ear-left", "wiggle", { origin: "100% 50%" }),
      ]),
      q("Swish your tail!", "Zwiep met je staart!", [
        part("tail", "wiggle", { origin: "100% 0%" }),
      ]),
      q("What does an elephant eat?", "Wat eet een olifant?", [all("nod")], {
        gift: "food/banana",
      }),
      q(
        "Can the elephant march? Stomp, stomp!",
        "Kan de olifant marcheren? Stamp, stamp!",
        [all("trot")],
        { noise: "stomp" },
      ),
    ],
  },
  {
    id: "monkey",
    icon: "animals/monkey",
    clue: {
      en: "It climbs trees and loves bananas.",
      nl: "Het klimt in bomen en houdt van bananen.",
    },
    reveal: { en: "It's a monkey!", nl: "Het is een aap!" },
    questions: [
      q("What does the monkey like to eat?", "Wat eet de aap graag?", [openMouth], {
        gift: "food/banana",
      }),
      q(
        "Ooh ooh, aah aah! Jump, monkey!",
        "Oe oe, aa aa! Spring, aapje!",
        [all("hop"), openMouth],
        {
          say: { en: "Ooh ooh, aah aah!", nl: "Oe oe, aa aa!" },
        },
      ),
      q("Can the monkey wiggle its ears?", "Kan de aap met zijn oren wiebelen?", ears("wiggle")),
    ],
  },
  {
    id: "frog",
    icon: "animals/frog",
    clips: ["frog"],
    clue: { en: "It is green and it jumps.", nl: "Het is groen en het springt." },
    reveal: { en: "It's a frog!", nl: "Het is een kikker!" },
    questions: [
      q("What does the frog say?", "Wat zegt de kikker?", [part("throat", "puff")], {
        sound: true,
      }),
      q("Jump, frog, jump!", "Spring, kikker, spring!", [all("hop")]),
      q("Big eyes! Can the frog blink?", "Grote ogen! Kan de kikker knipperen?", [
        part("eyes", "blink"),
      ]),
    ],
  },
  {
    id: "parrot",
    icon: "animals/parrot",
    clips: ["parrot"],
    clue: {
      en: "It is a colourful bird that can talk.",
      nl: "Het is een kleurige vogel die kan praten.",
    },
    reveal: { en: "It's a parrot!", nl: "Het is een papegaai!" },
    questions: [
      q("What does the parrot say?", "Wat zegt de papegaai?", [part("beak", "chomp")], {
        sound: true,
        say: { en: "Hello! Hello!", nl: "Hallo! Hallo!" },
      }),
      q("Flap your wings!", "Klap met je vleugels!", [part("wing", "flap")]),
      q("Can the parrot dance?", "Kan de papegaai dansen?", [all("bob"), ...steps]),
    ],
  },
  {
    id: "penguin",
    icon: "animals/penguin",
    clue: {
      en: "It is a black and white bird. It cannot fly, but it swims.",
      nl: "Het is een zwart-witte vogel. Hij kan niet vliegen, maar wel zwemmen.",
    },
    reveal: { en: "It's a penguin!", nl: "Het is een pinguïn!" },
    questions: [
      q("Can you waddle like a penguin?", "Kun jij waggelen als een pinguïn?", [
        all("waddle"),
        ...steps,
      ]),
      q("Flap your flippers!", "Klap met je vleugeltjes!", [
        part("wing-left", "flap"),
        part("wing-right", "flap", { mirror: true }),
      ]),
      q("What does a penguin eat?", "Wat eet een pinguïn?", [part("beak", "chomp")], {
        gift: "food/fish",
      }),
    ],
  },
  {
    id: "pelican",
    icon: "animals/pelican",
    clue: {
      en: "It is a bird with a giant beak for catching fish.",
      nl: "Het is een vogel met een reuzensnavel om vis te vangen.",
    },
    reveal: { en: "It's a pelican!", nl: "Het is een pelikaan!" },
    questions: [
      q(
        "Big beak! Catch a fish!",
        "Grote snavel! Vang een vis!",
        [part("beak", "chomp", { origin: "0% 50%" })],
        { gift: "food/fish" },
      ),
      q("Flap your wings!", "Klap met je vleugels!", [part("wing", "flap")]),
      q("Long legs! Can it walk?", "Lange poten! Kan hij lopen?", [all("waddle"), ...steps]),
    ],
  },
  {
    id: "whale",
    icon: "animals/whale",
    clue: { en: "It is the biggest animal in the sea.", nl: "Het is het grootste dier in de zee." },
    reveal: { en: "It's a whale!", nl: "Het is een walvis!" },
    questions: [
      q("Whoosh! What comes out of its head?", "Woesj! Wat komt er uit zijn hoofd?", [
        part("spout", "appear"),
      ]),
      q("Splash with the tail!", "Spetter met de staart!", [
        part("tail", "wiggle", { origin: "100% 50%" }),
      ]),
      q("Is a whale big or small?", "Is een walvis groot of klein?", [all("grow")]),
    ],
  },
  {
    id: "shark",
    icon: "animals/shark",
    clue: {
      en: "It swims in the sea and has lots of sharp teeth.",
      nl: "Het zwemt in de zee en heeft veel scherpe tanden.",
    },
    reveal: { en: "It's a shark!", nl: "Het is een haai!" },
    questions: [
      q("Show me the big teeth! Chomp chomp!", "Laat de tanden zien! Hap hap!", [
        part("mouth", "chomp"),
      ]),
      q("Swim, shark, swim!", "Zwem, haai, zwem!", [all("swim")]),
      q("Where is the fin?", "Waar is de vin?", [part("fin", "wiggle", { origin: "50% 100%" })]),
      q("What does a shark eat?", "Wat eet een haai?", [part("mouth", "chomp")], {
        gift: "food/fish",
      }),
    ],
  },
  {
    id: "cat",
    icon: "animals/cat",
    clips: ["cat"],
    clue: {
      en: "It is soft, it has whiskers, and it likes milk.",
      nl: "Het is zacht, het heeft snorharen en het houdt van melk.",
    },
    reveal: { en: "It's a cat!", nl: "Het is een kat!" },
    questions: [
      q("What does the cat say?", "Wat zegt de kat?", [openMouth], { sound: true }),
      q("Twitch your whiskers!", "Trillen met je snorharen!", [part("whiskers", "wiggle")]),
      q("Little kitten! Mew!", "Klein poesje! Miauw!", [openMouth], { sound: "cat-kitten" }),
      q("Sleepy cat. Can it blink?", "Slaperige kat. Kan hij knipperen?", [part("eyes", "blink")]),
      q(
        "Can the cat wiggle its ears?",
        "Kan de kat met zijn oren wiebelen?",
        ears("wiggle", "50% 100%"),
      ),
    ],
  },
  {
    id: "pig",
    icon: "animals/pig",
    clips: ["pig"],
    clue: {
      en: "It is pink, it has a curly tail, and it loves mud.",
      nl: "Het is roze, het heeft een krulstaart en het houdt van modder.",
    },
    reveal: { en: "It's a pig!", nl: "Het is een varken!" },
    questions: [
      q("What does the pig say?", "Wat zegt het varken?", [openMouth, part("snout", "wiggle")], {
        sound: true,
      }),
      q("Wiggle the snout!", "Wiebel met de snuit!", [part("snout", "wiggle")]),
      q("What does a pig like to eat?", "Wat eet een varken graag?", [all("nod")], {
        gift: "food/apple",
      }),
      q("Flap your ears!", "Flapper met je oren!", ears("wiggle", "50% 100%")),
    ],
  },
  {
    id: "sheep",
    icon: "animals/sheep",
    clips: ["sheep"],
    clue: { en: "It has soft, white, woolly fur.", nl: "Het heeft zachte, witte wol." },
    reveal: { en: "It's a sheep!", nl: "Het is een schaap!" },
    questions: [
      q("What does the sheep say?", "Wat zegt het schaap?", [openMouth], { sound: true }),
      q("So fluffy! Shake the wool!", "Zo zacht! Schud de wol!", [part("wool", "swell")]),
      q("What does a sheep eat?", "Wat eet een schaap?", [all("nod")], { gift: "food/grass" }),
      q("Can the sheep wiggle its ears?", "Kan het schaap met zijn oren wiebelen?", ears("wiggle")),
    ],
  },
  {
    id: "horse",
    icon: "animals/horse",
    clips: ["horse", "horse-gallop", "horse-walk"],
    clue: {
      en: "You can ride on its back. Clip clop!",
      nl: "Je kunt op zijn rug rijden. Klip klop!",
    },
    reveal: { en: "It's a horse!", nl: "Het is een paard!" },
    questions: [
      q("What does the horse say?", "Wat zegt het paard?", [openMouth], { sound: "horse" }),
      q("Walk, horse! Clip clop!", "Stap, paard! Klip klop!", [all("trot")], {
        sound: "horse-walk",
      }),
      q("Gallop, horse, gallop!", "Galopperen, paard!", [all("gallop")], { sound: "horse-gallop" }),
      q("Shake your mane!", "Schud je manen!", [part("mane", "wiggle")]),
      q("What does a horse eat?", "Wat eet een paard?", [all("nod")], { gift: "food/carrot" }),
    ],
  },
  {
    id: "goat",
    icon: "animals/goat",
    clips: ["goat", "goat-2"],
    clue: {
      en: "It has horns and a little beard. It loves to climb.",
      nl: "Het heeft horens en een klein baardje. Het klimt graag.",
    },
    reveal: { en: "It's a goat!", nl: "Het is een geit!" },
    questions: [
      q("What does the goat say?", "Wat zegt de geit?", [openMouth], { sound: true }),
      q("Jump, goat, jump!", "Spring, geit, spring!", [all("hop")]),
      q("Where is its beard?", "Waar is zijn baardje?", [
        part("beard", "wiggle", { origin: "50% 0%" }),
      ]),
      q("What does a goat eat?", "Wat eet een geit?", [all("nod")], { gift: "food/grass" }),
    ],
  },
  {
    id: "hippo",
    icon: "animals/hippo",
    clue: {
      en: "It is very big and it loves the water. It has a huge mouth.",
      nl: "Het is heel groot en het houdt van water. Het heeft een enorme mond.",
    },
    reveal: { en: "It's a hippo!", nl: "Het is een nijlpaard!" },
    questions: [
      q("Open wide! What a big mouth!", "Wijd open! Wat een grote mond!", [openMouth]),
      q("Splash in the water!", "Spetteren in het water!", [all("bob")]),
      q("Tiny ears! Can they wiggle?", "Kleine oortjes! Kunnen ze wiebelen?", ears("wiggle")),
      q("Sleepy hippo. Can it blink?", "Slaperig nijlpaard. Kan het knipperen?", [
        part("eyes", "blink"),
      ]),
    ],
  },
  {
    id: "tortoise",
    icon: "animals/tortoise",
    clue: {
      en: "It walks very, very slowly. It carries its house on its back.",
      nl: "Het loopt heel, heel langzaam. Het draagt zijn huisje op zijn rug.",
    },
    reveal: { en: "It's a tortoise!", nl: "Het is een schildpad!" },
    questions: [
      q("Slowly, slowly! Let's walk.", "Langzaam, langzaam! We gaan lopen.", [all("creep")]),
      q("Peekaboo! Hide in the shell!", "Kiekeboe! Verstop je in je schild!", [
        part("head", "tuck"),
      ]),
      q("What does a tortoise eat?", "Wat eet een schildpad?", [all("nod")], {
        gift: "food/leaves",
      }),
    ],
  },
  {
    id: "fly",
    icon: "animals/fly",
    clips: ["fly"],
    clue: {
      en: "It is very small and it goes bzzz. It has big red eyes.",
      nl: "Het is heel klein en het zegt bzzz. Het heeft grote rode ogen.",
    },
    reveal: { en: "It's a fly!", nl: "Het is een vlieg!" },
    questions: [
      q("Bzzz! Fly around!", "Bzzz! Vlieg maar rond!", [all("buzz"), ...wings], { sound: true }),
      q("Flap your wings!", "Klap met je vleugels!", wings),
      q("Big red eyes! Can you see them?", "Grote rode ogen! Zie je ze?", [part("eyes", "grow")]),
    ],
  },
  {
    id: "chicken",
    icon: "animals/chicken",
    clips: ["chicken"],
    clue: {
      en: "It is a bird on the farm. It lays eggs.",
      nl: "Het is een vogel op de boerderij. Het legt eieren.",
    },
    reveal: { en: "It's a chicken!", nl: "Het is een kip!" },
    questions: [
      q(
        "What does the chicken say?",
        "Wat zegt de kip?",
        [
          part("beak-top", "flap", { origin: "0% 100%" }),
          part("beak-bottom", "flap", { mirror: true, origin: "0% 0%" }),
        ],
        { sound: true },
      ),
      q("Peck, peck, peck!", "Pik, pik, pik!", [all("peck")]),
      q("Flap your wings!", "Klap met je vleugels!", [part("wing", "flap")]),
    ],
  },
  {
    id: "owl",
    icon: "animals/owl",
    clips: ["owl"],
    clue: {
      en: "It is a bird that stays awake at night. It has big round eyes.",
      nl: "Het is een vogel die 's nachts wakker is. Hij heeft grote ronde ogen.",
    },
    reveal: { en: "It's an owl!", nl: "Het is een uil!" },
    questions: [
      q("What does the owl say? Hoo hoo!", "Wat zegt de uil? Oehoe!", [part("beak", "chomp")], {
        sound: true,
      }),
      q("Big eyes! Can the owl blink?", "Grote ogen! Kan de uil knipperen?", [
        part("eyes", "blink"),
      ]),
      q("Flap your wings!", "Klap met je vleugels!", [
        part("wing-left", "flap", { origin: "100% 0%" }),
        part("wing-right", "flap", { mirror: true, origin: "0% 0%" }),
      ]),
    ],
  },
  {
    id: "rabbit",
    icon: "animals/rabbit",
    clue: { en: "It has long ears and it hops.", nl: "Het heeft lange oren en het huppelt." },
    reveal: { en: "It's a rabbit!", nl: "Het is een konijn!" },
    questions: [
      q("Hop, bunny, hop!", "Hup, konijntje, hup!", [all("hop")]),
      q("Wiggle your nose!", "Wiebel met je neus!", [
        part("nose", "wiggle"),
        part("whiskers", "wiggle"),
      ]),
      q("What does a bunny eat?", "Wat eet een konijn?", [all("nod")], { gift: "food/carrot" }),
      q(
        "Long ears! Can they wiggle?",
        "Lange oren! Kunnen ze wiebelen?",
        ears("wiggle", "50% 100%"),
      ),
    ],
  },
  {
    id: "giraffe",
    icon: "animals/giraffe",
    clue: {
      en: "It is very, very tall, with a long, long neck.",
      nl: "Het is heel erg lang, met een lange, lange nek.",
    },
    reveal: { en: "It's a giraffe!", nl: "Het is een giraf!" },
    questions: [
      q("Long neck! Can it stretch?", "Lange nek! Kan hij rekken?", [all("stretch")]),
      q("What does a giraffe eat?", "Wat eet een giraf?", [all("nod")], { gift: "food/leaves" }),
      q("Can the giraffe wiggle its ears?", "Kan de giraf met zijn oren wiebelen?", ears("wiggle")),
      q("Can it blink?", "Kan hij knipperen?", [part("eyes", "blink")]),
    ],
  },
  {
    id: "mouse",
    icon: "animals/mouse",
    clips: ["mouse"],
    clue: {
      en: "It is small and grey, with a long tail. It likes cheese.",
      nl: "Het is klein en grijs, met een lange staart. Het houdt van kaas.",
    },
    reveal: { en: "It's a mouse!", nl: "Het is een muis!" },
    questions: [
      q(
        "What does the mouse say? Squeak!",
        "Wat zegt de muis? Piep!",
        [openMouth, part("whiskers", "wiggle")],
        { sound: true },
      ),
      q("What does a mouse eat?", "Wat eet een muis?", [all("nod")], { gift: "food/cheese" }),
      q("Twitch your whiskers!", "Trillen met je snorharen!", [
        part("whiskers", "wiggle"),
        part("nose", "wiggle"),
      ]),
      q("Long tail! Swish it!", "Lange staart! Zwiep ermee!", [
        part("tail", "wiggle", { origin: "100% 100%" }),
      ]),
    ],
  },
  {
    id: "snake",
    icon: "animals/snake",
    clips: ["snake"],
    clue: {
      en: "It is long and it has no legs. It slides on the ground.",
      nl: "Het is lang en het heeft geen poten. Het glijdt over de grond.",
    },
    reveal: { en: "It's a snake!", nl: "Het is een slang!" },
    questions: [
      q("What does the snake say? Sssss!", "Wat zegt de slang? Sssss!", [part("tongue", "open")], {
        sound: true,
      }),
      q("Wiggle, snake, wiggle!", "Kronkel, slang, kronkel!", [all("swim"), part("head", "nod")]),
      q("Where is the tail?", "Waar is de staart?", [
        part("tail", "wiggle", { origin: "100% 0%" }),
      ]),
      q("Can the snake blink?", "Kan de slang knipperen?", [part("eyes", "blink")]),
    ],
  },
  {
    id: "car",
    icon: "vehicles/car",
    clips: ["car"],
    clue: {
      en: "It has four wheels. It drives on the road.",
      nl: "Het heeft vier wielen. Het rijdt op de weg.",
    },
    reveal: { en: "It's a car!", nl: "Het is een auto!" },
    questions: [
      q("Beep beep! Press the horn!", "Toet toet! Druk op de toeter!", [all("bounce")], {
        sound: true,
      }),
      q("Let's drive!", "Rijden maar!", [part("wheel", "spin"), all("drive")]),
      q("Lights on!", "Lichten aan!", [part("lights", "grow")]),
    ],
  },
  {
    id: "airplane",
    icon: "vehicles/airplane",
    clips: ["airplane"],
    clue: {
      en: "It has two wings. It flies high in the sky.",
      nl: "Het heeft twee vleugels. Het vliegt hoog in de lucht.",
    },
    reveal: { en: "It's an airplane!", nl: "Het is een vliegtuig!" },
    questions: [
      q("V1... rotate! Take off!", "V1... rotate! Opstijgen!", [all("takeoff")], { sound: true }),
      q("Positive rate... gear up!", "Positive rate... gear up!", [part("gear", "fold")]),
      q("How many windows?", "Hoeveel raampjes?", [part("windows", "flash")]),
    ],
  },
  {
    id: "train",
    icon: "vehicles/train",
    clips: ["train", "train-chuff"],
    clue: {
      en: "It runs on tracks and pulls lots of carriages.",
      nl: "Het rijdt over rails en trekt veel wagons.",
    },
    reveal: { en: "It's a train!", nl: "Het is een trein!" },
    questions: [
      q(
        "Choo choo! Here comes the smoke!",
        "Tsjoek tsjoek! Daar komt de rook!",
        [part("smoke", "appear")],
        { sound: true },
      ),
      q("The wheels go round and round.", "De wielen gaan rond en rond.", [part("wheel", "spin")]),
      q(
        "Shuku shuku shuku... shooo shooo!",
        "Sjoeke sjoeke sjoeke... sjoe sjoe!",
        [part("wheel", "spin"), part("smoke", "appear")],
        { sound: "train-chuff" },
      ),
      q("Toot the horn!", "Toeter maar!", [all("bounce")], { sound: "train-horn" }),
      q("All aboard! Let's go!", "Instappen! Daar gaan we!", [part("wheel", "spin"), all("drive")]),
    ],
  },
  {
    id: "boat",
    icon: "vehicles/boat",
    clips: ["boat"],
    clue: { en: "It floats on the water.", nl: "Het drijft op het water." },
    reveal: { en: "It's a boat!", nl: "Het is een boot!" },
    questions: [
      q("Toot toot! What does the boat say?", "Toet toet! Wat zegt de boot?", [all("bob")], {
        sound: true,
      }),
      q("Sail away!", "Wegvaren!", [all("swim")]),
      q("Wave the flag!", "Zwaai met de vlag!", [part("flag", "wiggle", { origin: "0% 50%" })]),
    ],
  },
  {
    id: "fire-truck",
    icon: "vehicles/fire-truck",
    clips: ["fire-truck", "fire-truck-wail"],
    clue: {
      en: "It is big and red. It helps put out fires.",
      nl: "Hij is groot en rood. Hij helpt branden blussen.",
    },
    reveal: { en: "It's a fire truck!", nl: "Het is een brandweerauto!" },
    questions: [
      q(
        "Nee naw! Siren on!",
        "Tatuu! Sirene aan!",
        [part("light-red", "flash"), part("light-blue", "flash")],
        {
          sound: "fire-truck",
        },
      ),
      q(
        "Woooo eeeen! Here it comes!",
        "Woeoeoe iiieee! Daar komt hij!",
        [part("light-red", "flash"), part("light-blue", "flash"), all("drive")],
        {
          sound: "fire-truck-wail",
        },
      ),
      q("Raise the ladder!", "Ladder omhoog!", [part("ladder", "raise")]),
      q("Let's drive to the fire!", "Rijden naar de brand!", [part("wheel", "spin"), all("drive")]),
    ],
  },
  {
    id: "helicopter",
    icon: "vehicles/helicopter",
    clips: ["helicopter"],
    clue: {
      en: "It flies, and it has a big spinning blade on top.",
      nl: "Hij vliegt, en hij heeft een grote draaiende wiek bovenop.",
    },
    reveal: { en: "It's a helicopter!", nl: "Het is een helikopter!" },
    questions: [
      q(
        "Spin the rotor!",
        "Laat de wiek draaien!",
        [part("rotor", "whirl"), part("tail-rotor", "spin")],
        {
          sound: true,
        },
      ),
      q("Lift off! Up, up, up!", "Opstijgen! Omhoog, omhoog!", [
        all("hover"),
        part("rotor", "whirl"),
        part("tail-rotor", "spin"),
      ]),
      q("Where is the little tail rotor?", "Waar is de kleine staartrotor?", [
        part("tail-rotor", "spin"),
      ]),
    ],
  },
  {
    id: "police-car",
    icon: "vehicles/police-car",
    clips: ["police-car"],
    clue: {
      en: "It has flashing blue and red lights. It helps keep us safe.",
      nl: "Hij heeft blauwe en rode zwaailichten. Hij helpt ons veilig te houden.",
    },
    reveal: { en: "It's a police car!", nl: "Het is een politieauto!" },
    questions: [
      q(
        "Weee-ooo! Siren on!",
        "Wie-oe-wie-oe! Sirene aan!",
        [part("light-red", "flash"), part("light-blue", "flash")],
        { sound: true },
      ),
      q("Red light, blue light!", "Rood licht, blauw licht!", [
        part("light-red", "flash"),
        part("light-blue", "blink"),
      ]),
      q("Let's drive!", "Rijden maar!", [part("wheel", "spin"), all("drive")]),
    ],
  },
  {
    id: "bicycle",
    icon: "vehicles/bicycle",
    clips: ["bicycle"],
    clue: {
      en: "It has two wheels and you push the pedals.",
      nl: "Hij heeft twee wielen en je trapt op de pedalen.",
    },
    reveal: { en: "It's a bicycle!", nl: "Het is een fiets!" },
    questions: [
      q("Ring the bell! Ring ring!", "Bel maar! Tring tring!", [part("bell", "shake")], {
        sound: true,
      }),
      q("Pedal, pedal! Let's go!", "Trappen, trappen! Daar gaan we!", [
        part("pedals", "spin"),
        part("wheel", "spin"),
        all("drive"),
      ]),
      q("Where are the wheels?", "Waar zijn de wielen?", [part("wheel", "spin")]),
    ],
  },
  {
    id: "flower",
    icon: "scenery/flower",
    clue: {
      en: "It grows in the garden. It smells nice.",
      nl: "Het groeit in de tuin. Het ruikt lekker.",
    },
    reveal: { en: "It's a flower!", nl: "Het is een bloem!" },
    questions: [
      q("Smell the flower! Mmm!", "Ruik aan de bloem! Mmm!", [
        part("petals", "swell"),
        part("center", "nod"),
      ]),
      q("Grow, flower, grow!", "Groei, bloem, groei!", [all("stretch")]),
      q("Pink petals! Round and round!", "Roze blaadjes! Rond en rond!", [part("petals", "spin")]),
    ],
  },
  {
    id: "cup",
    icon: "props/cup",
    clips: ["cup"],
    clue: {
      en: "You drink from it. Milk or water goes in it.",
      nl: "Je drinkt eruit. Er gaat melk of water in.",
    },
    reveal: { en: "It's a cup!", nl: "Het is een beker!" },
    questions: [
      q("Pour the milk! Glug glug!", "Schenk de melk! Klok klok!", [part("drops", "open")], {
        sound: true,
      }),
      q("Hot! Blow on it! Whoo!", "Heet! Blaas erop! Foe!", [part("steam", "open")]),
      q("Drink it up! Mmm!", "Drink het op! Mmm!", [all("nod")]),
    ],
  },
  {
    id: "clock",
    icon: "props/clock",
    clips: ["clock", "alarm-clock"],
    clue: {
      en: "It goes tick tock. It tells us the time.",
      nl: "Hij zegt tik tak. Hij vertelt hoe laat het is.",
    },
    reveal: { en: "It's a clock!", nl: "Het is een klok!" },
    questions: [
      q(
        "Tick tock, tick tock!",
        "Tik tak, tik tak!",
        [part("hand-minute", "spin", { origin: "50% 100%" })],
        { sound: "clock" },
      ),
      q(
        "Wake up! Ring ring ring!",
        "Wakker worden! Tring tring!",
        [all("shake"), part("bells", "wiggle")],
        { sound: "alarm-clock" },
      ),
      q("Round and round go the hands!", "Rond en rond gaan de wijzers!", [
        part("hand-minute", "spin", { origin: "50% 100%" }),
        part("hand-hour", "spin", { origin: "0% 50%" }),
      ]),
    ],
  },
  {
    id: "light-bulb",
    inOrder: true,
    icon: "props/light-bulb",
    clue: {
      en: "It hangs from the ceiling. When it's dark, click, and we can see!",
      nl: "Hij hangt aan het plafond. Als het donker is, klik, en we kunnen zien!",
    },
    reveal: { en: "It's a light!", nl: "Het is een lamp!" },
    questions: [
      q(
        "Turn on the light! Click!",
        "Doe het licht aan! Klik!",
        [part("glow", "switch-on"), part("rays", "switch-on")],
        { sound: "click" },
      ),
      q(
        "Now turn it off! Click!",
        "Doe het nu uit! Klik!",
        [part("glow", "switch-off"), part("rays", "switch-off")],
        { sound: "click", keep: true },
      ),
      q(
        "On again! Is it light or dark?",
        "Weer aan! Is het licht of donker?",
        [part("glow", "switch-on"), part("rays", "switch-on")],
        { sound: "click", keep: true },
      ),
    ],
  },
  {
    id: "tap",
    inOrder: true,
    icon: "props/tap",
    clips: ["tap"],
    clue: {
      en: "It's in the kitchen. Turn it, and water comes out.",
      nl: "Hij is in de keuken. Draai eraan, en er komt water uit.",
    },
    reveal: { en: "It's a tap!", nl: "Het is een kraan!" },
    questions: [
      q(
        "Turn on the water! Whoosh!",
        "Zet het water aan! Wusj!",
        [part("handle", "twist"), part("water", "switch-on")],
        { sound: "tap" },
      ),
      q(
        "Turn it off! No more water.",
        "Draai hem dicht! Geen water meer.",
        [part("handle", "untwist"), part("water", "switch-off")],
        { keep: true },
      ),
      q(
        "Wash your hands! Rub, rub!",
        "Was je handen! Wrijf, wrijf!",
        [part("handle", "twist"), part("water", "switch-on")],
        { sound: "tap" },
      ),
    ],
  },
  {
    id: "toothbrush",
    inOrder: true,
    icon: "props/toothbrush",
    clue: {
      en: "We use it in the morning and at night, to make our teeth clean.",
      nl: "We gebruiken hem 's ochtends en 's avonds, om onze tanden schoon te maken.",
    },
    reveal: { en: "It's a toothbrush!", nl: "Het is een tandenborstel!" },
    questions: [
      q("Squeeze on the toothpaste!", "Knijp de tandpasta erop!", [part("paste", "switch-on")], {
        gift: "props/toothpaste",
      }),
      q("Brush the teeth! Scrub scrub!", "Tanden poetsen! Schrob schrob!", [all("scrub")], {
        gift: "props/tooth",
        keep: true,
      }),
      q("All clean! Sparkly teeth!", "Helemaal schoon! Glimmende tanden!", [all("nod")], {
        gift: "props/tooth",
      }),
    ],
  },
  {
    id: "phone",
    inOrder: true,
    icon: "props/phone",
    noise: "ring",
    clue: {
      en: "It rings. You can talk on it, and look at pictures.",
      nl: "Hij gaat over. Je kunt erin praten, en foto's bekijken.",
    },
    reveal: { en: "It's a phone!", nl: "Het is een telefoon!" },
    questions: [
      q("Ring ring! Who is calling?", "Tring tring! Wie belt er?", [all("shake")], {
        noise: "ring",
      }),
      q("Pick it up! Say hello!", "Neem maar op! Zeg hallo!", [all("nod")], {
        say: { en: "Hello!", nl: "Hallo!" },
      }),
      q("Look, the screen lights up!", "Kijk, het scherm gaat aan!", [part("screen", "flash")], {
        effect: "glow",
      }),
      q("Bye bye! Wave bye bye!", "Dag dag! Zwaai maar!", [all("wiggle")], {
        say: { en: "Bye bye!", nl: "Dag dag!" },
      }),
    ],
  },
  {
    id: "keys",
    icon: "props/keys",
    noise: "jingle",
    clue: {
      en: "They jingle. We use them to open the front door.",
      nl: "Ze rinkelen. We doen er de voordeur mee open.",
    },
    reveal: { en: "It's the keys!", nl: "Het zijn de sleutels!" },
    questions: [
      q("Jingle jangle! Shake the keys!", "Rinkel rinkel! Schud de sleutels!", [all("shake")], {
        noise: "jingle",
      }),
      q(
        "Swing, keys, swing!",
        "Slinger maar, sleutels!",
        [part("keys", "wiggle", { origin: "50% 0%" })],
        { noise: "jingle" },
      ),
      q("Lock the door! Click!", "Doe de deur op slot! Klik!", [all("nod")], { sound: "click" }),
      q("Where are your keys at home?", "Waar zijn de sleutels thuis?", [part("ring", "swell")]),
    ],
  },
  {
    id: "vacuum-cleaner",
    inOrder: true,
    icon: "props/vacuum-cleaner",
    noise: "hum",
    clue: {
      en: "It goes hmmmm. It sucks up the crumbs from the floor.",
      nl: "Hij zegt hmmmm. Hij zuigt de kruimels van de vloer.",
    },
    reveal: { en: "It's the vacuum cleaner!", nl: "Het is de stofzuiger!" },
    questions: [
      q("Switch it on! Hmmmm!", "Zet hem aan! Hmmmm!", [all("shake")], { noise: "hum" }),
      q("Crumbs on the floor! Suck them up!", "Kruimels op de vloer! Zuig ze op!", [all("shake")], {
        noise: "suck",
        effect: "suck",
        crumbs: true,
      }),
      q(
        "The bag is full! Puff!",
        "De zak is vol! Poef!",
        [part("bag", "grow", { origin: "0% 100%" })],
        { noise: "puff" },
      ),
      q("Switch it off. All clean!", "Zet hem uit. Alles schoon!", [all("nod")], {
        sound: "click",
      }),
    ],
  },
  {
    id: "ball",
    icon: "toys/ball",
    clips: ["ball"],
    clue: {
      en: "It is round. You can throw it and kick it.",
      nl: "Het is rond. Je kunt het gooien en schoppen.",
    },
    reveal: { en: "It's a ball!", nl: "Het is een bal!" },
    questions: [
      q("Bounce the ball!", "Laat de bal stuiteren!", [all("bounce")], { sound: true }),
      q("Roll the ball!", "Rol de bal!", [all("roll")]),
      q("What colours can you see?", "Welke kleuren zie je?", [all("spin")]),
    ],
  },
];
