import { describe, expect, it } from "vitest";
import { CLIMB_TO, Flight, HOLD_AT, STABILIZE, VIEW_WIDTH } from "../../src/games/takeoff/flight";
import { jetMix } from "../../src/games/takeoff/jet-sound";
import {
  type Action,
  changeLevel,
  SCRIPTS,
  STAGES,
  scriptFor,
  stageFor,
  Turn,
  vehicleFor,
  WHEEL,
} from "../../src/games/takeoff/script";

/** Runs the flight for `seconds` in small steps. */
function fly(flight: Flight, seconds: number): Flight {
  for (let t = 0; t < seconds; t += 1 / 60) flight.update(1 / 60);
  return flight;
}

describe("the script", () => {
  it("has the child answer the adult's calls, and ends each level with the vehicle on its way", () => {
    expect(SCRIPTS[1].map((step) => step.action)).toEqual(["ready", "steady", "go"]);
    expect(SCRIPTS[2].filter((step) => step.who === "child").map((step) => step.call.en)).toEqual([
      "Rotate!",
      "Gear up!",
    ]);
    expect(SCRIPTS[3].filter((step) => step.who === "child").map((step) => step.call.en)).toEqual([
      "Rotate!",
      "Gear up!",
      "Gear down!",
    ]);
    // Every child step follows an adult call.
    for (const steps of Object.values(SCRIPTS)) {
      steps.forEach((step, i) => {
        if (step.who === "child") expect(steps[i - 1]?.who).toBe("adult");
      });
    }
  });

  it("waits for the adult's call: an early press is only a wobble", () => {
    const turn = new Turn(SCRIPTS[2]);
    expect(turn.press("child")).toEqual({ kind: "early" });
    expect(turn.current?.action).toBe("cleared");
    expect(turn.press("adult")).toMatchObject({ step: { action: "cleared" } });
    expect(turn.press("adult")).toMatchObject({ step: { action: "v1" } });
    expect(turn.press("child")).toMatchObject({ step: { action: "rotate" } });
    expect(turn.press("child")).toEqual({ kind: "early" });
  });

  it("lets the adult take the child's step, and ends when all steps are done", () => {
    const turn = new Turn(SCRIPTS[1]);
    turn.press("adult");
    turn.press("adult");
    expect(turn.press("adult")).toMatchObject({ step: { action: "go", who: "child" } });
    expect(turn.done).toBe(true);
    expect(turn.press("child")).toEqual({ kind: "done" });
    expect(turn.taken.length).toBe(3);
  });

  it("keeps the level between 1 and 3", () => {
    expect(changeLevel(1, -1)).toBe(1);
    expect(changeLevel(2, 1)).toBe(3);
    expect(changeLevel(3, 1)).toBe(3);
  });
});

describe("the stages", () => {
  it("fixes the car's wheel, screw and hammer in order, then ready, steady, go", () => {
    expect(WHEEL.map((step) => [step.who, step.call.en])).toEqual([
      ["adult", "Oh no! Here comes the wheel."],
      ["child", "Wheel on!"],
      ["adult", "Now the screw."],
      ["child", "Screw it!"],
      ["adult", "And the hammer."],
      ["child", "Bang bang!"],
      ["adult", "Ready…"],
      ["adult", "Steady…"],
      ["child", "Go!"],
    ]);
    // Every call has Dutch too.
    for (const step of WHEEL) expect(step.call.nl).toBeTruthy();
  });

  it("uses the car for the wheel at every level, and the level's script elsewhere", () => {
    for (const level of [1, 2, 3] as const) {
      expect(scriptFor("wheel", level)).toBe(WHEEL);
      expect(vehicleFor("wheel", level)).toBe("car");
      for (const stage of ["day", "night", "rain"] as const) {
        expect(scriptFor(stage, level)).toBe(SCRIPTS[level]);
        expect(vehicleFor(stage, level)).toBe(level === 1 ? "car" : "plane");
      }
    }
  });

  it("plays the chosen stage every turn, or every stage in turn", () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => stageFor("all", i))).toEqual([
      "day",
      "wheel",
      "night",
      "rain",
      "day",
      "wheel",
    ]);
    for (const stage of STAGES) {
      expect([0, 1, 2, 7].map((i) => stageFor(stage, i))).toEqual([stage, stage, stage, stage]);
    }
  });

  it("stands the car still while its wheel is fixed", () => {
    const flight = new Flight();
    for (const action of [
      "wheel-here",
      "wheel-on",
      "screw-here",
      "screw-it",
      "hammer-here",
      "bang",
    ] as const) {
      flight.do(action);
      fly(flight, 2);
    }
    expect(flight.stopped).toBe(true);
    expect(flight.screenX).toBe(HOLD_AT);
  });
});

describe("the flight", () => {
  const run = (actions: Action[], seconds = 4): Flight => {
    const flight = new Flight();
    for (const action of actions) {
      flight.do(action);
      fly(flight, seconds);
    }
    return flight;
  };

  it("stands still until the call", () => {
    const flight = run(["ready", "steady"]);
    expect(flight.stopped).toBe(true);
    expect(flight.screenX).toBe(HOLD_AT);
  });

  it("the car speeds off out of the picture on go", () => {
    const flight = run(["ready", "steady", "go"], 3);
    expect(flight.gone).toBe(true);
  });

  it("rolls along the runway in view, faster after V1, and stays on the ground", () => {
    const rolling = run(["cleared"], 7);
    expect(rolling.speed).toBeGreaterThan(150);
    expect(rolling.altitude).toBe(0);
    expect(rolling.screenX).toBe(HOLD_AT);
    const fast = run(["cleared", "v1"], 7);
    expect(fast.speed).toBeGreaterThan(rolling.speed);
    expect(fast.altitude).toBe(0);
  });

  it("lifts the nose before the wheels leave the ground, then climbs and holds in view", () => {
    const flight = run(["cleared", "v1"]);
    flight.do("rotate");
    fly(flight, 0.3);
    expect(flight.pitch).toBeGreaterThan(0);
    expect(flight.altitude).toBe(0);
    fly(flight, 6);
    expect(flight.altitude).toBe(CLIMB_TO);
    expect(flight.screenX).toBe(HOLD_AT);
  });

  it("flies away slowly and steadily, getting smaller, on bye bye", () => {
    const flight = run(["cleared", "v1", "rotate", "positive-rate", "gear-up"]);
    flight.do("away");
    const speeds: number[] = [];
    let seconds = 0;
    while (!flight.gone && seconds < 20) {
      fly(flight, 0.5);
      seconds += 0.5;
      speeds.push(flight.speed);
    }
    expect(flight.gone).toBe(true);
    // Long enough to watch it go, at a near constant speed, and no faster than the climb.
    expect(seconds).toBeGreaterThanOrEqual(6);
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(40);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(330);
    expect(flight.scale).toBeLessThan(0.7);
  });

  it("comes back round from the left to land, and stops on the runway", () => {
    const flight = run(["cleared", "v1", "rotate", "positive-rate", "gear-up"]);
    flight.do("approach");
    // Gear down early, while still away: it still comes back first.
    fly(flight, 1);
    flight.do("gear-down");
    let left = false;
    let seen = false;
    for (let t = 0; t < 30 && !seen; t += 0.25) {
      fly(flight, 0.25);
      left ||= flight.screenX < 0; // it comes back in from the left
      seen = left && flight.screenX > 0 && flight.screenX < VIEW_WIDTH && flight.altitude < 300;
    }
    expect(seen).toBe(true);
    fly(flight, 6);
    expect(flight.screenX).toBe(HOLD_AT);
    flight.do("touchdown");
    fly(flight, 10);
    expect(flight.stopped).toBe(true);
    expect(flight.screenX).toBe(HOLD_AT);
  });
});

describe("the engines", () => {
  it("are off until cleared, then settle at part power before full power", () => {
    const flight = new Flight();
    fly(flight, 1);
    expect(flight.thrust).toBe(0);
    flight.do("cleared");
    fly(flight, STABILIZE / 0.3 + 0.5);
    expect(flight.thrust).toBeCloseTo(STABILIZE, 2);
    // While they spool, the plane barely moves.
    expect(flight.speed).toBeLessThan(30);
    fly(flight, 4);
    expect(flight.thrust).toBe(1);
    expect(flight.speed).toBeGreaterThan(100);
  });

  it("ease back for the climb, roar in reverse after touchdown, then stop", () => {
    const flight = new Flight();
    for (const action of ["cleared", "v1", "rotate", "positive-rate"] as const) {
      flight.do(action);
      fly(flight, 5);
    }
    expect(flight.thrust).toBeLessThan(1);
    flight.do("approach");
    fly(flight, 12);
    flight.do("gear-down");
    fly(flight, 6);
    flight.do("touchdown");
    let reverse = 0;
    for (let t = 0; t < 15; t += 0.1) {
      fly(flight, 0.1);
      if (flight.altitude === 0) reverse = Math.max(reverse, flight.thrust);
    }
    expect(reverse).toBeGreaterThan(0.5);
    expect(flight.stopped).toBe(true);
    expect(flight.thrust).toBe(0);
  });

  it("sound silent when off, louder and higher with thrust, quieter and duller far away", () => {
    expect(jetMix(0, 0).master).toBe(0);
    const idle = jetMix(0.2, 0);
    const full = jetMix(1, 0);
    expect(full.roar).toBeGreaterThan(idle.roar);
    expect(full.roarCutoff).toBeGreaterThan(idle.roarCutoff);
    expect(full.whinePitch).toBeGreaterThan(idle.whinePitch);
    const far = jetMix(1, 0.8);
    expect(far.master).toBeLessThan(full.master / 4);
    expect(far.roarCutoff).toBeLessThan(full.roarCutoff);
    expect(jetMix(1, 1).master).toBe(0);
  });
});
