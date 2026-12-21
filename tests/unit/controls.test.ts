import { expect, it } from "vitest";
import { groupControls } from "../../src/lib/controls";
import { Rounds, roundText } from "../../src/lib/rounds";

it("sorts a game's buttons into the main row, level and round", () => {
  const groups = groupControls([
    ["Easier", "easier"],
    ["Next one ⇥", "skip"],
    ["Next →", "next"],
    ["← Back", "back"],
    ["Harder", "harder"],
    ["Hear again", "repeat"],
  ]);
  expect(groups.main.map(([, action]) => action)).toEqual(["back", "repeat", "next"]);
  expect(groups.level.map((each) => each?.[1])).toEqual(["easier", "harder"]);
  // No previous round: the slot stays empty, so Next stays on the right.
  expect(groups.round.map((each) => each?.[1])).toEqual([undefined, "skip"]);
});

it("counts the rounds, then says the end", () => {
  const rounds = new Rounds(["a", "b"], 2);
  expect(roundText(rounds).en).toBe("1 of 2");
  rounds.next();
  expect(roundText(rounds).nl).toBe("2 van 2");
  rounds.next();
  expect(roundText(rounds).en).toBe("The end");
});
