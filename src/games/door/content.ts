import type { Step } from "../../lib/audio";
import type { Text } from "../../lib/text";

export interface Visitor {
  /** Also the name of its sound clip. */
  id: string;
  icon: string;
  /** Spoken clue for the hardest level. Never names the visitor. */
  clue: Text;
  reveal: Text;
  /** For the adult to ask once the door is open. */
  ask: Text;
}

export const TURNS = 3;

/** 1: sound and a peek. 2: sound only. 3: spoken clue only. */
export type Level = 1 | 2 | 3;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

export function clueFor(visitor: Visitor, level: Level): Step {
  return level === 3 ? { say: visitor.clue } : { clip: visitor.id };
}

export const visitors: Visitor[] = [
  {
    id: "cow",
    icon: "animals/cow",
    clue: {
      en: "It's big. It eats grass, and it gives us milk.",
      nl: "Het is groot. Het eet gras, en het geeft ons melk.",
    },
    reveal: { en: "It's a cow!", nl: "Het is een koe!" },
    ask: { en: "What does a cow like to eat?", nl: "Wat eet een koe graag?" },
  },
  {
    id: "dog",
    icon: "animals/dog",
    clue: {
      en: "It has a tail. It likes to run and catch a ball.",
      nl: "Het heeft een staart. Het rent graag achter een bal aan.",
    },
    reveal: { en: "It's a dog!", nl: "Het is een hond!" },
    ask: { en: "What is the dog doing with its tongue?", nl: "Wat doet de hond met zijn tong?" },
  },
  {
    id: "duck",
    icon: "animals/duck",
    clue: {
      en: "It is yellow. It swims in the water.",
      nl: "Het is geel. Het zwemt in het water.",
    },
    reveal: { en: "It's a duck!", nl: "Het is een eend!" },
    ask: { en: "Where does a duck swim?", nl: "Waar zwemt een eend?" },
  },
  {
    id: "lion",
    icon: "animals/lion",
    clue: {
      en: "It is a big cat. It has lots of hair around its face.",
      nl: "Het is een grote kat. Het heeft veel haar om zijn gezicht.",
    },
    reveal: { en: "It's a lion!", nl: "Het is een leeuw!" },
    ask: { en: "Can you roar like a lion?", nl: "Kun jij brullen als een leeuw?" },
  },
  {
    id: "car",
    icon: "vehicles/car",
    clue: {
      en: "It has four wheels. It drives on the road.",
      nl: "Het heeft vier wielen. Het rijdt op de weg.",
    },
    reveal: { en: "It's a car!", nl: "Het is een auto!" },
    ask: { en: "Where shall we drive the car?", nl: "Waar rijden we naartoe met de auto?" },
  },
  {
    id: "airplane",
    icon: "vehicles/airplane",
    clue: {
      en: "It has two wings. It flies high in the sky.",
      nl: "Het heeft twee vleugels. Het vliegt hoog in de lucht.",
    },
    reveal: { en: "It's an airplane!", nl: "Het is een vliegtuig!" },
    ask: { en: "Where are the wheels? Where is it flying to?", nl: "Waar zijn de wielen?" },
  },
];
