/**
 * Where everything goes on the scene, in its own units: 1200 across and 700 down, seen
 * from the side. The banks are on the left and right, with the river between, and an
 * island between two gaps.
 */
export const WIDTH = 1200;
export const HEIGHT = 700;
/** The top of the banks; a bridge that fits lies with its top here. */
export const GROUND = 470;
export const WATER = 580;
/** How thick a bridge is. */
export const DECK = 28;
/** The stone pillars on each side of a gap. A bridge must fit between them. */
export const PILLAR = { width: 34, height: 84 };
/** The ledge under each end of a bridge that fits. */
export const LEDGE = 14;
export const ISLAND = 210;
/** Where bridges wait to be picked: the middle of the plank. */
export const WAITING_Y = 170;
const TREAT = 110;

export interface Span {
  left: number;
  right: number;
}

export interface Layout {
  gaps: Span[];
  /** How much smaller things are drawn, so they fit beside two gaps. */
  scale: number;
  /** Centres of the crosser: at the start, then after each gap. */
  stops: number[];
  /** Centre of the treat on the far bank. */
  treat: number;
  treatSize: number;
}

/** Lays the gaps out side by side around the middle of the scene. */
export function layout(widths: readonly number[], crosserSize: number, treat: boolean): Layout {
  const total = widths.reduce((sum, width) => sum + width, 0) + ISLAND * (widths.length - 1);
  let x = (WIDTH - total) / 2;
  const gaps = widths.map((width) => {
    const span = { left: x, right: x + width };
    x += width + ISLAND;
    return span;
  });
  const scale = widths.length > 1 ? 0.8 : 1;
  const size = crosserSize * scale;
  const first = gaps[0] as Span;
  const last = gaps.at(-1) as Span;
  const start = Math.max(size / 2 + 10, (first.left - PILLAR.width) / 2);
  const islands = gaps.slice(1).map((gap, i) => ((gaps[i] as Span).right + gap.left) / 2);
  const treatSize = TREAT * scale;
  const treatAt = WIDTH - treatSize / 2 - 20;
  const farBank = last.right + PILLAR.width;
  const end = treat ? treatAt - treatSize / 2 - size * 0.42 : farBank + (WIDTH - farBank) / 2;
  return { gaps, scale, stops: [start, ...islands, end], treat: treatAt, treatSize };
}

/** Where the bridges wait, by the middle of each plank. */
export function waitingAt(count: number): number[] {
  return count === 3 ? [200, 600, 1000] : [300, 900];
}
