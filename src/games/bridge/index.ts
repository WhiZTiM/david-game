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
  type Gait,
  type Gap,
  type Level,
  missText,
  type Paint,
  type Plank,
  TURNS,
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
import { createSteps, type Tread } from "./steps";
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
      ["Left or right letters", "The child's key: pick the bridge on that side"],
      ["Space", "The middle bridge of three; with two, both wiggle"],
      ["Click a bridge", "Pick it, when the child points"],
      ["→", "Puts the right bridge in, then the next question"],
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

/** "choose": bridges wait. "why": one fits. "done": over the river. */
type Phase = "choose" | "why" | "done";

const px = (x: number, y: number, turn = 0) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;

/** The bridges by colour, for the phone remote's buttons. */
const BRIDGE_NAMES: Record<Paint, Text> = {
  red: { en: "Red bridge", nl: "Rode brug" },
  yellow: { en: "Yellow bridge", nl: "Gele brug" },
  blue: { en: "Blue bridge", nl: "Blauwe brug" },
};

function start({ stage, player, audio, input, signal, picks, status }: GameContext): void {
  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("bridge-scene");
  scene.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMid meet");
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);
  const chime = createChimes(audio.context, signal);
  const step = createSteps(audio.context, signal);
  const effects = audio.layer();
  const motor = audio.layer();

  let level: Level = 1;
  const deck = new Deck(crossers);
  let rounds = new Rounds(deck.upcoming(), TURNS);
  let crossing: Crossing | undefined;
  let phase: Phase = "choose";
  let busy = false;
  /** Bumped on every redraw, so timers of an older drawing do nothing. */
  let drawing = 0;

  let places: Layout = layout([200], 200, true);
  let planks = group("bridge-planks");
  let fx = group("bridge-fx");
  let walker = group("bridge-crosser");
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

  function drawLand(): [SVGGElement, SVGGElement, SVGGElement] {
    const back = group("bridge-land");
    const { gaps } = places;
    // Clouds, high up and out of the way of the waiting bridges.
    for (const [x, y, size] of [
      [30, -30, 150],
      [1010, -40, 170],
    ] as const) {
      const cloud = svgAsset("scenery/cloud");
      for (const [k, v] of Object.entries({ x, y, width: size, height: size })) {
        cloud.setAttribute(k, String(v));
      }
      back.append(cloud);
    }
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

    const pillars = group("bridge-pillars");
    for (const gap of gaps) {
      pillar(pillars, gap.left - PILLAR.width);
      pillar(pillars, gap.right);
    }
    return [back, pillars, river];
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

  function put(g: SVGGElement, x: number, y: number, turn = 0): void {
    g.style.transform = px(x, y, turn);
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
    points: { x: number; y: number; turn?: number; ms: number; easing?: string }[],
    from: { x: number; y: number; turn?: number },
  ): Animation {
    const total = points.reduce((sum, p) => sum + p.ms, 0);
    let t = 0;
    const frames: Keyframe[] = [{ transform: px(from.x, from.y, from.turn), offset: 0 }];
    for (const p of points) {
      const lastFrame = frames.at(-1) as Keyframe;
      lastFrame.easing = p.easing ?? "ease-in-out";
      t += p.ms;
      frames.push({ transform: px(p.x, p.y, p.turn), offset: t / total });
    }
    const end = points.at(-1);
    if (end) put(g, end.x, end.y, end.turn);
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

  /** Walks, waddles or drives from one stop to the next, with steps on the bridges. */
  function walk(from: number, to: number, then: () => void): void {
    if (!crossing || !crosserArt) return;
    const art = crosserArt;
    const { crosser } = crossing;
    const gait = GAITS[crosser.gait];
    const ms = (Math.abs(to - from) / gait.speed) * 1000;
    placeWalker(to);
    walker.animate([{ transform: px(from, GROUND) }, { transform: px(to, GROUND) }], {
      duration: ms,
      easing: "ease-in-out",
    });
    const bob = art.animate(bobFrames(crosser.gait), {
      duration: gait.beat,
      iterations: Math.max(1, Math.round(ms / gait.beat)),
    });
    const wheels = [...art.querySelectorAll<SVGElement>('[data-part="wheel"]')].map((wheel) => {
      wheel.style.transformBox = "fill-box";
      wheel.style.transformOrigin = "50% 50%";
      return wheel.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], {
        duration: 700,
        iterations: Math.ceil(ms / 700),
      });
    });
    if (crosser.moving) motor.play({ clip: crosser.moving });
    // Footsteps, only while on a bridge, where the planks are hollow.
    const tread = gait.tread;
    if (tread && !crosser.moving) {
      for (let t = gait.beat / 2; t < ms; t += gait.beat) {
        const progress = t / ms;
        const eased = progress < 0.5 ? 2 * progress ** 2 : 1 - (-2 * progress + 2) ** 2 / 2;
        const x = from + (to - from) * eased;
        if (places.gaps.some((gap) => x > gap.left - 10 && x < gap.right + 10)) {
          later(t, () => step(tread));
        }
      }
    }
    later(ms, () => {
      bob.cancel();
      for (const wheel of wheels) wheel.cancel();
      if (crosser.gait === "drive" || crosser.moving === "horse-walk") motor.play();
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
    planks = group("bridge-planks");
    fx = group("bridge-fx");
    const [land, pillars, river] = drawLand();
    // Bridges already built lie in their gaps.
    crossing.gaps.slice(0, crossing.built).forEach((gap, i) => {
      const plank = gap.planks.find((p) => p.fit === "right") as Plank;
      const g = plankArt(plank);
      g.dataset.at = "built";
      put(g, spanOf(i).left, GROUND);
      planks.append(g);
    });
    treat = crossing.done && !replay ? undefined : drawTreat(crosser);
    drawCrosser(crosser, places.stops[crossing.built - (replay ? 1 : 0)] ?? 0);
    const gap = crossing.gap;
    const last = crossing.gaps[crossing.built - 1];
    // Waiting to be picked, or the ones that did not fit, while the adult asks why.
    const offered = phase === "choose" ? gap : phase === "why" ? last : undefined;
    offered?.planks.forEach((plank, i) => {
      if (phase === "why" && plank.fit === "right") return;
      const g = plankArt(plank);
      g.dataset.at = phase === "why" ? "spare" : String(i);
      const spot = waitingSpot(i, offered);
      put(g, spot.x, spot.y);
      planks.append(g);
    });
    scene.replaceChildren(
      ...[land, pillars, planks, river, treat, walker, fx].filter((g): g is SVGGElement => !!g),
    );
    scene.dataset.phase = phase;
    scene.dataset.level = String(crossing.level);
    const right = crossing.rightIndex;
    const count = gap?.planks.length ?? 0;
    scene.dataset.fits =
      right === undefined ? "" : right === 0 ? "left" : right === count - 1 ? "right" : "middle";
    showPrompt();
    picks(
      phase === "choose" && gap
        ? gap.planks.map((plank) => localize(BRIDGE_NAMES[plank.paint], player.language).text)
        : [],
    );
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

    // It fits: it drops in with a thud, and over they go. The others stay, a little
    // faded, for "which one was too long?"
    for (const other of planks.querySelectorAll<SVGGElement>(".bridge-plank")) {
      if (other.dataset.at === "built" || other === g) continue;
      other.dataset.at = "spare";
    }
    const fitted = { x: span.left, y: GROUND };
    travel(
      g,
      [
        { ...over, ms: FLY_MS },
        { ...fitted, ms: DROP_MS, easing: "ease-in" },
      ],
      home,
    );
    phase = "why";
    showPrompt();
    scene.dataset.phase = phase;
    const done = result.done;
    later(FLY_MS + DROP_MS, () => {
      g.dataset.at = "built";
      effects.play({ clip: "thud" });
      chime("ding");
      puff(span.left + 6, GROUND, -1);
      puff(span.right - 6, GROUND, 1);
      g.animate(
        [
          { transform: px(fitted.x, fitted.y) },
          { transform: px(fitted.x, fitted.y + 4) },
          { transform: px(fitted.x, fitted.y) },
        ],
        { duration: 220 },
      );
    });
    later(FLY_MS + DROP_MS + 600, () => cross(gapIndex, done));
  }

  /** A bridge that did not fit flies back to wait again. */
  function goBack(
    g: SVGGElement,
    index: number,
    from: { x: number; y: number; turn?: number },
    home: { x: number; y: number },
  ): void {
    const at = FLY_MS + DROP_MS + STAY_MS;
    later(at, () => {
      travel(g, [{ ...home, ms: FLY_MS }], from);
      if (crosserArt) animate(crosserArt, { move: "nod" });
    });
    later(at + FLY_MS, () => {
      g.dataset.at = String(index);
      setBusy(false);
    });
  }

  /** Over the bridge just built, to the island or to the far bank. */
  function cross(gapIndex: number, done: boolean): void {
    const from = places.stops[gapIndex] ?? 0;
    const to = places.stops[gapIndex + 1] ?? 0;
    setBusy(true);
    walk(from, to, () => {
      if (done) arrive();
      else if (crosserArt) animate(crosserArt, { move: "hop" });
      later(done ? 900 : 300, () => setBusy(false));
    });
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

  function showTurn(): void {
    const crosser = rounds.current;
    if (!crosser) {
      showEnding();
      return;
    }
    crossing = new Crossing(crosser, level);
    phase = "choose";
    draw();
    later(350, call);
  }

  /** The previous one, already over the river. */
  function showSolved(): void {
    const crosser = rounds.current;
    if (!crosser) return;
    crossing = new Crossing(crosser, level);
    while (!crossing.done) crossing.pick(crossing.rightIndex ?? 0);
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
    scene.dataset.phase = "ending";
    delete scene.dataset.fits;
    places = layout([WIDTH - 2 * 150], 200, false);
    planks = group("bridge-planks");
    fx = group("bridge-fx");
    const [land, pillars, river] = drawLand();
    const span = spanOf(0);
    const long = plankArt({ fit: "right", length: span.right - span.left, paint: "red" });
    put(long, span.left, GROUND);
    planks.append(long);
    const crowd = group("bridge-crowd");
    const dealt = rounds.dealt;
    dealt.forEach((crosser, i) => {
      const size = crosser.size * 0.62;
      const x = span.left + ((span.right - span.left) * (i + 0.5)) / dealt.length;
      const art = svgAsset(crosser.icon);
      for (const [k, v] of Object.entries({
        x: x - size / 2,
        y: GROUND - (crosser.feet / 200) * size,
        width: size,
        height: size,
      })) {
        art.setAttribute(k, String(v));
      }
      crowd.append(art);
      later(400 + i * 260, () => animate(art, { move: "hop" }));
    });
    scene.replaceChildren(land, pillars, planks, river, crowd, fx);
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

  /** One step: put the right bridge in, then the next question, then the next one. */
  function next(): void {
    if (!crossing) {
      if (rounds.next()) showTurn();
      return;
    }
    if (phase === "choose") {
      if (busy) draw(); // finish a wrong pick at once
      const index = crossing.rightIndex;
      if (index !== undefined) pick(index);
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
      draw();
    } else if (phase === "why") {
      crossing.undo();
      phase = "choose";
      draw();
    } else if (crossing.built > 0) {
      phase = "why";
      draw();
    } else if (rounds.back()) showSolved();
    else draw();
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
    if (phase === "choose") {
      call();
      return;
    }
    // From just before the last bridge, over again.
    const last = crossing.built - 1;
    draw(true);
    cross(last, crossing.done);
  }

  scene.addEventListener(
    "click",
    (event) => {
      const g = (event.target as Element).closest<SVGGElement>(".bridge-plank");
      const at = Number(g?.dataset.at);
      if (g && Number.isInteger(at)) pick(at);
    },
    { signal },
  );

  input({
    onChild: (side) => {
      const count = crossing?.gap?.planks.length ?? 0;
      const index = sideIndex(side, count);
      if (index === undefined) hint();
      else pick(index);
    },
    onPick: pick,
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

  audio.play({
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  });
  showTurn();
}
