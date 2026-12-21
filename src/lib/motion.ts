/**
 * Short, named movements for the `data-part` groups of an SVG asset, so content can say
 * `{ part: "ears", move: "wiggle" }` instead of writing keyframes.
 */
export type Move =
  | "appear"
  | "blink"
  | "bob"
  | "bounce"
  | "buzz"
  | "chomp"
  | "creep"
  | "drive"
  | "flap"
  | "flash"
  | "gallop"
  | "fold"
  | "grow"
  | "hop"
  | "hover"
  | "nod"
  | "open"
  | "peck"
  | "puff"
  | "raise"
  | "roll"
  | "scrub"
  | "shake"
  | "spin"
  | "step"
  | "stretch"
  | "swim"
  | "swell"
  | "switch-off"
  | "switch-on"
  | "takeoff"
  | "trot"
  | "tuck"
  | "twist"
  | "untwist"
  | "waddle"
  | "whirl"
  | "wiggle";

export interface Motion {
  /** Every element with this `data-part`. Without one, the whole picture moves. */
  part?: string;
  move: Move;
  /** Turns the other way, for the right-hand one of a pair. */
  mirror?: boolean;
  /** CSS transform-origin within the part, when the default looks wrong. */
  origin?: string;
}

interface Recipe {
  /** `s` is 1, or -1 when mirrored. */
  frames: (s: number) => Keyframe[];
  duration: number;
  origin: string;
  easing?: string;
  /** Stays at the last frame, e.g. gear that is up stays up, until `resetMotion`. */
  hold?: true;
}

const t = (...transforms: string[]): Keyframe[] => transforms.map((transform) => ({ transform }));

const RECIPES: Record<Move, Recipe> = {
  appear: {
    frames: () => [
      { opacity: 0, transform: "translateY(20%)" },
      { opacity: 1, transform: "translateY(0)", offset: 0.25 },
      { opacity: 1, transform: "translateY(0)", offset: 0.75 },
      { opacity: 0, transform: "translateY(-10%)" },
    ],
    duration: 2000,
    origin: "50% 100%",
  },
  blink: {
    frames: () => t("scaleY(1)", "scaleY(0.1)", "scaleY(1)", "scaleY(0.1)", "scaleY(1)"),
    duration: 700,
    origin: "50% 50%",
  },
  bob: {
    frames: (s) =>
      t(
        "translateY(0) rotate(0)",
        `translateY(4%) rotate(${4 * s}deg)`,
        "translateY(0) rotate(0)",
        `translateY(4%) rotate(${-4 * s}deg)`,
        "translateY(0) rotate(0)",
      ),
    duration: 1600,
    origin: "50% 100%",
  },
  bounce: {
    frames: () =>
      t("translateY(0)", "translateY(-20%)", "translateY(0)", "translateY(-8%)", "translateY(0)"),
    duration: 900,
    origin: "50% 100%",
  },
  /** Zigzags around and comes back, like a fly. */
  buzz: {
    frames: (s) =>
      t(
        "translate(0, 0) rotate(0)",
        `translate(${30 * s}%, -20%) rotate(${15 * s}deg)`,
        `translate(${-25 * s}%, -35%) rotate(${-15 * s}deg)`,
        `translate(${20 * s}%, -10%) rotate(${10 * s}deg)`,
        `translate(${-30 * s}%, 5%) rotate(${-10 * s}deg)`,
        "translate(0, 0) rotate(0)",
      ),
    duration: 2400,
    origin: "50% 50%",
  },
  chomp: {
    frames: () => t("scaleY(1)", "scaleY(1.6)", "scaleY(1)", "scaleY(1.6)", "scaleY(1)"),
    duration: 800,
    origin: "50% 0%",
  },
  /** Slowly forward and back again, like a tortoise. */
  creep: {
    frames: (s) => [
      { transform: "translateX(0)" },
      { transform: `translateX(${15 * s}%)`, offset: 0.45 },
      { transform: `translateX(${15 * s}%)`, offset: 0.55 },
      { transform: "translateX(0)" },
    ],
    duration: 4000,
    origin: "50% 50%",
  },
  drive: {
    frames: (s) => [
      { transform: "translateX(0)" },
      { transform: `translateX(${40 * s}%)`, offset: 0.4 },
      { transform: `translateX(${40 * s}%)`, offset: 0.55 },
      { transform: "translateX(0)" },
    ],
    duration: 2200,
    origin: "50% 50%",
  },
  flap: {
    frames: (s) =>
      t("rotate(0)", `rotate(${-35 * s}deg)`, "rotate(0)", `rotate(${-35 * s}deg)`, "rotate(0)"),
    duration: 800,
    origin: "50% 0%",
  },
  flash: {
    frames: () => [
      { opacity: 1 },
      { opacity: 0.1 },
      { opacity: 1 },
      { opacity: 0.1 },
      { opacity: 1 },
    ],
    duration: 1000,
    origin: "50% 50%",
  },
  /** Folds up and stays up, like landing gear. */
  fold: {
    frames: () => t("scaleY(1)", "scaleY(0.05)"),
    duration: 900,
    origin: "50% 0%",
    hold: true,
  },
  /** Rocks forward and back three times, like a galloping horse. */
  gallop: {
    frames: () =>
      t(
        "translateY(0) rotate(0)",
        "translateY(-8%) rotate(-5deg)",
        "translateY(0) rotate(4deg)",
        "translateY(-8%) rotate(-5deg)",
        "translateY(0) rotate(4deg)",
        "translateY(-8%) rotate(-5deg)",
        "translateY(0) rotate(0)",
      ),
    duration: 1500,
    origin: "50% 100%",
  },
  grow: { frames: () => t("scale(1)", "scale(1.3)", "scale(1)"), duration: 900, origin: "50% 50%" },
  hop: {
    frames: () => [
      { transform: "translateY(0) scale(1, 1)" },
      { transform: "translateY(0) scale(1.1, 0.85)", offset: 0.15 },
      { transform: "translateY(-35%) scale(0.95, 1.08)", offset: 0.5 },
      { transform: "translateY(0) scale(1.1, 0.9)", offset: 0.85 },
      { transform: "translateY(0) scale(1, 1)" },
    ],
    duration: 1000,
    origin: "50% 100%",
  },
  /** Rises, floats a moment, and comes back down, like a helicopter. */
  hover: {
    frames: () => [
      { transform: "translateY(0)" },
      { transform: "translateY(-30%)", offset: 0.35 },
      { transform: "translateY(-26%)", offset: 0.5 },
      { transform: "translateY(-30%)", offset: 0.65 },
      { transform: "translateY(0)" },
    ],
    duration: 2600,
    origin: "50% 50%",
  },
  nod: {
    frames: () => t("rotate(0)", "rotate(6deg)", "rotate(0)", "rotate(6deg)", "rotate(0)"),
    duration: 900,
    origin: "50% 100%",
  },
  /** Shows a hidden part, such as an open mouth, for a moment. */
  open: {
    frames: () => [
      { opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { opacity: 1, offset: 0.85 },
      { opacity: 0 },
    ],
    duration: 1400,
    origin: "50% 50%",
  },
  /** Two quick pecks at the ground. */
  peck: {
    frames: (s) =>
      t("rotate(0)", `rotate(${22 * s}deg)`, "rotate(0)", `rotate(${22 * s}deg)`, "rotate(0)"),
    duration: 800,
    origin: "40% 100%",
  },
  /** Blows up a hidden pouch twice, like a frog's throat. */
  puff: {
    frames: () => [
      { opacity: 0, transform: "scale(0.5)" },
      { opacity: 1, transform: "scale(1.1)", offset: 0.2 },
      { opacity: 1, transform: "scale(0.7)", offset: 0.45 },
      { opacity: 1, transform: "scale(1.15)", offset: 0.7 },
      { opacity: 0, transform: "scale(0.5)" },
    ],
    duration: 1400,
    origin: "50% 0%",
  },
  /** Lifts up and stays up, like a fire truck's ladder. */
  raise: {
    frames: (s) => t("rotate(0)", `rotate(${-28 * s}deg)`),
    duration: 1200,
    origin: "0% 100%",
    hold: true,
  },
  roll: {
    frames: (s) => [
      { transform: "translateX(0) rotate(0)" },
      { transform: `translateX(${60 * s}%) rotate(${360 * s}deg)`, offset: 0.5 },
      { transform: "translateX(0) rotate(0)" },
    ],
    duration: 2000,
    origin: "50% 50%",
  },
  /** Quick strokes to and fro, like a toothbrush. */
  scrub: {
    frames: (s) =>
      t(
        "translateX(0) rotate(0)",
        ...Array.from({ length: 4 }, () => [
          `translateX(${-10 * s}%) rotate(${-3 * s}deg)`,
          `translateX(${10 * s}%) rotate(${3 * s}deg)`,
        ]).flat(),
        "translateX(0) rotate(0)",
      ),
    duration: 1400,
    origin: "50% 50%",
  },
  shake: {
    frames: () =>
      t(
        "translateX(0)",
        "translateX(-4%)",
        "translateX(4%)",
        "translateX(-4%)",
        "translateX(4%)",
        "translateX(0)",
      ),
    duration: 600,
    origin: "50% 50%",
  },
  spin: {
    frames: (s) => t("rotate(0)", `rotate(${360 * s}deg)`),
    duration: 1200,
    origin: "50% 50%",
  },
  swim: {
    frames: (s) =>
      t(
        "translateX(0) rotate(0)",
        `translateX(${12 * s}%) rotate(${-4 * s}deg)`,
        `translateX(${-8 * s}%) rotate(${4 * s}deg)`,
        "translateX(0) rotate(0)",
      ),
    duration: 1800,
    origin: "50% 50%",
  },
  /** Stretches tall and back, like a giraffe's neck. */
  /**
   * Lifts a leg twice, in time with waddle. Mirrored, it lifts in between, so a
   * `-left` and a mirrored `-right` leg take turns.
   */
  step: {
    frames: (s) => {
      const lifts = s > 0 ? [0.2, 0.6] : [0.4, 0.8];
      return [
        { transform: "translateY(0)", offset: 0 },
        ...lifts.flatMap((at) => [
          { transform: "translateY(0)", offset: at - 0.1 },
          { transform: "translateY(-12px)", offset: at },
          { transform: "translateY(0)", offset: at + 0.1 },
        ]),
        { transform: "translateY(0)", offset: 1 },
      ];
    },
    duration: 1200,
    origin: "50% 100%",
  },
  stretch: {
    frames: () => t("scaleY(1)", "scaleY(1.25)", "scaleY(1.25)", "scaleY(1)"),
    duration: 1400,
    origin: "50% 100%",
  },
  /** A gentle swelling, twice, like a mane puffing up during a roar. */
  swell: {
    frames: () => t("scale(1)", "scale(1.1)", "scale(1.03)", "scale(1.1)", "scale(1)"),
    duration: 1400,
    origin: "50% 50%",
  },
  /** Rolls and speeds up, lifts the nose, then climbs off the screen at a steady speed. */
  /** Goes dark and stays dark, like a light switched off. */
  "switch-off": {
    frames: () => [{ opacity: 1 }, { opacity: 0 }],
    duration: 250,
    origin: "50% 50%",
    hold: true,
  },
  /** Shows a hidden part and keeps it, like a light switched on. */
  "switch-on": {
    frames: () => [{ opacity: 0 }, { opacity: 1 }],
    duration: 250,
    origin: "50% 50%",
    hold: true,
  },
  takeoff: {
    frames: (s) => [
      { transform: "translate(0, 0) rotate(0) scale(1)", easing: "ease-in" },
      { transform: `translate(${30 * s}%, 0) rotate(0) scale(1)`, offset: 0.25 },
      { transform: `translate(${45 * s}%, -3%) rotate(${-14 * s}deg) scale(0.97)`, offset: 0.35 },
      { transform: `translate(${320 * s}%, -260%) rotate(${-14 * s}deg) scale(0.15)` },
    ],
    duration: 5000,
    // pivot on the main wheels, so the nose lifts
    origin: "43% 77%",
    easing: "linear",
    hold: true,
  },
  /** Steps along with small bobs, like a horse walking. */
  trot: {
    frames: (s) =>
      t(
        "translate(0, 0)",
        ...Array.from({ length: 4 }, (_, i) => [
          `translate(${(i * 2 + 1) * 2 * s}%, -3%)`,
          `translate(${(i * 2 + 2) * 2 * s}%, 0)`,
        ]).flat(),
        "translate(0, 0)",
      ),
    duration: 3400,
    origin: "50% 100%",
    easing: "linear",
  },
  /** Pulls into its shell, waits, and peeks out again. */
  tuck: {
    frames: (s) => [
      { transform: "translateX(0) scale(1)" },
      { transform: `translateX(${-45 * s}%) scale(0.5)`, offset: 0.25 },
      { transform: `translateX(${-45 * s}%) scale(0.5)`, offset: 0.7 },
      { transform: "translateX(0) scale(1)" },
    ],
    duration: 2400,
    origin: "0% 100%",
  },
  /** Turns a handle and leaves it turned, like a tap turned on. */
  twist: {
    frames: (s) => t("rotate(0)", `rotate(${-35 * s}deg)`),
    duration: 500,
    origin: "0% 50%",
    hold: true,
  },
  /** Turns a twisted handle back. */
  untwist: {
    frames: (s) => t(`rotate(${-35 * s}deg)`, "rotate(0)"),
    duration: 500,
    origin: "0% 50%",
    hold: true,
  },
  waddle: {
    frames: () =>
      t("rotate(0)", "rotate(-9deg)", "rotate(9deg)", "rotate(-9deg)", "rotate(9deg)", "rotate(0)"),
    duration: 1200,
    origin: "50% 100%",
  },
  /** Spins a blade seen from the side, so it looks like a blur, a few turns. */
  whirl: {
    frames: () =>
      t(
        "scaleX(1)",
        "scaleX(0.1)",
        "scaleX(-1)",
        "scaleX(0.1)",
        "scaleX(1)",
        "scaleX(0.1)",
        "scaleX(-1)",
        "scaleX(0.1)",
        "scaleX(1)",
      ),
    duration: 900,
    origin: "50% 50%",
  },
  wiggle: {
    frames: (s) =>
      t(
        "rotate(0)",
        `rotate(${-14 * s}deg)`,
        `rotate(${14 * s}deg)`,
        `rotate(${-10 * s}deg)`,
        `rotate(${10 * s}deg)`,
        "rotate(0)",
      ),
    duration: 900,
    origin: "50% 50%",
  },
};

/** Moves part of an inline SVG asset. Returns the running animations. */
export function animate(svg: SVGSVGElement, motion: Motion): Animation[] {
  const recipe = RECIPES[motion.move];
  const targets: Element[] = motion.part
    ? [...svg.querySelectorAll(`[data-part="${motion.part}"]`)]
    : [svg];
  return targets.map((target) => {
    const style = (target as SVGElement).style;
    style.transformBox = "fill-box";
    style.transformOrigin = motion.origin ?? recipe.origin;
    // Pressing again replays a held move from the start.
    if (recipe.hold) for (const old of target.getAnimations()) old.cancel();
    return target.animate(recipe.frames(motion.mirror ? -1 : 1), {
      duration: recipe.duration,
      easing: recipe.easing ?? "ease-in-out",
      fill: recipe.hold ? "forwards" : "none",
    });
  });
}

/** Puts every part back where it started, ending held moves. */
export function resetMotion(svg: SVGSVGElement): void {
  for (const animation of svg.getAnimations({ subtree: true })) animation.cancel();
}

export const moves = Object.keys(RECIPES) as Move[];
