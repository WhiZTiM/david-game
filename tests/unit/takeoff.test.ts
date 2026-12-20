import { describe, expect, it } from "vitest";
import { CLIMB_TO, Flight, HOLD_AT, VIEW_WIDTH } from "../../src/games/takeoff/flight";
import { type Action, changeLevel, SCRIPTS, Turn } from "../../src/games/takeoff/script";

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
    const rolling = run(["cleared"]);
    expect(rolling.speed).toBeGreaterThan(150);
    expect(rolling.altitude).toBe(0);
    expect(rolling.screenX).toBe(HOLD_AT);
    const fast = run(["cleared", "v1"]);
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

  it("flies away out of the picture on bye bye", () => {
    const flight = run(["cleared", "v1", "rotate", "positive-rate", "gear-up"]);
    flight.do("away");
    let seconds = 0;
    while (!flight.gone && seconds < 10) {
      fly(flight, 0.5);
      seconds += 0.5;
    }
    expect(flight.gone).toBe(true);
  });

  it("comes back round from the left to land, and stops on the runway", () => {
    const flight = run(["cleared", "v1", "rotate", "positive-rate", "gear-up"]);
    flight.do("approach");
    // Gear down early, while still away: it still comes back first.
    fly(flight, 1);
    flight.do("gear-down");
    let seen = false;
    for (let t = 0; t < 20 && !seen; t += 0.25) {
      fly(flight, 0.25);
      seen = flight.screenX > 0 && flight.screenX < VIEW_WIDTH && flight.altitude < 300;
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
