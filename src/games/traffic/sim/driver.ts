/**
 * How drivers behave on one lane: speed up to a cruising speed, keep a gap to the car
 * in front, and stop at the line for a yellow or red light. Distances are scene units,
 * times are seconds. A vehicle's `front` is the x of its front bumper; it drives
 * towards larger x.
 */
import type { Light } from "./signal";

export interface Vehicle {
  id: number;
  /** What it is, e.g. "vehicles/car"; the renderer picks the drawing. */
  kind: string;
  front: number;
  length: number;
  speed: number;
  /** Seconds it has been standing still. */
  waited?: number;
  /** An emergency vehicle's siren and flashing lights are on. */
  siren?: boolean;
  /** What the driver decided when the light turned yellow. */
  yellow?: "stop" | "go";
  /**
   * This vehicle's own rates, as factors of the model's: a bus pulls away and brakes
   * gently, a police car briskly. Missing means 1.
   */
  rates?: Rates;
}

/** How quickly a vehicle speeds up and slows down, as factors of the model's rates. */
export interface Rates {
  accelerate: number;
  brake: number;
}

/** The comfortable rates of this vehicle under `model`. */
export function ratesOf(vehicle: Vehicle, model = CALM): Rates {
  return {
    accelerate: model.accelerate * (vehicle.rates?.accelerate ?? 1),
    brake: model.brake * (vehicle.rates?.brake ?? 1),
  };
}

export interface Lane {
  /** Where vehicles appear, off the left edge. */
  start: number;
  /** Where vehicles leave, off the right edge. */
  end: number;
  /** Vehicles stop with their front here when they must wait. */
  stopLine: number;
}

/** Everything that shapes how drivers move, in one place to tune. */
export interface DriverModel {
  cruise: number;
  accelerate: number;
  /** Comfortable braking; drivers start braking when they need about this much. */
  brake: number;
  /**
   * The hardest braking a driver will do for each light. A driver who would need more
   * is too close to stop, so drives on, as real drivers do.
   */
  maxBrake: Record<Light, number>;
  /** Space kept to the vehicle in front. */
  gap: number;
  /** Slack for the stop decision, so a car crawling up to the line never changes its mind. */
  slack: number;
  /**
   * On yellow, the car nearest the line may rush through instead of stopping: when it
   * is within `distance` of the line, with this `chance`, speeding up by `speedUp`.
   */
  rush: { distance: number; chance: number; speedUp: number };
  /** Drivers differ: each one's rates are its vehicle's, up to this fraction more or less. */
  spread: number;
}

/** Calm, slow traffic that a toddler can follow. */
export const CALM: DriverModel = {
  cruise: 170,
  accelerate: 90,
  brake: 110,
  maxBrake: { green: 0, yellow: 260, red: 700 },
  gap: 36,
  slack: 8,
  rush: { distance: 260, chance: 0.5, speedUp: 1.25 },
  spread: 0.2,
};

/** Braking needed to slow from `speed` to `target` within `distance`. */
function brakingFor(speed: number, target: number, distance: number): number {
  if (speed <= target) return 0;
  return (speed * speed - target * target) / (2 * Math.max(distance, 0.01));
}

/**
 * Whether the vehicle could still stop at the line for this light. Vehicles with gentle
 * brakes, such as buses, give up on stopping further back.
 */
export function canStop(vehicle: Vehicle, light: Light, lane: Lane, model = CALM): boolean {
  const distance = lane.stopLine - vehicle.front + model.slack;
  const hardest = model.maxBrake[light] * (vehicle.rates?.brake ?? 1);
  return brakingFor(vehicle.speed, 0, distance) <= hardest;
}

/** Whether the light holds this vehicle back at the stop line. */
export function mustStop(vehicle: Vehicle, light: Light, lane: Lane, model = CALM): boolean {
  if (light === "green" || vehicle.front > lane.stopLine) return false;
  // A driver who chose to go on yellow carries on, even if it turns red meanwhile.
  if (vehicle.yellow === "go") return false;
  if (light === "yellow" && vehicle.yellow === "stop") return true;
  return canStop(vehicle, light, lane, model);
}

/**
 * What a driver does when the light turns yellow. Too close to stop: go. The car
 * nearest the line, if near, may rush through. Everyone else stops.
 */
export function yellowChoice(
  vehicle: Vehicle,
  nearest: boolean,
  lane: Lane,
  random: () => number,
  model = CALM,
): "stop" | "go" {
  if (!canStop(vehicle, "yellow", lane, model)) return "go";
  const near = lane.stopLine - vehicle.front < model.rush.distance && vehicle.speed > 40;
  return nearest && near && random() < model.rush.chance ? "go" : "stop";
}

/**
 * Moves every vehicle forward by `dt` seconds. `vehicles` is ordered front to back:
 * the first is the one furthest along. Vehicles past the end of the lane are dropped.
 * With `hold`, people are on the crossing: whatever the light, no vehicle before the
 * stop line passes it.
 *
 * Each vehicle speeds up and brakes at its own comfortable rates. Behind a slower
 * vehicle it starts braking early enough for its own brakes, and if that is still not
 * enough, it brakes as hard as it must: vehicles never run into each other.
 */
export function drive(
  vehicles: readonly Vehicle[],
  light: Light,
  lane: Lane,
  dt: number,
  model = CALM,
  hold = false,
): Vehicle[] {
  const moved: Vehicle[] = [];
  for (const vehicle of vehicles) {
    const ahead = moved.at(-1);
    const rushing = light !== "green" && vehicle.yellow === "go" && vehicle.front <= lane.stopLine;
    const cruise = rushing ? model.cruise * model.rush.speedUp : model.cruise;
    const own = ratesOf(vehicle, model);
    const toCruise =
      vehicle.speed < cruise ? own.accelerate : vehicle.speed > cruise ? -own.brake : 0;
    let accel = toCruise;
    // The furthest it may get, and the speed it must not beat once there.
    let limit = Number.POSITIVE_INFINITY;
    let speedAtLimit = 0;

    const held = hold && vehicle.front <= lane.stopLine;
    if (held || mustStop(vehicle, light, lane, model)) {
      const needed = brakingFor(vehicle.speed, 0, lane.stopLine - vehicle.front);
      // Start braking a little before it is needed, so the stop is smooth.
      if (needed >= own.brake * 0.8) accel = Math.min(accel, -needed);
      limit = lane.stopLine;
    }
    if (ahead) {
      const keep = ahead.front - ahead.length - model.gap;
      const needed = brakingFor(vehicle.speed, ahead.speed, keep - vehicle.front);
      if (needed >= own.brake * 0.5) accel = Math.min(accel, -needed);
      if (keep < limit) {
        limit = keep;
        speedAtLimit = ahead.speed;
      }
    }

    let speed = Math.max(0, vehicle.speed + accel * dt);
    // Speeding up or easing down to cruising speed stops right there.
    if (accel === toCruise) {
      speed = vehicle.speed < cruise ? Math.min(speed, cruise) : Math.max(speed, cruise);
    }
    // The average of the old and new speed keeps braking smooth right to the end.
    let front = vehicle.front + ((vehicle.speed + speed) / 2) * dt;
    if (front >= limit) {
      front = Math.max(vehicle.front, limit);
      speed = Math.min(speed, speedAtLimit);
    }
    if (front - vehicle.length < lane.end) moved.push({ ...vehicle, front, speed });
  }
  return moved;
}
