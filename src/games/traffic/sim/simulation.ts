/**
 * A small traffic simulation: one lane, one traffic light, a stream of vehicles.
 * It knows nothing of the screen. A game sends it commands, calls `update` each
 * animation frame, draws `vehicles`, and reacts to the events `update` returns.
 *
 * Time moves in fixed steps, so a run is the same whatever the frame rate, and tests
 * can replay it exactly with a seeded `random`.
 */
import {
  CALM,
  type DriverModel,
  drive,
  type Lane,
  type Rates,
  ratesOf,
  type Vehicle,
  yellowChoice,
} from "./driver";
import { type Light, previousLight, Signal } from "./signal";

export type SimEvent =
  | { type: "light"; light: Light; by: "command" | "timer" }
  | { type: "enter"; vehicle: Vehicle }
  | { type: "leave"; vehicle: Vehicle }
  /** An emergency vehicle turned its siren on. */
  | { type: "siren"; vehicle: Vehicle }
  /** The people stepped onto the crossing. */
  | { type: "cross"; gait: Gait }
  /** The people reached the other side. */
  | { type: "crossed"; side: Side };

/** How the people cross the road. */
export type Gait = "walk" | "run" | "march";
export const GAITS: Gait[] = ["walk", "run", "march"];
/** Seconds it takes to cross, for each way of crossing. */
export const CROSS_TIME: Record<Gait, number> = { walk: 5, run: 2.6, march: 6 };
/** Seconds the road is clear, with the walking man green, before the people step out. */
export const LOOK = 1;
/** Which pavement the people stand on: the near one, at the bottom, or the far one. */
export type Side = "near" | "far";

/** A zebra crossing over the lane, beyond the stop line: from x `from` to x `to`. */
export interface Crossing {
  from: number;
  to: number;
}

/** People waiting to cross, or crossing, at the zebra crossing. */
export interface People {
  side: Side;
  gait: Gait;
  /** On the crossing now. */
  crossing: boolean;
  /** How far across, from 0 to 1, while crossing. */
  progress: number;
  /** They crossed already on this red, so they wait for the next one. */
  crossed: boolean;
  /** Seconds the road has been clear for them on this red. */
  clear: number;
}

/** A kind of vehicle that may come along, and how often compared with the others. */
export interface VehicleType {
  kind: string;
  length: number;
  weight: number;
  /** How quickly it speeds up and brakes, as factors of the driver model's. Missing means 1. */
  rates?: Rates;
  /** Emergency vehicles have a siren. */
  siren?: {
    /** Chance, from 0 to 1, that it arrives with the siren already on. */
    arriving: number;
    /** Seconds it waits standing still before it turns the siren on. */
    patience: number;
  };
}

export interface SimulationOptions {
  lane: Lane;
  fleet: VehicleType[];
  light?: Light;
  /** How busy the road is, from 1 (very quiet) to 5 (very busy). */
  busy?: number;
  model?: DriverModel;
  random?: () => number;
  /** A zebra crossing beyond the stop line, where people may cross. */
  crossing?: Crossing;
}

/** Seconds per step. */
export const STEP = 1 / 60;
/** At most this much time is caught up at once, say after the tab was hidden. */
const MAX_CATCH_UP = 0.25;
/** Speed of a vehicle as it comes onto the lane. */
const ENTRY_SPEED = 120;
/** Average seconds between arrivals, for each level of busy. */
export const ARRIVALS = [7, 4.5, 3, 2, 1.3];
/** Enough to fill the queue off screen; more would only cost time. */
export const MOST_VEHICLES = 16;
/** Slower than this, in px/s, a vehicle counts as standing. */
const STANDING = 20;
/** Space at the start of the lane a new vehicle needs to come on, beyond the usual gap. */
const ENTRY_ROOM = 30;
/** Space people leave between the crossing and a vehicle that has passed it. */
const CROSSING_ROOM = 10;
/** A vehicle before the line this close to it must stand still before people step out. */
const LOOK_DISTANCE = 260;

export class Simulation {
  readonly lane: Lane;
  readonly signal: Signal;
  /** Ordered front to back: the first is furthest along the lane. */
  vehicles: Vehicle[] = [];
  /** From 1 (very quiet) to 5 (very busy). */
  busy: number;
  /** Seconds simulated so far. */
  time = 0;
  readonly crossing?: Crossing;
  /** The people at the crossing, when there are any. */
  people?: People;

  private readonly fleet: VehicleType[];
  private readonly model: DriverModel;
  private readonly random: () => number;
  private nextId = 0;
  /** When the next vehicle is due; it comes as soon as there is room. */
  private nextArrival = 0;
  private pending = 0;
  private events: SimEvent[] = [];
  /** The people go once they have finished crossing. */
  private leaving = false;

  constructor(options: SimulationOptions) {
    this.lane = options.lane;
    this.fleet = options.fleet;
    this.signal = new Signal(options.light ?? "red");
    this.busy = options.busy ?? 3;
    this.model = options.model ?? CALM;
    this.random = options.random ?? Math.random;
    this.crossing = options.crossing;
  }

  get light(): Light {
    return this.signal.light;
  }

  // Commands

  setLight(light: Light): void {
    this.signal.set(light);
    this.events.push({ type: "light", light, by: "command" });
  }

  nextLight(): void {
    this.setLight(this.signal.next);
  }

  previousLight(): void {
    this.setLight(previousLight(this.light));
  }

  setTimed(timed: boolean): void {
    this.signal.setTimed(timed);
  }

  setBusy(level: number): void {
    this.busy = Math.max(1, Math.min(ARRIVALS.length, level));
    this.nextArrival = Math.min(this.nextArrival, this.time + this.arrivalGap());
  }

  /**
   * Puts people at the crossing, or takes them away. People already crossing finish
   * first: the vehicles wait for them.
   */
  setPeople(on: boolean): void {
    if (!this.crossing) return;
    if (on) {
      this.leaving = false;
      this.people ??= {
        side: "near",
        gait: "walk",
        crossing: false,
        progress: 0,
        crossed: false,
        clear: 0,
      };
    } else if (!this.people?.crossing) {
      this.people = undefined;
    } else {
      this.leaving = true;
    }
  }

  /** How the people cross, now or next time. */
  setGait(gait: Gait): void {
    if (this.people) this.people.gait = gait;
  }

  /** The walking man is green: the cars' light is red, and the people may cross now. */
  get walk(): boolean {
    const people = this.people;
    if (!people || this.light !== "red") return false;
    return people.crossing || (!people.crossed && people.clear > 0);
  }

  /** People are on the crossing, so vehicles before the line must wait. */
  get holding(): boolean {
    return this.people?.crossing ?? false;
  }

  /**
   * Whether the road is safe to cross: the light is red, nothing is on or just past
   * the crossing, nobody is rushing through, and the first vehicle near the line stands.
   */
  get clearToCross(): boolean {
    const crossing = this.crossing;
    if (!crossing || this.light !== "red") return false;
    let first: Vehicle | undefined;
    for (const vehicle of this.vehicles) {
      if (vehicle.front > this.lane.stopLine) {
        if (vehicle.front - vehicle.length < crossing.to + CROSSING_ROOM) return false;
        continue;
      }
      if (vehicle.yellow === "go") return false;
      first ??= vehicle;
    }
    if (!first) return true;
    return first.speed < 1 || this.lane.stopLine - first.front > LOOK_DISTANCE;
  }

  /**
   * Vehicles with their engines idling: those coming up to or waiting at the line
   * while it isn't green, and any that are standing still.
   */
  get idling(): number {
    return this.vehicles.filter(
      (vehicle) =>
        vehicle.speed < STANDING || (this.light !== "green" && vehicle.front <= this.lane.stopLine),
    ).length;
  }

  /** Puts `count` vehicles waiting in a queue at the stop line. */
  queueAtLine(count: number): void {
    let front = this.lane.stopLine;
    for (let i = 0; i < count; i++) {
      const vehicle = this.makeVehicle(front, 0);
      this.vehicles.push(vehicle);
      front -= vehicle.length + this.model.gap;
    }
  }

  // Time

  /** Lets `seconds` of real time pass, in fixed steps. Returns what happened. */
  update(seconds: number): SimEvent[] {
    this.pending = Math.min(this.pending + seconds, MAX_CATCH_UP);
    while (this.pending >= STEP) {
      this.pending -= STEP;
      this.step();
    }
    const events = this.events;
    this.events = [];
    return events;
  }

  private step(): void {
    this.time += STEP;
    if (this.signal.step(STEP)) {
      this.events.push({ type: "light", light: this.light, by: "timer" });
    }

    this.walkPeople();
    const before = this.vehicles;
    this.vehicles = drive(before, this.light, this.lane, STEP, this.model, this.holding);
    if (this.vehicles.length < before.length) {
      const still = new Set(this.vehicles.map((vehicle) => vehicle.id));
      for (const vehicle of before) {
        if (!still.has(vehicle.id)) this.events.push({ type: "leave", vehicle });
      }
    }

    this.decideYellow();
    for (const vehicle of this.vehicles) this.wait(vehicle);
    this.arrive();
  }

  /** People step out once the road has been clear a moment, once each red, and cross. */
  private walkPeople(): void {
    const people = this.people;
    if (!people) return;
    if (people.crossing) {
      people.progress += STEP / CROSS_TIME[people.gait];
      if (people.progress < 1) return;
      people.crossing = false;
      people.progress = 0;
      people.crossed = true;
      people.side = people.side === "near" ? "far" : "near";
      this.events.push({ type: "crossed", side: people.side });
      if (this.leaving) {
        this.leaving = false;
        this.people = undefined;
      }
      return;
    }
    if (this.light !== "red") {
      people.crossed = false;
      people.clear = 0;
      return;
    }
    if (people.crossed || this.leaving) return;
    people.clear = this.clearToCross ? people.clear + STEP : 0;
    if (people.clear >= LOOK) {
      people.crossing = true;
      people.progress = 0;
      this.events.push({ type: "cross", gait: people.gait });
    }
  }

  /** Each driver before the line decides once, when they first see yellow. */
  private decideYellow(): void {
    let nearest = true;
    for (const vehicle of this.vehicles) {
      if (this.light === "green") vehicle.yellow = undefined;
      if (this.light !== "yellow") continue;
      if (vehicle.front > this.lane.stopLine) continue;
      vehicle.yellow ??= yellowChoice(vehicle, nearest, this.lane, this.random, this.model);
      nearest = false;
    }
  }

  /** Counts how long a vehicle has stood still, and lets an impatient one sound its siren. */
  private wait(vehicle: Vehicle): void {
    vehicle.waited = vehicle.speed < 1 ? (vehicle.waited ?? 0) + STEP : 0;
    const siren = this.typeOf(vehicle)?.siren;
    if (siren && !vehicle.siren && vehicle.waited >= siren.patience) {
      vehicle.siren = true;
      this.events.push({ type: "siren", vehicle });
    }
  }

  /** Vehicles come at random times, as soon as there is room once they are due. */
  private arrive(): void {
    if (this.time < this.nextArrival || this.vehicles.length >= MOST_VEHICLES) return;
    const last = this.vehicles.at(-1);
    // Room to spare behind the last vehicle, beyond the gap drivers keep.
    const room = last ? last.front - last.length - this.model.gap - this.lane.start : Infinity;
    if (room < ENTRY_ROOM) return;
    const vehicle = this.makeVehicle(this.lane.start, ENTRY_SPEED);
    if (last) {
      // Come on no faster than it can comfortably slow to the speed of the one in front.
      const brake = ratesOf(vehicle, this.model).brake;
      vehicle.speed = Math.min(ENTRY_SPEED, Math.sqrt(last.speed ** 2 + 2 * brake * room));
    }
    const siren = this.typeOf(vehicle)?.siren;
    if (siren && this.random() < siren.arriving) vehicle.siren = true;
    this.vehicles.push(vehicle);
    this.events.push({ type: "enter", vehicle });
    this.nextArrival = this.time + this.arrivalGap();
  }

  /** A random wait around the average for how busy the road is. */
  private arrivalGap(): number {
    const average = ARRIVALS[this.busy - 1] ?? 3;
    return average * (0.35 + this.random() * 1.3);
  }

  private typeOf(vehicle: Vehicle): VehicleType | undefined {
    return this.fleet.find((type) => type.kind === vehicle.kind);
  }

  private makeVehicle(front: number, speed: number): Vehicle {
    const total = this.fleet.reduce((sum, type) => sum + type.weight, 0);
    let roll = this.random() * total;
    let type = this.fleet[0];
    for (const candidate of this.fleet) {
      type = candidate;
      roll -= candidate.weight;
      if (roll < 0) break;
    }
    if (!type) throw new Error("The fleet is empty");
    // Each driver is a little brisker or gentler than the vehicle's usual.
    const vary = () => 1 + (this.random() * 2 - 1) * this.model.spread;
    const rates = {
      accelerate: (type.rates?.accelerate ?? 1) * vary(),
      brake: (type.rates?.brake ?? 1) * vary(),
    };
    return { id: this.nextId++, kind: type.kind, length: type.length, front, speed, rates };
  }
}
