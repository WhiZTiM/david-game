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
    if (!this.current) {
      if (!this.canAddTurn) return false;
      this.planned += 1; // the index already points at the added turn
      return true;
    }
    this.index += 1;
    return true;
  }

  back(): boolean {
    if (this.index === 0) return false;
    this.index -= 1;
    return true;
  }
}
