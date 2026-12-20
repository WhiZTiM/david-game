import { expect, it } from "vitest";
import { Deck, Rounds, shuffle } from "../../src/lib/rounds";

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

it("rounds know which items were shown", () => {
  const rounds = new Rounds(["a", "b", "c", "d"], 2);
  expect(rounds.dealt).toEqual(["a"]);
  rounds.next();
  rounds.next();
  expect(rounds.current).toBeUndefined();
  expect(rounds.dealt).toEqual(["a", "b"]);
  rounds.next(); // one more
  expect(rounds.dealt).toEqual(["a", "b", "c"]);
});

it("a deck shows every item before any comes again", () => {
  const items = Array.from({ length: 29 }, (_, i) => i);
  const deck = new Deck(items);
  const shown: number[] = [];
  for (let round = 0; round < 10; round++) {
    const turn = deck.upcoming().slice(0, 3);
    deck.deal(turn);
    shown.push(...turn);
  }
  expect(new Set(shown.slice(0, 29)).size).toBe(29);
});

it("a new pass does not start with the item that ended the last", () => {
  for (let seed = 0; seed < 50; seed++) {
    const deck = new Deck(["a", "b", "c"]);
    const first = deck.upcoming();
    deck.deal(first);
    expect(deck.upcoming()[0]).not.toBe(first[2]);
  }
});

it("counts 0 and other falsy items as turns, not as the end", () => {
  const rounds = new Rounds([0, 1, 2], 3);
  expect(rounds.current).toBe(0);
  rounds.next();
  expect(rounds.current).toBe(1);
  expect(rounds.dealt).toEqual([0, 1]);
});
