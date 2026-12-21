import type { Text } from "./text";

/** Which turn of how many, for the phone remote: "3 of 5", or "The end". */
export function roundText(rounds: Rounds<unknown>): Text {
  const { at, of } = rounds.position;
  return at > of ? { en: "The end", nl: "Klaar" } : { en: `${at} of ${of}`, nl: `${at} van ${of}` };
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

/**
 * A short run of turns with a clear end. After the end, `next` adds one more turn
 * at a time, so the adult can stretch a session only while the child enjoys it.
 */
export class Rounds<T> {
  private index = 0;
  private planned: number;

  constructor(
    private readonly items: readonly T[],
    turns: number,
  ) {
    this.planned = Math.min(turns, items.length);
  }

  /** Undefined once all planned turns are done. */
  get current(): T | undefined {
    return this.index < this.planned ? this.items[this.index] : undefined;
  }

  get canAddTurn(): boolean {
    return this.planned < this.items.length;
  }

  /** Returns false when there was nowhere to go. */
  next(): boolean {
    if (this.current === undefined) {
      if (!this.canAddTurn) return false;
      this.planned += 1; // the index already points at the added turn
      return true;
    }
    this.index += 1;
    return true;
  }

  /** Which turn this is, counted from 1, and of how many; `at` passes `of` at the end. */
  get position(): { at: number; of: number } {
    return { at: this.index + 1, of: this.planned };
  }

  /** The items shown so far, up to and including the current one. */
  get dealt(): T[] {
    return this.items.slice(0, Math.min(this.planned, this.index + 1));
  }

  back(): boolean {
    if (this.index === 0) return false;
    this.index -= 1;
    return true;
  }
}

/**
 * Deals items like a shuffled deck of cards: every item comes once before any comes
 * again, so short rounds still get round to everything.
 */
export class Deck<T> {
  private left: T[] = [];
  private last: T | undefined;

  constructor(
    private readonly items: readonly T[],
    private readonly random: () => number = Math.random,
  ) {}

  /** The items not yet seen in this pass, then a fresh shuffle of the seen ones. */
  upcoming(): T[] {
    if (this.left.length === 0) {
      this.left = shuffle(this.items, this.random);
      // Don't start a new pass with the item that just ended the last one.
      if (this.left.length > 1 && this.left[0] === this.last)
        this.left.push(this.left.shift() as T);
    }
    const seen = this.items.filter((item) => !this.left.includes(item));
    return [...this.left, ...shuffle(seen, this.random)];
  }

  /** Marks items as seen. */
  deal(seen: readonly T[]): void {
    this.left = this.left.filter((item) => !seen.includes(item));
    this.last = seen.at(-1) ?? this.last;
  }
}
