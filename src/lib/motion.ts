/**
 * Short, named movements for the `data-part` groups of an SVG asset, so content can say
 * `{ part: "ears", move: "wiggle" }` instead of writing keyframes.
 */
export type Move =
  | "appear"
  | "blink"
  | "bob"
  | "bounce"
  | "chomp"
  | "drive"
  | "flap"
  | "flash"
  | "fly"
  | "fold"
  | "grow"
  | "hop"
  | "nod"
  | "roll"
  | "shake"
  | "spin"
  | "swim"
  | "waddle"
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
  chomp: {
    frames: () => t("scaleY(1)", "scaleY(1.6)", "scaleY(1)", "scaleY(1.6)", "scaleY(1)"),
    duration: 800,
    origin: "50% 0%",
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
  fly: {
    frames: (s) => [
      { transform: "translate(0, 0) rotate(0)" },
      { transform: `translate(${10 * s}%, 0) rotate(${-12 * s}deg)`, offset: 0.25 },
      { transform: `translate(${30 * s}%, -45%) rotate(${-12 * s}deg)`, offset: 0.6 },
      { transform: "translate(0, 0) rotate(0)" },
    ],
    duration: 2600,
    origin: "50% 50%",
  },
  fold: {
    frames: () => [
      { transform: "scaleY(1)" },
      { transform: "scaleY(0.05)", offset: 0.25 },
      { transform: "scaleY(0.05)", offset: 0.75 },
      { transform: "scaleY(1)" },
    ],
    duration: 2400,
    origin: "50% 0%",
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
  nod: {
    frames: () => t("rotate(0)", "rotate(6deg)", "rotate(0)", "rotate(6deg)", "rotate(0)"),
    duration: 900,
    origin: "50% 100%",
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
  waddle: {
    frames: () =>
      t("rotate(0)", "rotate(-9deg)", "rotate(9deg)", "rotate(-9deg)", "rotate(9deg)", "rotate(0)"),
    duration: 1200,
    origin: "50% 100%",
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
    return target.animate(recipe.frames(motion.mirror ? -1 : 1), {
      duration: recipe.duration,
      easing: "ease-in-out",
    });
  });
}

export const moves = Object.keys(RECIPES) as Move[];
