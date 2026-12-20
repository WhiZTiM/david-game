import { expect, it } from "vitest";
import { Rounds, shuffle } from "../../src/lib/rounds";

it("shuffles without losing or changing items", () => {
  const items = [1, 2, 3, 4, 5];
  expect(shuffle(items).sort()).toEqual([1, 2, 3, 4, 5]);
  expect(items).toEqual([1, 2, 3, 4, 5]);
});

it("ends after the planned turns, then adds one turn at a time", () => {
  const rounds = new Rounds(["a", "b", "c"], 2);
  expect(rounds.current).toBe("a");
  rounds.next();
  expect(rounds.current).toBe("b");
  rounds.next();
  expect(rounds.current).toBeUndefined();
  rounds.next();
  expect(rounds.current).toBe("c");
  rounds.next();
  expect(rounds.canAddTurn).toBe(false);
  expect(rounds.next()).toBe(false);
  expect(rounds.current).toBeUndefined();
});

it("goes back, but not before the start", () => {
  const rounds = new Rounds(["a", "b"], 2);
  expect(rounds.back()).toBe(false);
  rounds.next();
  rounds.next();
  expect(rounds.back()).toBe(true);
  expect(rounds.current).toBe("b");
});
