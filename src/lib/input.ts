/**
 * Toddler-proof keyboard input.
 *
 * Any letter/number/space key is a child key; its half of the keyboard gives the
 * side. A few edge keys belong to the adult. Holding or mashing counts as one press.
 */
export type ChildSide = "left" | "right" | "middle";
export type AdultAction =
  | "menu"
  /** One small step: the next question, opening a door, the next door. */
  | "next"
  | "back"
  /** A whole turn at once: Shift with an arrow. */
  | "skip"
  | "skip-back"
  | "easier"
  | "harder"
  | "repeat";

const ADULT_KEYS: Record<string, AdultAction> = {
  Escape: "menu",
  ArrowRight: "next",
  ArrowLeft: "back",
  ArrowDown: "easier",
  ArrowUp: "harder",
  Enter: "repeat",
};

const LEFT_KEYS = new Set(
  "Digit1 Digit2 Digit3 Digit4 Digit5 KeyQ KeyW KeyE KeyR KeyT KeyA KeyS KeyD KeyF KeyG KeyZ KeyX KeyC KeyV KeyB".split(
    " ",
  ),
);
const RIGHT_KEYS = new Set(
  "Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal KeyY KeyU KeyI KeyO KeyP KeyH KeyJ KeyK KeyL KeyN KeyM Semicolon Quote Comma Period Slash BracketLeft BracketRight".split(
    " ",
  ),
);

const ADULT_EVENT = "adult-action";
const CHILD_EVENT = "child-press";
const PICK_EVENT = "pick";
let childPaused = false;

/** Lets buttons, such as the menu's, do what an adult key does. */
export function sendAdult(action: AdultAction): void {
  window.dispatchEvent(new CustomEvent<AdultAction>(ADULT_EVENT, { detail: action }));
}

/** A child's press from elsewhere, such as the phone remote. Mashing still counts once. */
export function sendChild(side: ChildSide): void {
  window.dispatchEvent(new CustomEvent<ChildSide>(CHILD_EVENT, { detail: side }));
}

/** What a click on the Nth thing does, such as a hiding place, from the phone remote. */
export function sendPick(index: number): void {
  window.dispatchEvent(new CustomEvent<number>(PICK_EVENT, { detail: index }));
}

/** While the adult's menu is open, the child's keys do nothing. */
export function pauseChild(paused: boolean): void {
  childPaused = paused;
}

export function adultAction(code: string, shift = false): AdultAction | undefined {
  if (shift && code === "ArrowRight") return "skip";
  if (shift && code === "ArrowLeft") return "skip-back";
  return ADULT_KEYS[code];
}

export function childSide(code: string): ChildSide | undefined {
  if (code === "Space") return "middle";
  if (LEFT_KEYS.has(code)) return "left";
  if (RIGHT_KEYS.has(code)) return "right";
  return undefined;
}

/**
 * Which of `count` things in a row a child's key means: the first, the last, or with
 * three the middle one for Space. Undefined when Space has no middle to pick.
 */
export function sideIndex(side: ChildSide, count: number): number | undefined {
  if (side === "left") return 0;
  if (side === "right") return count - 1;
  return count === 3 ? 1 : undefined;
}

/** Accepts a press only when every key was released and the cooldown has passed. */
export class PressGate {
  private readonly down = new Set<string>();
  private lastAccepted = Number.NEGATIVE_INFINITY;

  constructor(private readonly cooldownMs = 400) {}

  press(code: string, now: number): boolean {
    const wasClear = this.down.size === 0;
    this.down.add(code);
    if (!wasClear || now - this.lastAccepted < this.cooldownMs) return false;
    this.lastAccepted = now;
    return true;
  }

  release(code: string): void {
    this.down.delete(code);
  }

  /** Call when keyup events may have been lost (window blur, Cmd combos). */
  reset(): void {
    this.down.clear();
  }
}

export interface InputHandlers {
  onChild?: (side: ChildSide) => void;
  onAdult?: (action: AdultAction) => void;
  /** The phone remote picked the Nth thing a click could pick: see `GameContext.picks`. */
  onPick?: (index: number) => void;
}

/** Listens until `signal` aborts. */
export function listen(handlers: InputHandlers, signal: AbortSignal): void {
  const gate = new PressGate();

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return; // keep browser shortcuts
      const action = adultAction(event.code, event.shiftKey);
      const side = childSide(event.code);
      if (!action && !side) return;
      event.preventDefault(); // no scrolling or activating focused links
      if (event.repeat) return;
      if (action) handlers.onAdult?.(action);
      else if (side && !childPaused && gate.press(event.code, event.timeStamp)) {
        handlers.onChild?.(side);
      }
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (event) => {
      // macOS drops the keyup of keys released while Cmd is held.
      if (event.key === "Meta") gate.reset();
      else gate.release(event.code);
    },
    { signal },
  );
  window.addEventListener("blur", () => gate.reset(), { signal });
  window.addEventListener(
    ADULT_EVENT,
    (event) => handlers.onAdult?.((event as CustomEvent<AdultAction>).detail),
    { signal },
  );
  // A press from the phone has no key to release, so it only waits out the cooldown.
  let lastRemote = Number.NEGATIVE_INFINITY;
  window.addEventListener(
    CHILD_EVENT,
    (event) => {
      if (childPaused || event.timeStamp - lastRemote < REMOTE_COOLDOWN_MS) return;
      lastRemote = event.timeStamp;
      handlers.onChild?.((event as CustomEvent<ChildSide>).detail);
    },
    { signal },
  );
  window.addEventListener(
    PICK_EVENT,
    (event) => handlers.onPick?.((event as CustomEvent<number>).detail),
    { signal },
  );
}

const REMOTE_COOLDOWN_MS = 400;
