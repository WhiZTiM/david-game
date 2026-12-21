import type { AdultAction } from "./input";

export type Control = [label: string, action: AdultAction];
/** A stepper's two buttons, down and up; either may be missing. */
export type Pair = [down: Control | undefined, up: Control | undefined];

/**
 * A game's adult buttons, sorted by what they are for, so the phone remote and the
 * menu show them the same way in every game:
 * - main: back, repeat and next, the buttons used all the time;
 * - level: easier and harder;
 * - round: the previous and next turn.
 * A game leaves out what it does not have.
 */
export function groupControls(controls: readonly Control[]): {
  main: Control[];
  level: Pair;
  round: Pair;
} {
  const find = (action: AdultAction) => controls.find(([, each]) => each === action);
  const present = (...found: (Control | undefined)[]) =>
    found.filter((each): each is Control => each !== undefined);
  return {
    main: present(find("back"), find("repeat"), find("next")),
    level: [find("easier"), find("harder")],
    round: [find("skip-back"), find("skip")],
  };
}
