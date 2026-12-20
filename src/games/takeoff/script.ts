/**
 * Who says what, in order. The adult makes a call and presses →; the child answers
 * and presses any key. A child's press before their turn is "early": the game does
 * something funny, and the turn waits as before.
 */
import type { Text } from "../../lib/text";

/** 1: a car, "ready, steady, go!". 2: take off. 3: take off, then land. */
export type Level = 1 | 2 | 3;
export type Who = "adult" | "child";
export type Action =
  | "ready"
  | "steady"
  | "go"
  | "cleared"
  | "v1"
  | "rotate"
  | "positive-rate"
  | "gear-up"
  | "away"
  | "approach"
  | "gear-down"
  | "touchdown";

export interface Step {
  who: Who;
  action: Action;
  /** The words: the adult's call, or the child's answer. */
  call: Text;
}

/** Turns in a round. */
export const TURNS = 10;

export function changeLevel(level: Level, step: 1 | -1): Level {
  return Math.min(3, Math.max(1, level + step)) as Level;
}

const adult = (action: Action, call: Text): Step => ({ who: "adult", action, call });
const child = (action: Action, call: Text): Step => ({ who: "child", action, call });

// Pilots use these English calls everywhere, the Netherlands included.
const TAKE_OFF: Step[] = [
  adult("cleared", { en: "Cleared for take off!", nl: "Klaar voor vertrek!" }),
  adult("v1", { en: "V1!" }),
  child("rotate", { en: "Rotate!" }),
  adult("positive-rate", { en: "Positive rate!" }),
  child("gear-up", { en: "Gear up!" }),
];

export const SCRIPTS: Record<Level, Step[]> = {
  1: [
    adult("ready", { en: "Ready…", nl: "Op je plaats…" }),
    adult("steady", { en: "Steady…", nl: "Klaar…" }),
    child("go", { en: "Go!", nl: "Af!" }),
  ],
  2: [...TAKE_OFF, adult("away", { en: "Bye bye, plane!", nl: "Dag vliegtuig!" })],
  3: [
    ...TAKE_OFF,
    adult("approach", { en: "Runway ahead!", nl: "Daar is de baan!" }),
    child("gear-down", { en: "Gear down!" }),
    adult("touchdown", { en: "Touchdown!", nl: "Geland!" }),
  ],
};

export type PressResult =
  | { kind: "step"; step: Step }
  /** The child pressed while it was the adult's turn. */
  | { kind: "early" }
  /** Every step is done. */
  | { kind: "done" };

/** One take off (or one car start): its steps, and how far along they are. */
export class Turn {
  private index = 0;

  constructor(readonly steps: readonly Step[]) {}

  get current(): Step | undefined {
    return this.steps[this.index];
  }

  get done(): boolean {
    return this.index >= this.steps.length;
  }

  /** The steps taken so far. */
  get taken(): Step[] {
    return this.steps.slice(0, this.index);
  }

  /**
   * The child's key acts only on the child's turn. The adult's → acts on any turn,
   * so the adult can help with the child's step.
   */
  press(who: Who): PressResult {
    const step = this.current;
    if (!step) return { kind: "done" };
    if (who === "child" && step.who === "adult") return { kind: "early" };
    this.index += 1;
    return { kind: "step", step };
  }
}
