/**
 * How the car or plane moves, apart from the screen. Distances are scene units, times
 * seconds, angles degrees. `x` is how far along the runway it is, `altitude` how high
 * above it. The camera follows it along the runway, keeping it at `HOLD_AT` from the
 * left edge, until it is meant to leave the picture.
 *
 * The plane's engines have a `thrust` from 0 (off) to 1 (take-off power). They spool
 * slowly, as real ones do, and the plane only gets going as the thrust builds.
 */
import type { Action } from "./script";

/** Width of the picture. */
export const VIEW_WIDTH = 1000;
/** Where the camera keeps the vehicle while it follows. */
export const HOLD_AT = 330;
/** Height at which the plane holds after lifting off, so it stays in the picture. */
export const CLIMB_TO = 150;
/** Height above which a plane has left the top of the picture. */
const TOP = 560;
/** Height of the plane coming back in to land, before touchdown. */
const FINAL = 90;
/** The nose must be up this far before the wheels leave the ground. */
const LIFT_PITCH = 8;
/** Thrust the engines pause at on the take-off roll, before full power. */
export const STABILIZE = 0.45;
/** Seconds they hold there. */
const STABILIZE_FOR = 1.2;
/** Thrust change per second: engines are slow to spool up, a little quicker to wind down. */
const SPOOL_UP = 0.3;
const SPOOL_DOWN = 0.35;

/** What the vehicle is aiming for; it moves toward each at its own rate. */
interface Target {
  speed: number;
  /** How quickly it changes speed. */
  accel: number;
  altitude: number;
  /** How quickly it climbs or descends. */
  climb: number;
  pitch: number;
  /**
   * How much of its speed shows as movement across the picture: 0 and the camera keeps
   * it in place, 1 and the camera stays put while it drives off.
   */
  drift: number;
  /** Size in the picture: below 1 it is further away. */
  scale: number;
  thrust: number;
  /** On the take-off roll the engines first settle at part power. */
  stabilize?: boolean;
}

const STILL: Target = {
  speed: 0,
  accel: 200,
  altitude: 0,
  climb: 0,
  pitch: 0,
  drift: 0,
  scale: 1,
  thrust: 0,
};
const CLIMB: Target = {
  speed: 330,
  accel: 60,
  altitude: CLIMB_TO,
  climb: 60,
  pitch: 9,
  drift: 0,
  scale: 1,
  thrust: 0.9,
};
/** A slow, steady climb out of the picture, getting smaller in the distance. */
const LEAVE: Target = {
  ...CLIMB,
  speed: 300,
  accel: 15,
  altitude: 2000,
  climb: 25,
  pitch: 8,
  drift: 0.3,
  scale: 0.35,
  thrust: 0.8,
};
const APPROACH: Target = {
  speed: 260,
  accel: 60,
  altitude: FINAL,
  climb: 45,
  pitch: 0,
  drift: 0,
  scale: 1,
  thrust: 0.35,
};

const TARGETS: Record<Action, Target> = {
  "wheel-here": STILL,
  "wheel-on": STILL,
  "screw-here": STILL,
  "screw-it": STILL,
  "hammer-here": STILL,
  bang: STILL,
  ready: STILL,
  steady: STILL,
  go: { ...STILL, speed: 950, accel: 520, drift: 1 },
  cleared: { ...STILL, speed: 190, accel: 55, thrust: 1, stabilize: true },
  v1: { ...STILL, speed: 300, accel: 80, thrust: 1 },
  rotate: { ...CLIMB, pitch: 13, thrust: 1 },
  "positive-rate": CLIMB,
  "gear-up": CLIMB,
  away: LEAVE,
  // Flies off, then comes back round from the left to land.
  approach: LEAVE,
  "gear-down": APPROACH,
  touchdown: { ...APPROACH, speed: 240, accel: 40, altitude: 0, climb: 40, pitch: 4, thrust: 0.2 },
};

export class Flight {
  x = 0;
  altitude = 0;
  speed = 0;
  pitch = 0;
  scale = 1;
  thrust = 0;
  /** The runway position at the left edge of the picture. */
  camera = -HOLD_AT;
  private target: Target = STILL;
  private coming: "back" | undefined;
  /** Seconds the engines have held at part power on this take-off roll. */
  private settled = 0;

  /** Where the vehicle is in the picture, from the left edge. */
  get screenX(): number {
    return this.x - this.camera;
  }

  /** Out of the picture, to the right or above. */
  get gone(): boolean {
    return this.screenX > VIEW_WIDTH + 100 || this.altitude > TOP;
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
    // After touchdown the brakes go on, with a roar of reverse thrust while fast.
    const landed = target === TARGETS.touchdown && this.altitude === 0;
    this.spool(landed ? (this.speed > 80 ? 0.7 : 0) : target.thrust, target, dt);

    let accel = landed ? 90 : target.accel;
    // A plane on the runway gets going only as its engines build up.
    if (!landed && target.thrust > 0 && this.altitude === 0 && this.speed < target.speed) {
      accel *= Math.min(1, Math.max(0.05, (this.thrust - 0.3) / 0.6));
    }
    this.speed = towards(this.speed, landed ? 0 : target.speed, accel * dt);
    this.pitch = towards(this.pitch, landed ? 0 : target.pitch, 12 * dt);
    // Shrinks slowly into the distance; grows back a little quicker coming in to land.
    this.scale = towards(this.scale, target.scale, (target.scale > this.scale ? 0.12 : 0.08) * dt);
    // The nose comes up first; only then do the wheels leave the ground.
    const lifting = target.altitude > this.altitude && this.altitude === 0;
    if (!lifting || this.pitch >= LIFT_PITCH) {
      this.altitude = towards(this.altitude, target.altitude, target.climb * dt);
    }
    this.x += this.speed * dt;

    if (this.coming === "back" && this.gone) this.comeBack();
    if (target.drift === 0) {
      // The camera only moves forward, so a plane coming in from the left flies into view.
      this.camera = Math.max(this.camera, this.x - HOLD_AT);
    } else {
      this.camera += this.speed * (1 - target.drift) * dt;
    }
  }

  private spool(aim: number, target: Target, dt: number): void {
    if (target.stabilize && this.settled < STABILIZE_FOR) {
      aim = STABILIZE;
      if (Math.abs(this.thrust - STABILIZE) < 0.01) this.settled += dt;
    }
    const rate = aim > this.thrust ? SPOOL_UP : SPOOL_DOWN;
    this.thrust = towards(this.thrust, aim, rate * dt);
  }

  /** Puts the plane off the left edge, gear up, coming in to land from the distance. */
  private comeBack(): void {
    this.coming = undefined;
    this.x = this.camera - 250;
    this.altitude = FINAL + 170;
    this.speed = APPROACH.speed;
    this.pitch = 0;
    this.scale = 0.55;
    this.target = APPROACH;
  }
}

function towards(value: number, target: number, step: number): number {
  if (Math.abs(target - value) <= step) return target;
  return value + Math.sign(target - value) * step;
}
