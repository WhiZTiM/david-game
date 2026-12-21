import { svgAsset } from "../../lib/assets";
import { createChimes } from "../../lib/chime";
import { sideIndex } from "../../lib/input";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Deck, Rounds, roundText } from "../../lib/rounds";
import { localize, type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  askText,
  type Crosser,
  Crossing,
  changeLevel,
  crossers,
  FIXES,
  type Gait,
  type Gap,
  type Level,
  missText,
  type Paint,
  type Plank,
  STAGES,
  type Stage,
  stageOf,
  TURNS,
  WAYS,
  type Way,
  wayNames,
  wayText,
  whyText,
} from "./content";
import {
  DECK,
  GROUND,
  HEIGHT,
  type Layout,
  LEDGE,
  layout,
  PILLAR,
  type Span,
  WAITING_Y,
  WATER,
  WIDTH,
  waitingAt,
} from "./layout";
import { createNoises } from "./sounds";
import { type Accent, createSteps, type Tread } from "./steps";
import "./bridge.css";

export const bridge: Game = {
  id: "bridge",
  title: "Build a Bridge",
  icon: "animals/elephant",
  audience: "toddler",
  menu: {
    controls: [
      ["← Back", "back"],
      ["Next →", "next"],
      ["⇤ Previous one", "skip-back"],
      ["Next one ⇥", "skip"],
      ["Easier", "easier"],
      ["Harder", "harder"],
      ["Show again", "repeat"],
    ],
    keys: [
      ["Left or right letters", "The child's key: pick the bridge, or walk or march"],
      ["Space", "The middle bridge of three, or run; with two bridges, both wiggle"],
      ["Any child key, when fixing", "Hammer, then screw, then nut"],
      ["Click a bridge, tool or way", "Pick it, when the child points"],
      ["→", "Puts the right bridge in, fixes it, crosses, then the next question"],
      ["←", "One step back"],
      ["Shift + →  ←", "Next or previous animal"],
      ["↑  ↓", "Harder or easier: two bridges, three, two gaps"],
      ["Enter", "Call again, or cross again"],
    ],
  },
  start,
};

const SVG = "http://www.w3.org/2000/svg";
const FLY_MS = 700;
const DROP_MS = 420;
/** How long a bridge that does not fit stays before it goes back. */
const STAY_MS = 1700;
/** Rails stand this high above the planks. */
const RAIL = 38;
const ABOVE_GAP_Y = 250;

const LEVELS: Record<Level, Text> = {
  1: { en: "Two bridges", nl: "Twee bruggen" },
  2: { en: "Three bridges", nl: "Drie bruggen" },
  3: { en: "Two gaps", nl: "Twee gaten" },
};

/** Speed in scene units a second, one bob's length, and the sound of each step. */
const GAITS: Record<Gait, { speed: number; beat: number; tread?: Tread }> = {
  walk: { speed: 230, beat: 420, tread: "light" },
  plod: { speed: 170, beat: 620, tread: "heavy" },
  scurry: { speed: 330, beat: 170, tread: "tiny" },
  creep: { speed: 150, beat: 700, tread: "soft" },
  waddle: { speed: 180, beat: 440, tread: "light" },
  drive: { speed: 300, beat: 260 },
};

/**
 * "choose": bridges wait. "fix": the bridge is in, and wobbly. "how": walk, run or march?
 * "why": over it goes, and which did not fit? "done": over the river.
 */
type Phase = "choose" | "fix" | "how" | "why" | "done";

interface Spot {
  x: number;
  y: number;
  turn?: number;
  scale?: number;
}

const px = (x: number, y: number, turn = 0, scale = 1) =>
  `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`;

/** How far a bridge that needs fixing tilts, in degrees. */
const WOBBLE = -3;
/** The tools and the way cards, as drawn while they wait. */
const TOOL = 130;
/** A screw or nut on the side of a fixed bridge. */
const BOLT = 46;
const BOLT_IN = 28;
const RAIN_VOLUME = 0.25;

/** How a crosser goes over: speed, one bob's length, its bob, and its steps. */
interface Pace {
  speed: number;
  beat: number;
  bob: Keyframe[];
  tread?: Tread;
  accent?: Accent;
  /** Steps on the grass too, softer, not only on the hollow bridge. */
  everywhere: boolean;
  /** Where in a bob the foot lands: 0.5 at the top of a bob, 1 at the bottom. */
  landing: number;
  /** One turn of a wheel, in milliseconds. */
  wheel: number;
}

/** The bridges by colour, for the phone remote's buttons. */
const BRIDGE_NAMES: Record<Paint, Text> = {
  red: { en: "Red bridge", nl: "Rode brug" },
  yellow: { en: "Yellow bridge", nl: "Gele brug" },
  blue: { en: "Blue bridge", nl: "Blauwe brug" },
};

function start({ stage, player, audio, input, signal, choice, picks, status }: GameContext): void {
  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("bridge-scene");
  scene.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMid meet");
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);
  const chime = createChimes(audio.context, signal);
  const step = createSteps(audio.context, signal);
  const noise = createNoises(audio.context, signal);
  const effects = audio.layer();
  const motor = audio.layer();
  const rain = audio.loop("rain");

  let level: Level = 1;
  const deck = new Deck(crossers);
  let rounds = new Rounds(deck.upcoming(), TURNS);
  let crossing: Crossing | undefined;
  let phase: Phase = "choose";
  /** The adult's choice of stage, and this turn's stage. */
  let stageChoice: Stage | "all" = "all";
  let setting: Stage = "sunny";
  let busy = false;
  /** Bumped on every redraw, so timers of an older drawing do nothing. */
  let drawing = 0;

  let places: Layout = layout([200], 200, true);
  let planks = group("bridge-planks");
  let fx = group("bridge-fx");
  let walker = group("bridge-crosser");
  let tools = group("bridge-tools");
  let ways = group("bridge-ways");
  /** Where the puddles are on the banks, in the rain. */
  let puddles: number[] = [];
  let crosserArt: SVGSVGElement | undefined;
  let treat: SVGGElement | undefined;

  function setBusy(value: boolean): void {
    busy = value;
    scene.dataset.busy = String(value);
  }

  function group(name: string): SVGGElement {
    const g = document.createElementNS(SVG, "g");
    g.classList.add(name);
    return g;
  }

  function shape<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string | number>,
    parent?: Element,
  ): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
    parent?.append(el);
    return el;
  }

  function later(ms: number, then: () => void): void {
    const mine = drawing;
    const timer = setTimeout(() => {
      if (mine === drawing) then();
    }, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  }

  // ---- Drawing the river, banks and pillars ----

  /** A picture from the assets, its top-left corner at x, y. */
  function picture(icon: string, x: number, y: number, size: number, parent: Element) {
    const art = svgAsset(icon);
    for (const [k, v] of Object.entries({ x, y, width: size, height: size })) {
      art.setAttribute(k, String(v));
    }
    parent.append(art);
    return art;
  }

  /** Clouds by day, grey ones in the rain, and the moon and stars at night. */
  function drawSky(): SVGGElement {
    const sky = group("bridge-sky");
    if (setting === "night") {
      picture("scenery/moon", 1062, -18, 124, sky);
      for (const [x, y, size] of [
        [110, 18, 46],
        [330, 58, 34],
        [520, 8, 40],
        [760, 46, 34],
        [930, 12, 44],
      ] as const) {
        picture("props/star", x, y, size, sky).classList.add("bridge-star");
      }
      return sky;
    }
    // High up and out of the way of the waiting bridges.
    const clouds: [number, number, number][] = [
      [30, -30, 150],
      [1010, -40, 170],
    ];
    if (setting === "rain") clouds.push([470, -62, 170]);
    for (const [x, y, size] of clouds) {
      picture("scenery/cloud", x, y, size, sky).classList.add("bridge-cloud");
    }
    return sky;
  }

  /** Falling rain, made in code, or lamps by the bridge at night. */
  function drawWeather(): SVGGElement {
    const weather = group("bridge-weather");
    if (setting === "rain") {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (let i = 0; i < 34; i++) {
        const x = 20 + ((i * 367) % 1180);
        const drop = shape("path", { class: "bridge-raindrop", d: `M${x} -40 l-6 26` }, weather);
        if (still) {
          drop.setAttribute("transform", `translate(0 ${60 + ((i * 197) % 420)})`);
          continue;
        }
        drop.animate(
          [
            { transform: "translate(0, 0)", opacity: 0 },
            { transform: "translate(-10px, 80px)", opacity: 0.8, offset: 0.12 },
            { transform: "translate(-60px, 560px)", opacity: 0.8, offset: 0.85 },
            { transform: "translate(-70px, 640px)", opacity: 0 },
          ],
          {
            duration: 1500 + ((i * 131) % 500),
            delay: -((i * 223) % 1500),
            iterations: Number.POSITIVE_INFINITY,
          },
        );
      }
    } else if (setting === "night") {
      // A soft warm light around each lamp.
      const defs = shape("defs", {}, weather);
      const glow = shape("radialGradient", { id: "bridge-glow" }, defs);
      shape("stop", { offset: "0", "stop-color": "#fff3b0", "stop-opacity": 0.6 }, glow);
      shape("stop", { offset: "0.45", "stop-color": "#ffe58a", "stop-opacity": 0.25 }, glow);
      shape("stop", { offset: "1", "stop-color": "#ffe58a", "stop-opacity": 0 }, glow);
      const first = places.gaps[0] as Span;
      const last = places.gaps.at(-1) as Span;
      lamp(weather, first.left - PILLAR.width - 46);
      lamp(weather, last.right + PILLAR.width + 46);
    }
    return weather;
  }

  function lamp(parent: SVGGElement, x: number): void {
    const top = GROUND - 196;
    shape("circle", { class: "bridge-glow", cx: x, cy: top + 6, r: 110 }, parent);
    shape("rect", { class: "bridge-post", x: x - 6, y: top + 10, width: 12, height: 186 }, parent);
    shape("circle", { class: "bridge-bulb", cx: x, cy: top + 6, r: 15 }, parent);
    shape(
      "path",
      {
        class: "bridge-post",
        d: `M${x - 24} ${top - 6} H${x + 24} L${x + 14} ${top - 22} H${x - 14}Z`,
      },
      parent,
    );
  }

  function drawLand(): {
    sky: SVGGElement;
    land: SVGGElement;
    weather: SVGGElement;
    pillars: SVGGElement;
    river: SVGGElement;
  } {
    const back = group("bridge-land");
    const { gaps } = places;
    shape("rect", { class: "bridge-water", x: -400, y: WATER, width: 2000, height: 600 }, back);
    // The water again in front of the bridges, so one that falls in sinks halfway.
    const river = group("bridge-river");
    for (const gap of gaps) {
      shape(
        "rect",
        {
          class: "bridge-water-front",
          x: gap.left + LEDGE + 2,
          y: WATER + 8,
          width: gap.right - gap.left - 2 * LEDGE - 4,
          height: HEIGHT,
        },
        river,
      );
      const wave = (y: number) => {
        let d = `M${gap.left + LEDGE + 16} ${y}`;
        for (let x = gap.left + LEDGE + 16; x < gap.right - LEDGE - 40; x += 40) {
          d += ` q10 -8 20 0 q10 8 20 0`;
        }
        shape("path", { class: "bridge-wave", d }, river);
      };
      wave(WATER + 30);
      wave(WATER + 62);
    }

    // Each piece of land: the near bank, any island, and the far bank.
    const edges = [-400, ...gaps.flatMap((gap) => [gap.left, gap.right]), WIDTH + 400];
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i] as number;
      const b = edges[i + 1] as number;
      const leftLedge = i === 0 ? 0 : -LEDGE;
      const rightLedge = i === edges.length - 2 ? 0 : LEDGE;
      const top = GROUND;
      const lip = GROUND + DECK;
      shape(
        "path",
        {
          class: "bridge-earth",
          d: `M${a} ${top} H${b} V${lip} H${b + rightLedge} V${HEIGHT + 60} H${a + leftLedge} V${lip} H${a}Z`,
        },
        back,
      );
      shape(
        "rect",
        { class: "bridge-grass", x: a - 2, y: top - 6, width: b - a + 4, height: 16, rx: 7 },
        back,
      );
      // A few stones in the earth.
      const inner = b - a;
      for (const [along, fy, r] of [
        [0.25, 70, 14],
        [0.6, 120, 18],
        [0.8, 60, 10],
      ] as const) {
        if (inner < 120 && along !== 0.6) continue;
        const cx = Math.max(a + 30, Math.min(b - 30, a + inner * along));
        if (i === 0 && cx < -10) continue;
        shape("ellipse", { class: "bridge-stone", cx, cy: GROUND + fy, rx: r * 1.3, ry: r }, back);
      }
    }
    // Flowers on the near bank, to make it a nice place.
    const flower = svgAsset("scenery/flower");
    for (const [k, v] of Object.entries({ x: 4, y: GROUND - 64, width: 70, height: 70 })) {
      flower.setAttribute(k, String(v));
    }
    back.append(flower);

    // Puddles on both banks in the rain, where the crosser splashes through.
    puddles = [];
    if (setting === "rain") {
      const first = gaps[0] as Span;
      const last = gaps.at(-1) as Span;
      const start = places.stops[0] ?? 0;
      const end = places.stops.at(-1) ?? WIDTH;
      puddles = [(start + first.left - PILLAR.width) / 2, (last.right + PILLAR.width + end) / 2];
      for (const x of puddles) {
        shape("ellipse", { class: "bridge-puddle", cx: x, cy: GROUND + 2, rx: 48, ry: 9 }, back);
      }
    }

    const pillars = group("bridge-pillars");
    for (const gap of gaps) {
      pillar(pillars, gap.left - PILLAR.width);
      pillar(pillars, gap.right);
    }
    return { sky: drawSky(), land: back, weather: drawWeather(), pillars, river };
  }

  function pillar(parent: SVGGElement, x: number): void {
    const top = GROUND - PILLAR.height;
    shape(
      "rect",
      { class: "bridge-pillar", x, y: top + 10, width: PILLAR.width, height: PILLAR.height - 4 },
      parent,
    );
    for (const y of [top + 34, top + 58]) {
      shape(
        "path",
        { class: "bridge-brick", d: `M${x + 3} ${y} H${x + PILLAR.width - 3}` },
        parent,
      );
    }
    shape(
      "rect",
      {
        class: "bridge-cap",
        x: x - 5,
        y: top,
        width: PILLAR.width + 10,
        height: 14,
        rx: 5,
      },
      parent,
    );
  }

  // ---- Bridges ----

  /** A painted wooden bridge with a rail, its deck's top-left corner at 0, 0. */
  function plankArt(plank: Plank): SVGGElement {
    const g = group("bridge-plank");
    g.dataset.paint = plank.paint;
    g.dataset.fit = plank.fit; // for tests
    const length = plank.length;
    const posts = Math.max(2, Math.round(length / 70) + 1);
    const rail = group("bridge-rail");
    for (let i = 0; i < posts; i++) {
      const x = 6 + ((length - 20) * i) / (posts - 1);
      shape("rect", { x, y: -RAIL, width: 8, height: RAIL + 4, rx: 3 }, rail);
    }
    shape("rect", { x: 0, y: -RAIL - 4, width: length, height: 10, rx: 5 }, rail);
    g.append(rail);
    shape("rect", { class: "bridge-deck", x: 0, y: 0, width: length, height: DECK, rx: 6 }, g);
    const seams = Math.max(1, Math.round(length / 36));
    let d = "";
    for (let i = 1; i < seams; i++) {
      const x = (length * i) / seams;
      d += `M${x} 5 V${DECK - 5}`;
    }
    if (d) shape("path", { class: "bridge-seam", d }, g);
    // An invisible box so a click anywhere near it counts.
    shape(
      "rect",
      { class: "bridge-hit", x: -10, y: -RAIL - 20, width: length + 20, height: 90 },
      g,
    );
    return g;
  }

  function put(g: SVGGElement, x: number, y: number, turn = 0, scale = 1): void {
    g.style.transform = px(x, y, turn, scale);
  }

  /** The screw and nut on the side of a bridge, once they are in. */
  function addBolts(g: SVGGElement, plank: Plank, fixed: number): void {
    const bolt = (icon: string, x: number) => {
      const art = picture(icon, x - BOLT / 2, DECK / 2 - BOLT / 2, BOLT, g);
      art.classList.add("bridge-bolt");
    };
    if (fixed >= 2) bolt("props/screw", BOLT_IN);
    if (fixed >= 3) bolt("props/nut", plank.length - BOLT_IN);
  }

  function waitingSpot(index: number, gap: Gap): { x: number; y: number } {
    const centre = waitingAt(gap.planks.length)[index] ?? WIDTH / 2;
    const plank = gap.planks[index] as Plank;
    return { x: centre - plank.length / 2, y: WAITING_Y - DECK / 2 };
  }

  const spanOf = (gapIndex: number): Span => places.gaps[gapIndex] as Span;

  /** Moves a bridge through points, each with its own time and easing. */
  function travel(
    g: SVGGElement,
    points: (Spot & { ms: number; easing?: string })[],
    from: Spot,
  ): Animation {
    const total = points.reduce((sum, p) => sum + p.ms, 0);
    let t = 0;
    const frames: Keyframe[] = [
      { transform: px(from.x, from.y, from.turn, from.scale), offset: 0 },
    ];
    for (const p of points) {
      const lastFrame = frames.at(-1) as Keyframe;
      lastFrame.easing = p.easing ?? "ease-in-out";
      t += p.ms;
      frames.push({ transform: px(p.x, p.y, p.turn, p.scale), offset: t / total });
    }
    const end = points.at(-1);
    if (end) put(g, end.x, end.y, end.turn, end.scale);
    return g.animate(frames, { duration: total });
  }

  // ---- The crosser and its treat ----

  function drawCrosser(crosser: Crosser, x: number): void {
    walker = group("bridge-crosser");
    walker.dataset.icon = crosser.icon;
    const size = crosser.size * places.scale;
    crosserArt = svgAsset(crosser.icon);
    for (const [k, v] of Object.entries({
      x: -size / 2,
      y: -(crosser.feet / 200) * size,
      width: size,
      height: size,
    })) {
      crosserArt.setAttribute(k, String(v));
    }
    crosserArt.style.transformBox = "fill-box";
    crosserArt.style.transformOrigin = "50% 100%";
    walker.append(crosserArt);
    placeWalker(x);
  }

  function placeWalker(x: number): void {
    walker.style.transform = px(x, GROUND);
    walker.dataset.x = String(Math.round(x));
  }

  function drawTreat(crosser: Crosser): SVGGElement | undefined {
    if (!crosser.treat) return undefined;
    const g = group("bridge-treat");
    const art = svgAsset(crosser.treat.icon);
    const size = places.treatSize;
    for (const [k, v] of Object.entries({
      x: places.treat - size / 2,
      y: GROUND - size + 6,
      width: size,
      height: size,
    })) {
      art.setAttribute(k, String(v));
    }
    g.append(art);
    return g;
  }

  /** The crosser's own call: its sound and a little hop. */
  function call(): void {
    if (!crossing || !crosserArt) return;
    const { crosser } = crossing;
    if (crosser.clip) effects.play({ clip: crosser.clip });
    animate(crosserArt, { move: crosser.gait === "drive" ? "shake" : "hop" });
    if (crosserArt.querySelector('[data-part="mouth-open"]')) {
      animate(crosserArt, { part: "mouth-open", move: "open" });
    }
    const treatArt = treat?.firstElementChild as SVGSVGElement | null | undefined;
    if (treatArt) later(500, () => animate(treatArt, { move: "wiggle" }));
  }

  /** How the crosser goes: its own way, or walking, running or marching. */
  function paceOf(crosser: Crosser, way: Way | "own"): Pace {
    const own = GAITS[crosser.gait];
    const vehicle = crosser.gait === "drive";
    const tread = vehicle ? undefined : (own.tread ?? "light");
    switch (way) {
      case "walk":
        return {
          speed: 150,
          beat: 640,
          bob: [
            { transform: "translateY(0) rotate(0)" },
            { transform: "translateY(-2%) rotate(-1deg)" },
            { transform: "translateY(0) rotate(0)" },
          ],
          tread,
          everywhere: true,
          landing: 0.5,
          wheel: 1500,
        };
      case "run":
        return {
          speed: 480,
          beat: 170,
          bob: [
            { transform: "translateY(0) rotate(5deg)" },
            { transform: `translateY(${vehicle ? -1.5 : -5}%) rotate(7deg)` },
            { transform: "translateY(0) rotate(5deg)" },
          ],
          tread,
          accent: { pitch: 1.35, level: 0.7, ring: 0.6 },
          everywhere: true,
          landing: 0.5,
          wheel: 280,
        };
      case "march":
        return {
          speed: 200,
          beat: 440,
          bob: [
            { transform: "translateY(0) scaleY(0.94)" },
            { transform: "translateY(-10%) scaleY(1.03)", easing: "ease-in" },
            { transform: "translateY(0) scaleY(0.94)" },
          ],
          tread,
          accent: { pitch: 0.7, level: 1.6, ring: 1.4 },
          everywhere: true,
          landing: 1,
          wheel: 700,
        };
      default:
        return {
          speed: own.speed,
          beat: own.beat,
          bob: bobFrames(crosser.gait),
          ...(own.tread && !crosser.moving ? { tread: own.tread } : {}),
          everywhere: false,
          landing: 0.5,
          wheel: 700,
        };
    }
  }

  /** Walks, runs, marches or drives from one stop to the next, with matching steps. */
  function walk(from: number, to: number, way: Way | "own", then: () => void): void {
    if (!crossing || !crosserArt) return;
    const art = crosserArt;
    const { crosser } = crossing;
    const pace = paceOf(crosser, way);
    const ms = (Math.abs(to - from) / pace.speed) * 1000;
    placeWalker(to);
    walker.animate([{ transform: px(from, GROUND) }, { transform: px(to, GROUND) }], {
      duration: ms,
      easing: "ease-in-out",
    });
    const bob = art.animate(pace.bob, {
      duration: pace.beat,
      iterations: Math.max(1, Math.round(ms / pace.beat)),
    });
    const wheels = [...art.querySelectorAll<SVGElement>('[data-part="wheel"]')].map((wheel) => {
      wheel.style.transformBox = "fill-box";
      wheel.style.transformOrigin = "50% 50%";
      return wheel.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], {
        duration: pace.wheel,
        iterations: Math.ceil(ms / pace.wheel),
      });
    });
    const vehicle = crosser.gait === "drive";
    const playsMoving = crosser.moving !== undefined && (way === "own" || vehicle);
    if (playsMoving) motor.play({ clip: crosser.moving as string });
    // Honk and go: a toot at the start, and another on the bridge.
    if (vehicle && way === "march" && crosser.clip) {
      const clip = crosser.clip;
      effects.play({ clip });
      later(ms / 2, () => effects.play({ clip }));
    }
    /** Where the crosser is, at a time, eased like its move. */
    const at = (t: number) => {
      const progress = Math.min(1, t / ms);
      const eased = progress < 0.5 ? 2 * progress ** 2 : 1 - (-2 * progress + 2) ** 2 / 2;
      return from + (to - from) * eased;
    };
    // Footsteps: hollow on a bridge, and softer on the grass when it goes a chosen way.
    const tread = pace.tread;
    if (tread) {
      let count = 0;
      for (let t = pace.beat * pace.landing; t < ms; t += pace.beat) {
        const x = at(t);
        const onBridge = places.gaps.some((gap) => x > gap.left - 10 && x < gap.right + 10);
        count += 1;
        if (!onBridge && !pace.everywhere) continue;
        // A march goes left, right: the second step a little higher.
        const lift = way === "march" && count % 2 === 0 ? 1.12 : 1;
        const accent = pace.accent ?? {};
        const soft = onBridge ? 1 : 0.4;
        later(t, () =>
          step(tread, {
            ...accent,
            pitch: (accent.pitch ?? 1) * lift,
            level: (accent.level ?? 1) * soft,
          }),
        );
      }
    }
    // Splashes through the puddles on the way.
    for (const puddle of puddles) {
      if ((puddle - from) * (puddle - to) > 0) continue;
      let t = 0;
      while (t < ms && (at(t) - puddle) * Math.sign(to - from) < 0) t += 20;
      later(t, () => {
        noise("plip");
        dribble(puddle);
      });
    }
    later(ms, () => {
      bob.cancel();
      for (const wheel of wheels) wheel.cancel();
      if (playsMoving) motor.play();
      then();
    });
  }

  function bobFrames(gait: Gait): Keyframe[] {
    switch (gait) {
      case "waddle":
        return [
          { transform: "rotate(0)" },
          { transform: "rotate(-8deg)" },
          { transform: "rotate(0)" },
          { transform: "rotate(8deg)" },
          { transform: "rotate(0)" },
        ];
      case "plod":
        return [
          { transform: "translateY(0) rotate(0)" },
          { transform: "translateY(-2%) rotate(-1.5deg)" },
          { transform: "translateY(0) rotate(0)" },
        ];
      case "scurry":
        return [
          { transform: "translateY(0)" },
          { transform: "translateY(-5%)" },
          { transform: "translateY(0)" },
        ];
      case "creep":
        return [
          { transform: "translateY(0)" },
          { transform: "translateY(-1.5%)" },
          { transform: "translateY(0)" },
        ];
      case "drive":
        return [
          { transform: "translateY(0)" },
          { transform: "translateY(-1%)" },
          { transform: "translateY(0)" },
        ];
      default:
        return [
          { transform: "translateY(0)" },
          { transform: "translateY(-3.5%)" },
          { transform: "translateY(0)" },
        ];
    }
  }

  /** At the far bank: the treat is eaten, or the vehicle toots. */
  function arrive(): void {
    if (!crossing || !crosserArt) return;
    const { crosser } = crossing;
    const art = crosserArt;
    chime("tada");
    if (treat) {
      const gone = treat;
      effects.play({ clip: "munch" }, ...(crosser.clip ? [{ clip: crosser.clip }] : []));
      animate(art, { move: "nod" });
      gone.style.transformBox = "fill-box";
      gone.style.transformOrigin = "50% 100%";
      gone.animate(
        [
          { transform: "scale(1)", opacity: 1 },
          { transform: "scale(0.6)", opacity: 1, offset: 0.5 },
          { transform: "scale(0)", opacity: 0 },
        ],
        { duration: 900, fill: "forwards", easing: "ease-in" },
      );
      later(900, () => {
        gone.remove();
        animate(art, { move: "hop" });
      });
    } else {
      if (crosser.clip) effects.play({ clip: crosser.clip });
      animate(art, { move: "bounce" });
    }
  }

  // ---- Splashes, puffs and bonks ----

  function splash(x: number): void {
    for (let i = 0; i < 9; i++) {
      const drop = shape(
        "circle",
        { class: "bridge-drop", cx: x, cy: WATER, r: 6 + (i % 3) * 3 },
        fx,
      );
      const dx = (i - 4) * 22;
      const up = 110 + ((i * 37) % 70);
      drop.animate(
        [
          { transform: "translate(0, 0)", opacity: 1 },
          { transform: `translate(${dx}px, ${-up}px)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx * 1.5}px, 20px)`, opacity: 0 },
        ],
        { duration: 800, easing: "ease-out", fill: "forwards" },
      );
    }
    for (const delay of [0, 250]) {
      const ring = shape(
        "ellipse",
        { class: "bridge-ripple", cx: x, cy: WATER + 6, rx: 40, ry: 8 },
        fx,
      );
      ring.style.transformBox = "fill-box";
      ring.style.transformOrigin = "50% 50%";
      ring.animate(
        [
          { transform: "scale(0.5)", opacity: 0.9 },
          { transform: "scale(3)", opacity: 0 },
        ],
        { duration: 1100, delay, fill: "both", easing: "ease-out" },
      );
    }
    later(1600, () => fx.replaceChildren());
  }

  /** A little splash in a puddle, as a foot or wheel goes through. */
  function dribble(x: number): void {
    const made: SVGElement[] = [];
    for (let i = 0; i < 5; i++) {
      const drop = shape(
        "circle",
        { class: "bridge-drop", cx: x, cy: GROUND, r: 5 + (i % 2) * 2 },
        fx,
      );
      made.push(drop);
      const dx = (i - 2) * 16;
      drop.animate(
        [
          { transform: "translate(0, 0)", opacity: 1 },
          { transform: `translate(${dx}px, ${-40 - (i % 3) * 12}px)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx * 1.4}px, 6px)`, opacity: 0 },
        ],
        { duration: 600, easing: "ease-out", fill: "forwards" },
      );
    }
    later(700, () => {
      for (const drop of made) drop.remove();
    });
  }

  function puff(x: number, y: number, way: 1 | -1): void {
    for (let i = 0; i < 3; i++) {
      const dust = shape("circle", { class: "bridge-dust", cx: x, cy: y, r: 9 + i * 3 }, fx);
      dust.style.transformBox = "fill-box";
      dust.style.transformOrigin = "50% 50%";
      dust.animate(
        [
          { transform: "translate(0, 0) scale(0.6)", opacity: 0.9 },
          {
            transform: `translate(${way * (24 + i * 16)}px, ${-12 - i * 10}px) scale(1.3)`,
            opacity: 0,
          },
        ],
        { duration: 600, easing: "ease-out", fill: "forwards" },
      );
    }
    later(700, () => fx.replaceChildren());
  }

  function bonk(x: number, y: number): void {
    const star = shape(
      "path",
      {
        class: "bridge-bonk",
        d: `M${x} ${y - 26} L${x + 7} ${y - 7} L${x + 26} ${y} L${x + 7} ${y + 7} L${x} ${y + 26} L${x - 7} ${y + 7} L${x - 26} ${y} L${x - 7} ${y - 7}Z`,
      },
      fx,
    );
    star.style.transformBox = "fill-box";
    star.style.transformOrigin = "50% 50%";
    star.animate(
      [
        { transform: "scale(0.2) rotate(0)", opacity: 1 },
        { transform: "scale(1.2) rotate(30deg)", opacity: 1, offset: 0.4 },
        { transform: "scale(1) rotate(45deg)", opacity: 0 },
      ],
      { duration: 800, fill: "forwards" },
    );
    later(900, () => fx.replaceChildren());
  }

  // ---- A turn ----

  /**
   * Draws the turn as it stands, with nothing moving. With `replay`, the crosser and its
   * treat are back from before the last crossing, to cross again.
   */
  function draw(replay = false): void {
    drawing += 1;
    setBusy(false);
    motor.play();
    stage.querySelector(".bridge-ending")?.remove();
    if (!crossing) return;
    const { crosser } = crossing;
    places = layout(
      crossing.gaps.map((gap) => gap.width),
      crosser.size,
      crosser.treat !== undefined,
    );
    scene.dataset.stage = setting;
    rain.volume = setting === "rain" ? RAIN_VOLUME : 0;
    planks = group("bridge-planks");
    fx = group("bridge-fx");
    tools = group("bridge-tools");
    ways = group("bridge-ways");
    const { sky, land, weather, pillars, river } = drawLand();
    // Bridges already built lie in their gaps; the newest may still need fixing.
    crossing.gaps.slice(0, crossing.built).forEach((gap, i) => {
      const plank = gap.planks.find((p) => p.fit === "right") as Plank;
      const g = plankArt(plank);
      g.dataset.at = "built";
      const newest = i === (crossing?.built ?? 0) - 1;
      const fixed = newest ? (crossing?.fixed ?? 0) : FIXES.length;
      if (newest) g.dataset.newest = "";
      if (crossing?.fixing) addBolts(g, plank, fixed);
      put(g, spanOf(i).left, GROUND, crossing?.fixing && fixed === 0 ? WOBBLE : 0);
      planks.append(g);
    });
    const crossed = (phase === "why" || phase === "done") && !replay;
    treat = crossing.done && crossed ? undefined : drawTreat(crosser);
    const before = phase === "choose" || crossed ? 0 : 1;
    drawCrosser(crosser, places.stops[crossing.built - before] ?? 0);
    const gap = crossing.gap;
    const last = crossing.gaps[crossing.built - 1];
    // Waiting to be picked, or the ones that did not fit, while the adult asks why.
    if (phase === "choose" && gap) drawWaiting(gap, false);
    if (phase === "why" && last) drawWaiting(last, true);
    if (phase === "fix") drawTools();
    if (phase === "how") drawWays();
    scene.replaceChildren(
      ...[sky, land, weather, pillars, planks, river, treat, walker, tools, ways, fx].filter(
        (g): g is SVGGElement => !!g,
      ),
    );
    scene.dataset.phase = phase;
    scene.dataset.level = String(crossing.level);
    scene.dataset.fixed = String(crossing.fixed);
    scene.dataset.way = crossing.way ?? "";
    const right = crossing.rightIndex;
    const count = gap?.planks.length ?? 0;
    scene.dataset.fits =
      right === undefined ? "" : right === 0 ? "left" : right === count - 1 ? "right" : "middle";
    showPrompt();
    showPicks();
  }

  /** The bridges waiting to be picked, or, faded, the ones that did not fit. */
  function drawWaiting(gap: Gap, spare: boolean, fadeIn = false): void {
    gap.planks.forEach((plank, i) => {
      if (spare && plank.fit === "right") return;
      const g = plankArt(plank);
      g.dataset.at = spare ? "spare" : String(i);
      const spot = waitingSpot(i, gap);
      put(g, spot.x, spot.y);
      planks.append(g);
      if (fadeIn) g.animate([{ opacity: 0 }, { opacity: 0.55 }], { duration: 700 });
    });
  }

  /** What the phone remote can pick now: bridges, the next tool, or the ways to cross. */
  function showPicks(): void {
    const say = (text: Text) => localize(text, player.language).text;
    if (!crossing || busy) {
      picks([]);
    } else if (phase === "choose" && crossing.gap) {
      picks(crossing.gap.planks.map((plank) => say(BRIDGE_NAMES[plank.paint])));
    } else if (phase === "fix") {
      const next = FIXES[crossing.fixed];
      picks(next ? [say(next.name)] : []);
    } else if (phase === "how") {
      picks(wayNames(crossing.crosser).map(say));
    } else {
      picks([]);
    }
  }

  // ---- Fixing the bridge ----

  /** Where each tool waits, above the river. */
  function toolSpot(index: number): Spot {
    return { x: waitingAt(3)[index] ?? WIDTH / 2, y: WAITING_Y + 10 };
  }

  function drawTools(): void {
    if (!crossing) return;
    const fixed = crossing.fixed;
    FIXES.forEach((fix, i) => {
      // The screw and nut, once in, are on the bridge.
      if (i < fixed && fix.tool !== "hammer") return;
      const g = group("bridge-tool");
      g.dataset.tool = fix.tool;
      g.dataset.at = i < fixed ? "used" : i === fixed ? "next" : "later";
      shape("circle", { class: "bridge-tool-disc", cx: 0, cy: 0, r: TOOL / 2 + 8 }, g);
      picture(fix.icon, -TOOL / 2, -TOOL / 2, TOOL, g);
      const spot = toolSpot(i);
      put(g, spot.x, spot.y);
      tools.append(g);
    });
  }

  /** The child's press while fixing: the next tool does its job. */
  function fixStep(): void {
    if (!crossing || busy || phase !== "fix") return;
    const index = crossing.fixed;
    const fix = crossing.fix();
    const g = tools.querySelector<SVGGElement>(`.bridge-tool[data-tool="${fix?.tool}"]`);
    const plank = planks.querySelector<SVGGElement>(".bridge-plank[data-newest]");
    if (!fix || !g || !plank) return;
    setBusy(true);
    picks([]);
    scene.dataset.fixed = String(crossing.fixed);
    g.dataset.at = "moving";
    g.querySelector(".bridge-tool-disc")?.remove();
    const span = spanOf(crossing.built - 1);
    const home = toolSpot(index);
    const centre = (span.left + span.right) / 2;
    let ms: number;
    if (fix.tool === "hammer") {
      // Up, and bang bang on the middle of the bridge: it sits down flat.
      const up = { x: centre + 44, y: GROUND - 84, turn: -28, scale: 0.85 };
      const hit = { ...up, turn: 12 };
      travel(
        g,
        [
          { ...up, ms: 450 },
          { ...hit, ms: 140, easing: "ease-in" },
          { ...up, ms: 240 },
          { ...hit, ms: 140, easing: "ease-in" },
          { ...up, ms: 220 },
          { ...home, ms: 450 },
        ],
        home,
      );
      for (const [at, first] of [
        [590, true],
        [970, false],
      ] as const) {
        later(at, () => {
          noise("bang");
          bonk(centre, GROUND - 6);
          if (first) {
            put(plank, span.left, GROUND);
            plank.animate(
              [
                { transform: px(span.left, GROUND, WOBBLE) },
                { transform: px(span.left, GROUND + 3) },
                { transform: px(span.left, GROUND) },
              ],
              { duration: 200 },
            );
            puff(span.left + 6, GROUND, -1);
            puff(span.right - 6, GROUND, 1);
          } else {
            plank.animate(
              [
                { transform: px(span.left, GROUND) },
                { transform: px(span.left, GROUND + 3) },
                { transform: px(span.left, GROUND) },
              ],
              { duration: 160 },
            );
          }
        });
      }
      ms = 1640;
    } else {
      // The screw goes in at the near end with a ratchet; the nut on the far end, click.
      const screw = fix.tool === "screw";
      const end = {
        x: screw ? span.left + BOLT_IN : span.right - BOLT_IN,
        y: GROUND + DECK / 2,
        scale: BOLT / TOOL,
      };
      travel(
        g,
        [
          { ...end, scale: 0.5, ms: 500 },
          { ...end, turn: screw ? 720 : 360, ms: 800, easing: "ease-out" },
        ],
        home,
      );
      if (screw) {
        later(520, () => noise("ratchet"));
        later(1000, () => noise("ratchet"));
      } else {
        for (const at of [540, 800, 1060]) later(at, () => noise("click"));
      }
      ms = 1400;
    }
    later(ms + 120, () => {
      if (!crossing) return;
      if (!crossing.needsFix) {
        chime("ding");
        phase = "how";
      }
      draw();
    });
  }

  // ---- Walk, run or march ----

  /** Three small cards above the river, each showing one way to go over. */
  function drawWays(): void {
    if (!crossing) return;
    const { crosser } = crossing;
    const names = wayNames(crosser);
    const vehicle = crosser.gait === "drive";
    WAYS.forEach((way, i) => {
      const g = group("bridge-way");
      g.dataset.way = way;
      g.dataset.index = String(i);
      shape("rect", { class: "bridge-card", x: -100, y: -88, width: 200, height: 176, rx: 24 }, g);
      const art = group("bridge-way-art");
      picture(crosser.icon, -50, -84, 100, art);
      g.append(art);
      if (way === "walk") {
        // Footprints, wide apart: slow.
        for (const [x, y] of [
          [-66, 36],
          [-30, 30],
          [6, 36],
          [42, 30],
        ] as const) {
          shape("ellipse", { class: "bridge-print", cx: x, cy: y, rx: 9, ry: 5 }, g);
        }
      } else if (way === "run") {
        art.setAttribute("transform", "rotate(8 0 20)");
        shape("path", { class: "bridge-mark", d: "M-92 -34 H-62 M-96 -10 H-58 M-92 14 H-62" }, g);
      } else if (vehicle) {
        // Honk: sound coming out in front.
        shape("path", { class: "bridge-mark", d: "M62 -38 q12 14 0 28 M76 -48 q20 24 0 48" }, g);
      } else {
        // March: up and down, up and down.
        art.setAttribute("transform", "translate(0 -8)");
        shape(
          "path",
          {
            class: "bridge-mark",
            d: "M-72 34 q12 -18 24 0 q12 -18 24 0 q12 -18 24 0 q12 -18 24 0 q12 -18 24 0",
          },
          g,
        );
      }
      const label = shape("text", { class: "bridge-card-label", x: 0, y: 72 }, g);
      label.textContent = localize(names[i] as Text, player.language).text;
      const spot = toolSpot(i);
      put(g, spot.x, spot.y);
      ways.append(g);
    });
  }

  /** The child's pick of how to go over, or the adult's: over it goes, that way. */
  function chooseWay(index: number): void {
    const way = WAYS[index];
    if (way) go(way);
  }

  function go(way: Way | "own"): void {
    if (!crossing || busy || phase !== "how" || !crossing.go(way)) return;
    const gapIndex = crossing.built - 1;
    phase = "why";
    scene.dataset.phase = phase;
    scene.dataset.way = way;
    const cards = [...ways.querySelectorAll<SVGGElement>(".bridge-way")];
    for (const card of cards) {
      card.dataset.at = "gone";
      const chosen = card.dataset.way === way;
      card.animate(
        chosen
          ? [
              { transform: card.style.transform, opacity: 1 },
              { transform: `${card.style.transform} scale(1.15)`, opacity: 1, offset: 0.3 },
              { transform: card.style.transform, opacity: 1, offset: 0.6 },
              { transform: card.style.transform, opacity: 0 },
            ]
          : [{ opacity: 1 }, { opacity: 0 }],
        { duration: chosen ? 800 : 350, fill: "forwards" },
      );
    }
    const last = crossing.gaps[gapIndex];
    if (last) drawWaiting(last, true, true);
    cross(gapIndex, crossing.done, way, way === "own" ? 0 : 500);
    showPrompt();
    picks([]);
  }

  function showPrompt(note?: Text): void {
    if (!crossing) return;
    reportStatus();
    const chips: Text[] = [
      {
        en: `Level ${crossing.level}: ${LEVELS[crossing.level].en}`,
        nl: `Niveau ${crossing.level}: ${LEVELS[crossing.level].nl}`,
      },
    ];
    const last = crossing.gaps[crossing.built - 1];
    if (phase === "choose") {
      chips.push(
        crossing.gap?.planks.length === 3
          ? { en: "Left, Space, right: pick", nl: "Links, spatie, rechts: kiezen" }
          : { en: "Left or right: pick", nl: "Links of rechts: kiezen" },
      );
      prompt(note ?? askText(crossing), chips);
    } else if (phase === "fix") {
      const next = FIXES[crossing.fixed] ?? FIXES[0];
      chips.push({ en: "Any key: fix", nl: "Elke toets: maken" }, { en: "→ fixed", nl: "→ klaar" });
      prompt(next?.ask ?? { en: "" }, chips);
    } else if (phase === "how") {
      chips.push(
        { en: "Left, Space, right: pick", nl: "Links, spatie, rechts: kiezen" },
        { en: "→ just go", nl: "→ gewoon gaan" },
      );
      prompt(wayText(crossing.crosser, crossing.fixing), chips);
    } else if (phase === "why" && last) {
      chips.push({ en: "→ next", nl: "→ verder" });
      prompt(whyText(last), chips);
    } else {
      chips.push({ en: "→ next one", nl: "→ volgende" });
      prompt(crossing.crosser.done, chips);
    }
  }

  /** The child's pick, or the adult's click on a bridge. */
  function pick(index: number): void {
    if (!crossing || busy || phase !== "choose") return;
    const gapIndex = crossing.built;
    const gap = crossing.gap;
    const g = planks.querySelector<SVGGElement>(`.bridge-plank[data-at="${index}"]`);
    if (!gap || !g) return;
    const result = crossing.pick(index);
    if (!result) return;
    setBusy(true);
    picks([]);
    const span = spanOf(gapIndex);
    const home = waitingSpot(index, gap);
    const centre = (span.left + span.right) / 2;
    const length = result.plank.length;
    const over = { x: centre - length / 2, y: ABOVE_GAP_Y };
    g.dataset.at = "moving";
    planks.append(g); // in front of the other bridges
    const art = crosserArt;

    if (result.kind === "short") {
      showPrompt(missText("short"));
      const sunk = { x: over.x, y: WATER - DECK / 2 + 8, turn: 7 };
      travel(
        g,
        [
          { ...over, ms: FLY_MS },
          { ...sunk, ms: DROP_MS + 120, easing: "ease-in" },
          { ...sunk, y: sunk.y - 8, turn: -4, ms: 500 },
          { ...sunk, ms: 500 },
        ],
        home,
      );
      later(FLY_MS + DROP_MS + 80, () => {
        effects.play({ clip: "splash" });
        splash(centre);
        if (art) {
          art.animate(
            [
              { transform: "rotate(0)" },
              { transform: "rotate(9deg)", offset: 0.3 },
              { transform: "rotate(9deg)", offset: 0.7 },
              { transform: "rotate(0)" },
            ],
            { duration: 1200, easing: "ease-in-out" },
          );
        }
      });
      goBack(g, index, sunk, home);
      return;
    }

    if (result.kind === "long") {
      showPrompt(missText("long"));
      const stuck = { x: over.x, y: GROUND - PILLAR.height - DECK };
      travel(
        g,
        [
          { ...over, ms: FLY_MS },
          { ...stuck, ms: DROP_MS - 120, easing: "ease-in" },
          { ...stuck, turn: -3, ms: 160 },
          { ...stuck, turn: 3, ms: 220 },
          { ...stuck, turn: -1.5, ms: 220 },
          { ...stuck, ms: 200 },
        ],
        home,
      );
      later(FLY_MS + DROP_MS - 120, () => {
        effects.play({ clip: "boing" });
        bonk(span.left - PILLAR.width / 2, GROUND - PILLAR.height);
        bonk(span.right + PILLAR.width / 2, GROUND - PILLAR.height);
        if (art) animate(art, { move: "shake" });
      });
      goBack(g, index, stuck, home);
      return;
    }

    // It fits: it drops in with a thud; wobbly, when it needs fixing. The others fade
    // away, to come back for "which one was too long?" once the crosser goes over.
    for (const other of planks.querySelectorAll<SVGGElement>(".bridge-plank")) {
      if (other.dataset.at === "built" || other === g) continue;
      other.dataset.at = "spare";
      other.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 600, fill: "forwards" });
    }
    const turn = crossing.needsFix ? WOBBLE : 0;
    const fitted = { x: span.left, y: GROUND, turn };
    travel(
      g,
      [
        { ...over, ms: FLY_MS },
        { ...fitted, ms: DROP_MS, easing: "ease-in" },
      ],
      home,
    );
    phase = crossing.needsFix ? "fix" : "how";
    showPrompt();
    scene.dataset.phase = phase;
    later(FLY_MS + DROP_MS, () => {
      g.dataset.at = "built";
      effects.play({ clip: "thud" });
      chime("ding");
      puff(span.left + 6, GROUND, -1);
      puff(span.right - 6, GROUND, 1);
      g.animate(
        [
          { transform: px(fitted.x, fitted.y, turn) },
          { transform: px(fitted.x, fitted.y + 4, turn) },
          { transform: px(fitted.x, fitted.y, turn) },
        ],
        { duration: 220 },
      );
    });
    // Then the tools, or the ways to go over, come.
    later(FLY_MS + DROP_MS + 500, () => draw());
  }

  /** A bridge that did not fit flies back to wait again. */
  function goBack(g: SVGGElement, index: number, from: Spot, home: Spot): void {
    const at = FLY_MS + DROP_MS + STAY_MS;
    later(at, () => {
      travel(g, [{ ...home, ms: FLY_MS }], from);
      if (crosserArt) animate(crosserArt, { move: "nod" });
    });
    later(at + FLY_MS, () => {
      g.dataset.at = String(index);
      setBusy(false);
      showPicks();
    });
  }

  /** Over the bridge just built, to the island or to the far bank. */
  function cross(gapIndex: number, done: boolean, way: Way | "own", wait = 0): void {
    const from = places.stops[gapIndex] ?? 0;
    const to = places.stops[gapIndex + 1] ?? 0;
    setBusy(true);
    later(wait, () =>
      walk(from, to, way, () => {
        if (done) arrive();
        else if (crosserArt) animate(crosserArt, { move: "hop" });
        later(done ? 900 : 300, () => setBusy(false));
      }),
    );
  }

  /** Space with two bridges: both wiggle, and the gap shows how wide it is. */
  function hint(): void {
    if (!crossing) return;
    if (busy || phase !== "choose") {
      if (!busy && crosserArt) animate(crosserArt, { move: "hop" });
      return;
    }
    for (const g of planks.querySelectorAll<SVGGElement>(".bridge-plank:not([data-at='built'])")) {
      g.animate(
        [
          { transform: g.style.transform },
          { transform: `${g.style.transform} translateY(-14px)` },
          { transform: g.style.transform },
          { transform: `${g.style.transform} translateY(-8px)` },
          { transform: g.style.transform },
        ],
        { duration: 700, easing: "ease-in-out" },
      );
    }
    const span = spanOf(crossing.built);
    const line = shape(
      "path",
      {
        class: "bridge-measure",
        d: `M${span.left + 6} ${GROUND - 14} H${span.right - 6} M${span.left + 6} ${GROUND - 28} V${GROUND} M${span.right - 6} ${GROUND - 28} V${GROUND}`,
      },
      fx,
    );
    line.animate(
      [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }, { opacity: 0 }],
      { duration: 1600, fill: "forwards" },
    );
    later(1700, () => line.remove());
  }

  function newCrossing(crosser: Crosser): Crossing {
    setting = stageOf(stageChoice, rounds.position.at - 1);
    return new Crossing(crosser, level, Math.random, setting === "fix");
  }

  function showTurn(): void {
    const crosser = rounds.current;
    if (!crosser) {
      showEnding();
      return;
    }
    crossing = newCrossing(crosser);
    phase = "choose";
    draw();
    later(350, call);
  }

  /** The previous one, already over the river. */
  function showSolved(): void {
    const crosser = rounds.current;
    if (!crosser) return;
    crossing = newCrossing(crosser);
    while (!crossing.done) {
      crossing.pick(crossing.rightIndex ?? 0);
      crossing.fixAll();
      crossing.go("own");
    }
    phase = "done";
    draw();
  }

  /** The chosen level and the round, for the phone remote. */
  function reportStatus(): void {
    // A new level may only start with the next turn: say so until then.
    const later = crossing !== undefined && crossing.level !== level;
    status({
      level: {
        en: `${level} · ${LEVELS[level].en}${later ? " (next turn)" : ""}`,
        nl: `${level} · ${LEVELS[level].nl}${later ? " (volgende beurt)" : ""}`,
      },
      round: roundText(rounds),
    });
  }

  function showEnding(): void {
    drawing += 1;
    crossing = undefined;
    picks([]);
    reportStatus();
    setBusy(false);
    motor.play();
    setting = "sunny";
    rain.volume = 0;
    scene.dataset.stage = setting;
    scene.dataset.phase = "ending";
    delete scene.dataset.fits;
    places = layout([WIDTH - 2 * 150], 200, false);
    planks = group("bridge-planks");
    fx = group("bridge-fx");
    const { sky, land, pillars, river } = drawLand();
    const span = spanOf(0);
    const long = plankArt({ fit: "right", length: span.right - span.left, paint: "red" });
    put(long, span.left, GROUND);
    planks.append(long);
    const crowd = group("bridge-crowd");
    const dealt = rounds.dealt;
    dealt.forEach((crosser, i) => {
      const size = crosser.size * 0.62;
      const x = span.left + ((span.right - span.left) * (i + 0.5)) / dealt.length;
      const art = picture(
        crosser.icon,
        x - size / 2,
        GROUND - (crosser.feet / 200) * size,
        size,
        crowd,
      );
      later(400 + i * 260, () => animate(art, { move: "hop" }));
    });
    scene.replaceChildren(sky, land, pillars, planks, river, crowd, fx);
    const ending = document.createElement("div");
    ending.className = "bridge-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    ending.append(words);
    stage.append(ending);
    prompt({ en: "Who went over the bridge today?", nl: "Wie ging er vandaag over de brug?" }, [
      ...(rounds.canAddTurn ? [{ en: "→ one more", nl: "→ nog eentje" }] : []),
      { en: "Enter: play again", nl: "Enter: opnieuw" },
    ]);
    chime("tada");
    audio.play({
      say: {
        en: `All done! ${withName("Well done", player.name)}`,
        nl: `Klaar! ${withName("Goed gedaan", player.name)}`,
      },
    });
  }

  /**
   * One step: put the right bridge in, fix it, go over it the usual way, then the next
   * question, then the next one.
   */
  function next(): void {
    if (!crossing) {
      if (rounds.next()) showTurn();
      return;
    }
    if (phase === "choose") {
      if (busy) draw(); // finish a wrong pick at once
      const index = crossing.rightIndex;
      if (index !== undefined) pick(index);
    } else if (phase === "fix") {
      crossing.fixAll();
      phase = "how";
      draw();
    } else if (phase === "how") {
      if (busy) draw(); // the bridge is in at once
      go("own");
    } else if (phase === "why") {
      phase = crossing.done ? "done" : "choose";
      // Finishes the crossing at once, and clears the bridges that did not fit.
      draw();
    } else if (rounds.next()) showTurn();
  }

  /** The exact reverse of `next`. */
  function back(): void {
    if (!crossing) {
      if (rounds.current === undefined && rounds.back()) showSolved();
      return;
    }
    if (phase === "done") {
      phase = "why";
    } else if (phase === "why") {
      crossing.unGo();
      phase = "how";
    } else if (phase === "how" && crossing.fixing) {
      crossing.unfix();
      phase = "fix";
    } else if (phase === "how" || phase === "fix") {
      crossing.undo();
      phase = "choose";
    } else if (crossing.built > 0) {
      phase = "why";
    } else if (rounds.back()) {
      showSolved();
      return;
    }
    draw();
  }

  function skip(): void {
    if (rounds.next()) showTurn();
  }

  function skipBack(): void {
    if (crossing && (crossing.built > 0 || phase !== "choose")) showTurn();
    else if (rounds.back()) showTurn();
  }

  function setLevel(step: 1 | -1): void {
    const changed = changeLevel(level, step);
    if (changed === level) return;
    level = changed;
    reportStatus();
    // A new level starts with this one only if no bridge is built yet.
    if (crossing && crossing.built === 0 && phase === "choose") showTurn();
  }

  /** Enter: the call again while choosing; afterwards, the last crossing again. */
  function repeat(): void {
    if (!crossing) {
      deck.deal(rounds.dealt);
      rounds = new Rounds(deck.upcoming(), TURNS);
      showTurn();
      return;
    }
    if (busy) return;
    if (phase === "choose" || phase === "fix" || phase === "how") {
      call();
      return;
    }
    // From just before the last bridge, over again, the same way.
    const last = crossing.built - 1;
    const way = crossing.way ?? "own";
    draw(true);
    cross(last, crossing.done, way);
  }

  scene.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element;
      if (phase === "fix") {
        if (target.closest(".bridge-tool, .bridge-plank[data-newest]")) fixStep();
        return;
      }
      const card = target.closest<SVGGElement>(".bridge-way");
      if (card) {
        chooseWay(Number(card.dataset.index));
        return;
      }
      const g = target.closest<SVGGElement>(".bridge-plank");
      const at = Number(g?.dataset.at);
      if (g && Number.isInteger(at)) pick(at);
    },
    { signal },
  );

  input({
    onChild: (side) => {
      if (phase === "fix") {
        fixStep();
        return;
      }
      if (phase === "how") {
        chooseWay(sideIndex(side, WAYS.length) ?? 1);
        return;
      }
      const count = crossing?.gap?.planks.length ?? 0;
      const index = sideIndex(side, count);
      if (index === undefined) hint();
      else pick(index);
    },
    onPick: (index) => {
      if (phase === "fix") fixStep();
      else if (phase === "how") chooseWay(index);
      else pick(index);
    },
    onAdult: (action) => {
      if (action === "next") next();
      if (action === "back") back();
      if (action === "skip") skip();
      if (action === "skip-back") skipBack();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") repeat();
    },
  });

  // The adult's choice of where the bridge is, or every stage in turn.
  choice({
    id: "stage",
    section: "Bridge",
    label: "Where",
    value: "all",
    choices: [
      ["all", "Every stage, in turn"],
      ...STAGES.map((s): [string, string] => [s.id, s.name.en]),
    ],
    onChange: (value) => {
      stageChoice = value as Stage | "all";
      // The new stage shows at once, unless a bridge is already in.
      if (crossing && crossing.built === 0 && phase === "choose" && !busy) showTurn();
    },
  });

  audio.play({
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  });
  showTurn();
}
