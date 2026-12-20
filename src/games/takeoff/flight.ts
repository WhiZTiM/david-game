/**
 * How the car or plane moves, apart from the screen. Distances are scene units, times
 * seconds, angles degrees. `x` is how far along the runway it is, `altitude` how high
 * above it. The camera follows it along the runway, keeping it at `HOLD_AT` from the
 * left edge, until it is meant to leave the picture.
 */
import type { Action } from "./script";

/** Width of the picture. */
export const VIEW_WIDTH = 1000;
/** Where the camera keeps the vehicle while it follows. */
export const HOLD_AT = 330;
/** Height at which the plane holds after lifting off, so it stays in the picture. */
export const CLIMB_TO = 150;
/** Height of the plane coming back in to land, before touchdown. */
const FINAL = 90;
/** The nose must be up this far before the wheels leave the ground. */
const LIFT_PITCH = 8;

/** What the vehicle is aiming for; it moves toward each at its own rate. */
interface Target {
  speed: number;
  /** How quickly it changes speed. */
  accel: number;
  altitude: number;
  /** How quickly it climbs or descends. */
  climb: number;
  pitch: number;
  /** The camera follows it. */
  follow: boolean;
}

const STILL: Target = { speed: 0, accel: 200, altitude: 0, climb: 0, pitch: 0, follow: true };
const CLIMB: Target = {
  speed: 330,
  accel: 60,
  altitude: CLIMB_TO,
  climb: 60,
  pitch: 9,
  follow: true,
};
const LEAVE: Target = {
  speed: 520,
  accel: 140,
  altitude: 1400,
  climb: 170,
  pitch: 14,
  follow: false,
};
const APPROACH: Target = {
  speed: 260,
  accel: 60,
  altitude: FINAL,
  climb: 45,
  pitch: 0,
  follow: true,
};

const TARGETS: Record<Action, Target> = {
  ready: STILL,
  steady: STILL,
  go: { ...STILL, speed: 950, accel: 520, follow: false },
  cleared: { ...STILL, speed: 190, accel: 55 },
  v1: { ...STILL, speed: 300, accel: 80 },
  rotate: { ...CLIMB, pitch: 13 },
  "positive-rate": CLIMB,
  "gear-up": CLIMB,
  away: LEAVE,
  // Flies off, then comes back round from the left to land.
  approach: LEAVE,
  "gear-down": APPROACH,
  touchdown: { speed: 240, accel: 40, altitude: 0, climb: 40, pitch: 4, follow: true },
};

export class Flight {
  x = 0;
  altitude = 0;
  speed = 0;
  pitch = 0;
  /** The runway position at the left edge of the picture. */
  camera = -HOLD_AT;
  private target: Target = STILL;
  private coming: "back" | undefined;

  /** Where the vehicle is in the picture, from the left edge. */
  get screenX(): number {
    return this.x - this.camera;
  }

  /** Out of the picture, to the right or above. */
  get gone(): boolean {
    return this.screenX > VIEW_WIDTH + 400 || this.altitude > 700;
  }

  /** On the ground and standing still. */
  get stopped(): boolean {
    return this.altitude === 0 && this.speed === 0;
  }

  do(action: Action): void {
    if (action === "approach") this.coming = "back";
    // Gear down early, while the plane is still away: it comes back round first.
    else if (this.coming === "back" && action === "gear-down") return;
    else this.coming = undefined;
    this.target = TARGETS[action];
  }

  update(dt: number): void {
    const target = this.target;
    // After touchdown the brakes go on.
    const landed = target === TARGETS.touchdown && this.altitude === 0;
    const speed = landed ? 0 : target.speed;
    const accel = landed ? 90 : target.accel;
    this.speed = towards(this.speed, speed, accel * dt);
    this.pitch = towards(this.pitch, landed ? 0 : target.pitch, 12 * dt);
    // The nose comes up first; only then do the wheels leave the ground.
    const lifting = target.altitude > this.altitude && this.altitude === 0;
    if (!lifting || this.pitch >= LIFT_PITCH) {
      this.altitude = towards(this.altitude, target.altitude, target.climb * dt);
    }
    this.x += this.speed * dt;

    if (this.coming === "back" && this.gone) this.comeBack();
    if (target.follow) {
      // The camera only moves forward, so a plane coming in from the left flies into view.
      this.camera = Math.max(this.camera, this.x - HOLD_AT);
    }
  }

  /** Puts the plane off the left edge, gear up, coming in to land. */
  private comeBack(): void {
    this.coming = undefined;
    this.camera = this.x;
    this.x = this.camera - 350;
    this.altitude = FINAL + 140;
    this.speed = APPROACH.speed;
    this.pitch = 0;
    this.target = APPROACH;
  }
}

function towards(value: number, target: number, step: number): number {
  if (Math.abs(target - value) <= step) return target;
  return value + Math.sign(target - value) * step;
}
