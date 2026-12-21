/** Where the road is: the weather, the time of day, and whether people cross. */
import type { Text } from "../../lib/text";
import type { Light } from "./sim/signal";
import type { Gait } from "./sim/simulation";

export type Stage = "sunny" | "crossing" | "rain" | "night";
export type StageChoice = Stage | "all";

export const STAGES: { id: Stage; name: Text }[] = [
  { id: "sunny", name: { en: "Sunny day", nl: "Zonnige dag" } },
  { id: "crossing", name: { en: "The crossing", nl: "Het zebrapad" } },
  { id: "rain", name: { en: "Rain", nl: "Regen" } },
  { id: "night", name: { en: "Night", nl: "Nacht" } },
];

/** The adult's choices in the menu: every stage in turn, or one of them. */
export const STAGE_CHOICES: [value: StageChoice, label: string][] = [
  ["all", "Every stage, in turn"],
  ...STAGES.map(({ id, name }): [StageChoice, string] => [id, name.en]),
];

export const GAIT_WORDS: Record<Gait, Text> = {
  walk: { en: "Walk", nl: "Lopen" },
  run: { en: "Run", nl: "Rennen" },
  march: { en: "March", nl: "Marcheren" },
};

/** People wait at a zebra crossing on every stage but the sunny day's crossroads. */
export function hasPeople(stage: Stage): boolean {
  return stage !== "sunny";
}

/** In turn, the stage moves on after the light has gone round this many times. */
export const ROUNDS_PER_STAGE = 2;

export function isStageChoice(value: string): value is StageChoice {
  return STAGE_CHOICES.some(([known]) => known === value);
}

/**
 * The stage on screen. With "all" it moves on in turn, calmly: once the light has
 * gone round twice, as it turns yellow after green, and never while people cross.
 */
export class StageCycle {
  stage: Stage = "sunny";
  private choice: StageChoice = "all";
  /** Times the light has turned green on this stage. */
  private rounds = 0;

  constructor(choice: StageChoice = "all") {
    this.choose(choice);
  }

  /** The adult picked a stage, or every stage in turn. Returns the stage to show. */
  choose(choice: StageChoice): Stage {
    this.choice = choice;
    this.rounds = 0;
    if (choice !== "all") this.stage = choice;
    return this.stage;
  }

  /**
   * Tells the cycle the light changed. Returns the next stage when it is time to move
   * on, and undefined otherwise.
   */
  light(light: Light, crossing: boolean): Stage | undefined {
    if (this.choice !== "all") return undefined;
    if (light === "green") this.rounds++;
    if (light !== "yellow" || crossing || this.rounds < ROUNDS_PER_STAGE) return undefined;
    const index = STAGES.findIndex(({ id }) => id === this.stage);
    this.stage = STAGES[(index + 1) % STAGES.length]?.id ?? "sunny";
    this.rounds = 0;
    return this.stage;
  }
}
