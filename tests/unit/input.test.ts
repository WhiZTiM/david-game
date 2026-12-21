import { describe, expect, it } from "vitest";
import { adultAction, childSide, PressGate, sideIndex } from "../../src/lib/input";

describe("key mapping", () => {
  it("splits the keyboard into halves, with space in the middle", () => {
    expect(childSide("KeyA")).toBe("left");
    expect(childSide("KeyL")).toBe("right");
    expect(childSide("Space")).toBe("middle");
  });

  it("skips whole turns with Shift and an arrow", () => {
    expect(adultAction("ArrowRight", true)).toBe("skip");
    expect(adultAction("ArrowLeft", true)).toBe("skip-back");
    expect(adultAction("ArrowRight")).toBe("next");
    expect(adultAction("ArrowUp", true)).toBe("harder");
  });

  it("keeps adult keys away from the child", () => {
    for (const code of ["Escape", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Enter"]) {
      expect(adultAction(code)).toBeDefined();
      expect(childSide(code)).toBeUndefined();
    }
  });
});

describe("sideIndex", () => {
  it("picks by the side of the keyboard, and Space is the middle of three", () => {
    expect(sideIndex("left", 2)).toBe(0);
    expect(sideIndex("right", 2)).toBe(1);
    expect(sideIndex("middle", 2)).toBeUndefined();
    expect(sideIndex("left", 3)).toBe(0);
    expect(sideIndex("middle", 3)).toBe(1);
    expect(sideIndex("right", 3)).toBe(2);
  });
});

describe("PressGate", () => {
  it("counts mashing several keys as one press", () => {
    const gate = new PressGate(400);
    expect(gate.press("KeyA", 0)).toBe(true);
    expect(gate.press("KeyS", 1000)).toBe(false);
  });

  it("needs every key released before the next press", () => {
    const gate = new PressGate(400);
    gate.press("KeyA", 0);
    gate.press("KeyS", 10);
    gate.release("KeyA");
    expect(gate.press("KeyD", 1000)).toBe(false);
    gate.release("KeyS");
    gate.release("KeyD");
    expect(gate.press("KeyD", 2000)).toBe(true);
  });

  it("ignores rapid tapping during the cooldown", () => {
    const gate = new PressGate(400);
    gate.press("Space", 0);
    gate.release("Space");
    expect(gate.press("Space", 399)).toBe(false);
    gate.release("Space");
    expect(gate.press("Space", 400)).toBe(true);
  });

  it("recovers from lost keyups on reset", () => {
    const gate = new PressGate(400);
    gate.press("KeyA", 0);
    gate.reset();
    expect(gate.press("KeyA", 1000)).toBe(true);
  });
});
