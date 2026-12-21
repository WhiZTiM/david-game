import { describe, expect, it } from "vitest";
import {
  CALM,
  canStop,
  drive,
  type Lane,
  mustStop,
  type Vehicle,
  yellowChoice,
} from "../../src/games/traffic/sim/driver";
import {
  type Light,
  nextLight,
  previousLight,
  Signal,
  TIMINGS,
  YELLOW_LIMIT,
} from "../../src/games/traffic/sim/signal";
import {
  CROSS_TIME,
  type Gait,
  LOOK,
  MOST_VEHICLES,
  type SimEvent,
  Simulation,
  STEP,
} from "../../src/games/traffic/sim/simulation";
import {
  hasPeople,
  ROUNDS_PER_STAGE,
  STAGE_CHOICES,
  STAGES,
  StageCycle,
} from "../../src/games/traffic/stages";

const lane: Lane = { start: -150, end: 1150, stopLine: 600 };
let ids = 0;
const car = (front: number, speed = CALM.cruise): Vehicle => ({
  id: ids++,
  kind: "vehicles/car",
  front,
  length: 120,
  speed,
});

/** Drives for `seconds` in small steps, as the simulation does. */
function run(vehicles: Vehicle[], light: Light, seconds: number): Vehicle[] {
  let now = vehicles;
  for (let t = 0; t < seconds; t += STEP) now = drive(now, light, lane, STEP);
  return now;
}

/** A repeatable stand-in for Math.random. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

const fleet = [
  { kind: "vehicles/car", length: 120, weight: 3 },
  { kind: "vehicles/fire-truck", length: 140, weight: 1 },
];
const simulation = (light: Light = "red") =>
  new Simulation({ lane, fleet, light, random: seeded(7) });

describe("the signal", () => {
  it("goes green, yellow, red, and round again", () => {
    expect(nextLight("green")).toBe("yellow");
    expect(nextLight("yellow")).toBe("red");
    expect(nextLight("red")).toBe("green");
    expect(previousLight("green")).toBe("red");
    expect(previousLight(nextLight("yellow"))).toBe("yellow");
  });

  it("changes by itself only when timed", () => {
    const manual = new Signal("green");
    expect(manual.step(100)).toBe(false);
    expect(manual.light).toBe("green");

    const timed = new Signal("green", true);
    expect(timed.step(TIMINGS.green - 0.1)).toBe(false);
    expect(timed.step(0.2)).toBe(true);
    expect(timed.light).toBe("yellow");
  });
});

describe("yellow", () => {
  it("turns red by itself after a while when it came after green", () => {
    const signal = new Signal("green");
    signal.set("yellow");
    expect(signal.step(YELLOW_LIMIT - 0.1)).toBe(false);
    expect(signal.step(0.2)).toBe(true);
    expect(signal.light).toBe("red");
    expect(signal.step(100)).toBe(false); // red waits for the key
  });

  it("turns green by itself when it came after red", () => {
    const signal = new Signal("red");
    signal.set("yellow");
    signal.step(YELLOW_LIMIT + 0.1);
    expect(signal.light).toBe("green");
  });

  it("leads away from where it came from when the key is pressed", () => {
    const sim = simulation("red");
    sim.previousLight(); // back from red to yellow
    expect(sim.light).toBe("yellow");
    sim.nextLight();
    expect(sim.light).toBe("green");
    sim.nextLight();
    sim.nextLight();
    expect(sim.light).toBe("red");
  });

  it("moves on in the simulation and says so", () => {
    const sim = simulation("green");
    sim.nextLight();
    const events: SimEvent[] = [];
    for (let t = 0; t < YELLOW_LIMIT + 0.5; t += 0.05) events.push(...sim.update(0.05));
    expect(events).toContainEqual({ type: "light", light: "red", by: "timer" });
  });
});

describe("drivers", () => {
  it("drive on green, and leave at the end of the lane", () => {
    const [moved] = run([car(100)], "green", 1);
    expect(moved?.front).toBeGreaterThan(100 + CALM.cruise * 0.9);
    expect(run([car(100)], "green", 10)).toEqual([]);
  });

  it("stop at the line on red, and wait there", () => {
    const [stopped] = run([car(100)], "red", 10);
    expect(stopped?.speed).toBe(0);
    expect(stopped?.front).toBeLessThanOrEqual(lane.stopLine);
    expect(stopped?.front).toBeGreaterThan(lane.stopLine - 5);
  });

  it("go again when red turns green", () => {
    const [going] = run(run([car(100)], "red", 10), "green", 2);
    expect(going?.front).toBeGreaterThan(lane.stopLine);
    expect(going?.speed).toBeGreaterThan(0);
  });

  it("stop at the line on yellow when they decided to stop", () => {
    const [stopping] = run([{ ...car(0), yellow: "stop" }], "yellow", 12);
    expect(stopping?.speed).toBe(0);
    expect(stopping?.front).toBeLessThanOrEqual(lane.stopLine);
  });

  it("speed up and go through when they decided to rush", () => {
    const [rushing] = run([{ ...car(lane.stopLine - 200), yellow: "go" }], "yellow", 1);
    expect(rushing?.front).toBeGreaterThan(lane.stopLine);
    expect(rushing?.speed).toBeGreaterThan(CALM.cruise);
  });

  it("brake smoothly, never in one jolt", () => {
    let vehicles = [car(200)];
    for (let t = 0; t < 8; t += STEP) {
      const before = vehicles[0]?.speed ?? 0;
      vehicles = drive(vehicles, "red", lane, STEP);
      expect(before - (vehicles[0]?.speed ?? 0)).toBeLessThan(5);
    }
  });

  it("drive on through yellow when too close to stop", () => {
    expect(mustStop(car(lane.stopLine - 20), "yellow", lane)).toBe(false);
    expect(mustStop(car(lane.stopLine - 400), "yellow", lane)).toBe(true);
    expect(mustStop(car(lane.stopLine + 10), "red", lane)).toBe(false);
    expect(mustStop(car(lane.stopLine - 1, 0), "red", lane)).toBe(true);
  });

  it("queue behind each other and never overlap", () => {
    const queue = run([car(300), car(120), car(-60)], "red", 15);
    expect(queue.map((vehicle) => vehicle.speed)).toEqual([0, 0, 0]);
    for (let i = 1; i < queue.length; i++) {
      const ahead = queue[i - 1] as Vehicle;
      expect((queue[i] as Vehicle).front).toBeLessThan(ahead.front - ahead.length);
    }
  });

  it("start one after another on green", () => {
    const [first, second] = run(run([car(300), car(120)], "red", 15), "green", 1.5);
    expect(first?.speed).toBeGreaterThan(0);
    expect(second?.front).toBeLessThan((first?.front ?? 0) - (first?.length ?? 0));
  });
});

describe("the simulation", () => {
  it("brings vehicles at random times, more often on a busier road", () => {
    const arrivals = (busy: number) => {
      const sim = new Simulation({ lane, fleet, light: "green", busy, random: seeded(3) });
      const times: number[] = [];
      for (let i = 0; i < 1200; i++) {
        if (sim.update(0.05).some((event) => event.type === "enter")) times.push(sim.time);
      }
      return times;
    };
    const quiet = arrivals(1);
    const busy = arrivals(5);
    expect(busy.length).toBeGreaterThan(quiet.length * 2);
    const gaps = busy.slice(1).map((time, i) => time - (busy[i] ?? 0));
    expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBeGreaterThan(5); // not a neat row
  });

  it("lets a long queue build on red, without overlapping", () => {
    const sim = new Simulation({ lane, fleet, light: "red", busy: 5, random: seeded(5) });
    for (let i = 0; i < 1200; i++) sim.update(0.05);
    expect(sim.vehicles.length).toBeGreaterThan(3);
    expect(sim.vehicles.length).toBeLessThanOrEqual(MOST_VEHICLES);
    for (let i = 1; i < sim.vehicles.length; i++) {
      const ahead = sim.vehicles[i - 1] as Vehicle;
      expect((sim.vehicles[i] as Vehicle).front).toBeLessThan(ahead.front - ahead.length);
    }
    sim.setBusy(99);
    expect(sim.busy).toBe(5);
    sim.setBusy(-3);
    expect(sim.busy).toBe(1);
  });

  it("idles the engines of cars waiting at red, and not of cars driving off on green", () => {
    const sim = simulation("red");
    expect(sim.idling).toBe(0);
    sim.queueAtLine(3);
    expect(sim.idling).toBe(3);
    sim.setLight("green");
    for (let i = 0; i < 60; i++) sim.update(0.05);
    expect(sim.vehicles.every((vehicle) => vehicle.speed > 20)).toBe(true);
    expect(sim.idling).toBe(0);
  });

  it("holds the queue on red, and lets it go on green", () => {
    const sim = simulation("red");
    sim.queueAtLine(2);
    for (let i = 0; i < 40; i++) sim.update(0.05);
    expect(sim.vehicles[0]?.front).toBe(lane.stopLine);
    sim.nextLight();
    const events: SimEvent[] = [];
    for (let i = 0; i < 200; i++) events.push(...sim.update(0.05));
    expect(events[0]).toEqual({ type: "light", light: "green", by: "command" });
    expect(events.some((event) => event.type === "leave")).toBe(true);
  });

  it("changes the light by timer and says so", () => {
    const sim = simulation("green");
    sim.setTimed(true);
    const events: SimEvent[] = [];
    for (let t = 0; t < TIMINGS.green + 0.5; t += 0.05) events.push(...sim.update(0.05));
    expect(events).toContainEqual({ type: "light", light: "yellow", by: "timer" });
  });

  it("is the same whatever the frame rate", () => {
    const fast = simulation("green");
    const slow = simulation("green");
    for (let i = 0; i < 240; i++) fast.update(1 / 120);
    for (let i = 0; i < 40; i++) slow.update(1 / 20);
    expect(fast.time).toBeCloseTo(slow.time, 5);
    expect(fast.vehicles).toEqual(slow.vehicles);
  });

  it("does not race to catch up after a long pause", () => {
    const sim = simulation("green");
    sim.update(30);
    expect(sim.time).toBeLessThan(0.3);
  });
});

describe("sirens", () => {
  const truck = (arriving: number) => ({
    kind: "vehicles/fire-truck",
    length: 140,
    weight: 1,
    siren: { arriving, patience: 5 },
  });

  it("go on when a fire truck waits too long", () => {
    const sim = new Simulation({ lane, fleet: [truck(0)], light: "red", random: seeded(1) });
    sim.queueAtLine(1);
    const events: SimEvent[] = [];
    for (let t = 0; t < 4.5; t += 0.05) events.push(...sim.update(0.05));
    expect(events.some((event) => event.type === "siren")).toBe(false);
    for (let t = 0; t < 1; t += 0.05) events.push(...sim.update(0.05));
    const siren = events.find((event) => event.type === "siren");
    expect(siren?.type === "siren" && siren.vehicle.front).toBe(lane.stopLine);
    expect(sim.vehicles[0]?.siren).toBe(true);
  });

  it("may already be on when it arrives", () => {
    const sim = new Simulation({ lane, fleet: [truck(1)], light: "green", random: seeded(1) });
    const entered = sim.update(0.1).find((event) => event.type === "enter");
    expect(entered?.type === "enter" && entered.vehicle.siren).toBe(true);
  });

  it("never sound on plain cars", () => {
    const sim = new Simulation({ lane, fleet, light: "red", busy: 5, random: seeded(2) });
    for (let i = 0; i < 600; i++) {
      for (const event of sim.update(0.05)) {
        if (event.type === "siren") expect(event.vehicle.kind).not.toBe("vehicles/car");
      }
    }
  });
});

describe("on yellow", () => {
  const always = () => 0;
  const never = () => 0.99;

  it("the nearest car may rush through, or stop", () => {
    const near = car(lane.stopLine - 200);
    expect(yellowChoice(near, true, lane, always)).toBe("go");
    expect(yellowChoice(near, true, lane, never)).toBe("stop");
  });

  it("cars further back, or far from the line, stop", () => {
    expect(yellowChoice(car(lane.stopLine - 200), false, lane, always)).toBe("stop");
    expect(yellowChoice(car(lane.stopLine - 500), true, lane, always)).toBe("stop");
  });

  it("a car too close to stop always goes", () => {
    expect(yellowChoice(car(lane.stopLine - 15), false, lane, never)).toBe("go");
  });

  it("nobody slows down just because it is yellow", () => {
    const sim = simulation("green");
    sim.vehicles = [car(-100)];
    sim.nextLight();
    sim.update(0.5);
    expect(sim.vehicles[0]?.speed).toBeGreaterThanOrEqual(CALM.cruise - 1);
  });

  it("a car rushing through carries on if it turns red", () => {
    const sim = simulation("green");
    sim.vehicles = [car(lane.stopLine - 200)];
    sim.vehicles[0] = { ...(sim.vehicles[0] as Vehicle), yellow: "go" };
    sim.nextLight(); // yellow
    sim.update(0.1);
    sim.nextLight(); // red
    let slowest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 30; i++) {
      sim.update(0.05);
      slowest = Math.min(slowest, sim.vehicles[0]?.speed ?? slowest);
    }
    expect(sim.vehicles[0]?.front).toBeGreaterThan(lane.stopLine);
    expect(slowest).toBeGreaterThan(CALM.cruise - 1);
  });

  it("in a queue, sometimes the first rushes, but the second stops", () => {
    let rushed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new Simulation({ lane, fleet, light: "green", random: seeded(seed) });
      sim.vehicles = [car(lane.stopLine - 150), car(lane.stopLine - 330)];
      sim.nextLight();
      sim.update(0.1);
      const [first, second] = sim.vehicles;
      if (first?.yellow === "go") rushed++;
      expect(second?.yellow).toBe("stop");
    }
    expect(rushed).toBeGreaterThan(3);
    expect(rushed).toBeLessThan(17);
  });
});

describe("vehicles of different temper", () => {
  const brisk = { accelerate: 1.3, brake: 1.3 };
  const gentle = { accelerate: 0.5, brake: 0.5 };

  it("pull away from the line at their own rates", () => {
    const [quick] = run([{ ...car(lane.stopLine, 0), rates: brisk }], "green", 1);
    const [slow] = run([{ ...car(lane.stopLine, 0), rates: gentle }], "green", 1);
    expect(quick?.speed).toBeCloseTo(CALM.accelerate * 1.3, 0);
    expect(slow?.speed).toBeCloseTo(CALM.accelerate * 0.5, 0);
  });

  it("with gentle brakes, give up on stopping for yellow further back", () => {
    const at = { ...car(lane.stopLine - 70), speed: CALM.cruise };
    expect(canStop(at, "yellow", lane)).toBe(true);
    expect(canStop({ ...at, rates: gentle }, "yellow", lane)).toBe(false);
  });

  it("brake early behind a slow vehicle, and never run into it", () => {
    // A gentle bus pulls away from the line, with brisk cars right behind it.
    const bus = { ...car(lane.stopLine, 0), length: 300, rates: gentle };
    let vehicles: Vehicle[] = [bus, { ...car(bus.front - 336, 0), rates: brisk }];
    vehicles = [...vehicles, { ...car(-40), rates: brisk }];
    for (let t = 0; t < 6; t += STEP) {
      vehicles = drive(vehicles, "green", lane, STEP);
      expectNoOverlap(vehicles);
    }
  });

  it("never collide in busy mixed traffic, whatever the lights do", () => {
    const mixed = [
      { kind: "vehicles/car", length: 120, weight: 4 },
      {
        kind: "vehicles/police-car",
        length: 120,
        weight: 1,
        rates: { accelerate: 1.3, brake: 1.3 },
      },
      { kind: "vehicles/bus", length: 315, weight: 2, rates: { accelerate: 0.5, brake: 0.6 } },
    ];
    for (const seed of [1, 2, 3, 4, 5]) {
      const random = seeded(seed);
      const sim = new Simulation({ lane, fleet: mixed, light: "green", busy: 5, random });
      const speeds = new Map<number, number>();
      let hardest = 0;
      for (let i = 0; i < 6000; i++) {
        if (i % 240 === 0) sim.setLight(random() < 0.5 ? "red" : sim.signal.next);
        sim.update(STEP);
        expectNoOverlap(sim.vehicles);
        for (const vehicle of sim.vehicles) {
          const before = speeds.get(vehicle.id) ?? vehicle.speed;
          hardest = Math.max(hardest, (before - vehicle.speed) / STEP);
          speeds.set(vehicle.id, vehicle.speed);
        }
      }
      // They slow down in time: nobody stops dead against the car in front.
      expect(hardest).toBeLessThanOrEqual(CALM.maxBrake.red);
    }
  });

  it("each driver varies a little from the vehicle's usual rates", () => {
    const sim = new Simulation({
      lane,
      fleet: [{ kind: "vehicles/bus", length: 300, weight: 1, rates: gentle }],
      random: seeded(11),
    });
    sim.queueAtLine(6);
    const rates = sim.vehicles.map((vehicle) => vehicle.rates?.accelerate ?? 1);
    for (const rate of rates) {
      expect(rate).toBeGreaterThanOrEqual(0.5 * (1 - CALM.spread));
      expect(rate).toBeLessThanOrEqual(0.5 * (1 + CALM.spread));
    }
    expect(new Set(rates).size).toBe(rates.length);
  });
});

describe("the crossing", () => {
  const crossing = { from: 640, to: 760 };
  const withPeople = (light: Light = "red", busy = 3, seed = 7) => {
    const sim = new Simulation({ lane, fleet, light, busy, crossing, random: seeded(seed) });
    sim.setPeople(true);
    return sim;
  };
  /** Runs until `done`, or for at most `seconds`; returns the events. */
  const until = (sim: Simulation, done: () => boolean, seconds = 30) => {
    const events: SimEvent[] = [];
    for (let t = 0; t < seconds && !done(); t += STEP) events.push(...sim.update(STEP));
    return events;
  };
  /** Any vehicle with part of its body on the zebra. */
  const onCrossing = (sim: Simulation) =>
    sim.vehicles.some(
      (vehicle) => vehicle.front > crossing.from && vehicle.front - vehicle.length < crossing.to,
    );

  it("people cross on red once the cars have stopped, with the walking man green", () => {
    const sim = withPeople("red");
    sim.queueAtLine(2);
    expect(sim.walk).toBe(false);
    sim.update(STEP * 2);
    expect(sim.walk).toBe(true); // the road is clear: the man turns green
    expect(sim.people?.crossing).toBe(false); // they look first
    const events = until(sim, () => sim.people?.crossing === true, LOOK + 0.5);
    expect(events).toContainEqual({ type: "cross", gait: "walk" });
    const crossed = until(sim, () => sim.people?.crossing === false);
    expect(crossed).toContainEqual({ type: "crossed", side: "far" });
    expect(sim.people?.side).toBe("far");
  });

  it("people wait while the cars' light is green, with the red man showing", () => {
    const sim = withPeople("green");
    for (let t = 0; t < 20; t += 0.05) {
      sim.update(0.05);
      expect(sim.walk).toBe(false);
      expect(sim.people?.crossing).toBe(false);
    }
  });

  it("people cross once on each red, then wait on the other side", () => {
    const sim = withPeople("red");
    until(sim, () => sim.people?.side === "far");
    until(sim, () => false, 20);
    expect(sim.people?.side).toBe("far");
    sim.setLight("green");
    sim.update(0.5);
    sim.setLight("red");
    until(sim, () => sim.people?.side === "near", 40);
    expect(sim.people?.side).toBe("near");
  });

  it("cars wait while anyone is on the crossing, even when it turns green", () => {
    const sim = withPeople("red", 5);
    sim.queueAtLine(3);
    until(sim, () => sim.people?.crossing === true);
    sim.setLight("green");
    // Nobody passes the line while they cross.
    while (sim.people?.crossing) {
      for (const vehicle of sim.vehicles) expect(vehicle.front).toBeLessThanOrEqual(lane.stopLine);
      sim.update(STEP);
    }
    expect(sim.people?.side).toBe("far");
    // Then the cars go.
    until(sim, () => false, 3);
    expect(Math.max(...sim.vehicles.map((vehicle) => vehicle.front))).toBeGreaterThan(
      lane.stopLine,
    );
  });

  it("people do not step out while a car is still on the crossing", () => {
    const sim = withPeople("red");
    sim.vehicles.push(car(crossing.from + 20, 60)); // ran the light, still crossing
    sim.update(STEP);
    expect(sim.walk).toBe(false);
    const startedAt = { car: 0 };
    until(
      sim,
      () => {
        if (onCrossing(sim)) startedAt.car = sim.time;
        return sim.people?.crossing === true;
      },
      10,
    );
    expect(sim.people?.crossing).toBe(true);
    expect(onCrossing(sim)).toBe(false);
    // They waited a moment after the car had gone.
    expect(sim.time - startedAt.car).toBeGreaterThanOrEqual(LOOK);
  });

  it("run is quicker than walk, and march slower", () => {
    const time = (gait: Gait) => {
      const sim = withPeople("red");
      sim.setGait(gait);
      until(sim, () => sim.people?.crossing === true);
      const start = sim.time;
      until(sim, () => sim.people?.crossing === false);
      return sim.time - start;
    };
    expect(time("walk")).toBeCloseTo(CROSS_TIME.walk, 1);
    expect(time("run")).toBeLessThan(time("walk"));
    expect(time("march")).toBeGreaterThan(time("walk"));
  });

  it("taking the people away waits until they are across", () => {
    const sim = withPeople("red");
    until(sim, () => sim.people?.crossing === true);
    sim.setPeople(false);
    expect(sim.people).toBeDefined();
    until(sim, () => sim.people === undefined);
    expect(sim.people).toBeUndefined();
    expect(sim.holding).toBe(false);
  });

  it("no vehicle is ever on the crossing while people are, whatever the lights do", () => {
    const mixed = [
      { kind: "vehicles/car", length: 120, weight: 4 },
      { kind: "vehicles/bus", length: 315, weight: 2, rates: { accelerate: 0.5, brake: 0.6 } },
    ];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const random = seeded(seed);
      const sim = new Simulation({ lane, fleet: mixed, light: "green", busy: 5, crossing, random });
      sim.setPeople(true);
      let crossings = 0;
      for (let i = 0; i < 8000; i++) {
        if (i % 200 === 0) sim.setLight(random() < 0.5 ? "red" : sim.signal.next);
        if (i % 700 === 0) sim.setGait((["walk", "run", "march"] as Gait[])[i % 3] ?? "walk");
        const events = sim.update(STEP);
        crossings += events.filter((event) => event.type === "cross").length;
        if (sim.people?.crossing) expect(onCrossing(sim)).toBe(false);
        expectNoOverlap(sim.vehicles);
      }
      expect(crossings).toBeGreaterThan(2);
    }
  });

  it("without a crossing, there are never people", () => {
    const sim = simulation("red");
    sim.setPeople(true);
    expect(sim.people).toBeUndefined();
    expect(sim.walk).toBe(false);
  });
});

describe("stages", () => {
  it("offers every stage in turn first, then each one", () => {
    expect(STAGE_CHOICES.map(([, label]) => label)).toEqual([
      "Every stage, in turn",
      "Sunny day",
      "The crossing",
      "Rain",
      "Night",
    ]);
    expect(STAGES.every(({ name }) => name.nl)).toBe(true);
    expect(STAGES.filter(({ id }) => hasPeople(id)).map(({ id }) => id)).toEqual([
      "crossing",
      "rain",
      "night",
    ]);
  });

  /** One time round: green, yellow, red. Returns any new stages. */
  const round = (cycle: StageCycle, crossing = false) =>
    (["green", "yellow", "red"] as Light[]).flatMap((light) => cycle.light(light, crossing) ?? []);

  it("in turn, moves on after the light has gone round twice, as it turns yellow", () => {
    const cycle = new StageCycle("all");
    expect(cycle.stage).toBe("sunny");
    const seen: string[] = [];
    for (let i = 0; i < ROUNDS_PER_STAGE * 4; i++) seen.push(...round(cycle));
    expect(seen).toEqual(["crossing", "rain", "night", "sunny"]);
    expect(cycle.light("green", false)).toBeUndefined();
    expect(cycle.light("yellow", false)).toBeUndefined();
  });

  it("never moves on while people are crossing", () => {
    const cycle = new StageCycle("all");
    round(cycle);
    expect(round(cycle, true)).toEqual([]);
    expect(round(cycle)).toEqual(["crossing"]);
  });

  it("stays on the stage the adult picked, and goes on from there in turn", () => {
    const cycle = new StageCycle("all");
    expect(cycle.choose("night")).toBe("night");
    for (let i = 0; i < 6; i++) expect(round(cycle)).toEqual([]);
    expect(cycle.choose("all")).toBe("night");
    round(cycle);
    expect(round(cycle)).toEqual(["sunny"]);
  });
});

function expectNoOverlap(vehicles: readonly Vehicle[]): void {
  for (let i = 1; i < vehicles.length; i++) {
    const ahead = vehicles[i - 1] as Vehicle;
    const behind = vehicles[i] as Vehicle;
    expect(behind.front, `vehicle ${behind.id} into ${ahead.id}`).toBeLessThanOrEqual(
      ahead.front - ahead.length,
    );
  }
}
