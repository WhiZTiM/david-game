/** A traffic light: changed by hand, or by itself on a timer. */

export type Light = "green" | "yellow" | "red";

const ORDER: Light[] = ["green", "yellow", "red"];

/** Green, then yellow, then red, then green again. */
export function nextLight(light: Light): Light {
  return ORDER[(ORDER.indexOf(light) + 1) % ORDER.length] as Light;
}

export function previousLight(light: Light): Light {
  return ORDER[(ORDER.indexOf(light) + ORDER.length - 1) % ORDER.length] as Light;
}

/** Seconds each light stays on when the lights change by themselves. */
export const TIMINGS: Record<Light, number> = { green: 7, yellow: 2.5, red: 6 };

/** Yellow never stays on longer than this, even when the lights change by key. */
export const YELLOW_LIMIT = 4;

export class Signal {
  /** Seconds the current light has been on. */
  private elapsed = 0;
  /** The light before yellow came on: yellow then leads to the other one. */
  private beforeYellow: Light = "green";

  constructor(
    public light: Light = "red",
    /** When true, `step` changes the light after its time is up. */
    public timed = false,
    private readonly timings: Record<Light, number> = TIMINGS,
  ) {}

  set(light: Light): void {
    if (light === "yellow" && this.light !== "yellow") this.beforeYellow = this.light;
    this.light = light;
    this.elapsed = 0;
  }

  setTimed(timed: boolean): void {
    this.timed = timed;
    this.elapsed = 0;
  }

  /**
   * The light that comes next. Yellow leads away from where it came from: after green
   * it is red, and after red (going back) it is green.
   */
  get next(): Light {
    if (this.light !== "yellow") return nextLight(this.light);
    return this.beforeYellow === "red" ? "green" : "red";
  }

  /** Lets time pass. Returns true when the light changed by itself. */
  step(dt: number): boolean {
    this.elapsed += dt;
    const yellow = this.light === "yellow" ? YELLOW_LIMIT : Number.POSITIVE_INFINITY;
    const timer = this.timed ? this.timings[this.light] : Number.POSITIVE_INFINITY;
    const limit = Math.min(yellow, timer);
    if (this.elapsed < limit) return false;
    this.set(this.next);
    return true;
  }
}
