import { svgAsset } from "../../lib/assets";
import type { Step } from "../../lib/audio";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { localize, type Text } from "../../lib/text";
import type { Game, GameContext } from "../types";
import { createFootsteps, STRIDE } from "./footsteps";
import { createPeople } from "./people";
import type { Vehicle } from "./sim/driver";
import type { Light } from "./sim/signal";
import { GAITS, type Gait, Simulation, type VehicleType } from "./sim/simulation";
import {
  GAIT_WORDS,
  hasPeople,
  isStageChoice,
  STAGE_CHOICES,
  type Stage,
  StageCycle,
} from "./stages";
import "./traffic.css";

export const traffic: Game = {
  id: "traffic",
  title: "Traffic Lights",
  icon: "props/traffic-light",
  audience: "toddler",
  menu: {
    childKey: "Change the light",
    controls: [
      ["← Previous light", "back"],
      ["Next light →", "next"],
      ["Quieter road", "easier"],
      ["Busier road", "harder"],
      ["Say it again", "repeat"],
    ],
    keys: [
      ["Space or a letter", "The child's key: change the light"],
      ["→  ←", "Next or previous light"],
      ["↑  ↓", "Busier or quieter road"],
      ["Click a car", "It honks"],
      ["Click the people", "Walk, run or march across"],
      ["Enter", "Say it again"],
    ],
  },
  start,
};

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 1000;
const HEIGHT = 560;
/** The part of the scene in view: wide enough for five cars to queue at the light. */
const VIEW = { x: -250, y: -40, width: 1300, height: 728 };
/** Screen units per unit of vehicle artwork, where a car fills a 200-unit square. */
const SCALE = 150 / 200;
/** The road under the wheels, in screen units; artwork puts it 34 units above its bottom. */
const GROUND = 461.5;
/** Where each drawing's back and front bumpers sit in its artwork. */
const BUMPERS: Record<string, [back: number, front: number]> = {
  "vehicles/car": [14, 186],
  "vehicles/police-car": [14, 186],
  "vehicles/fire-truck": [10, 192],
  "vehicles/bus": [10, 430],
  "vehicles/double-decker-bus": [12, 288],
};
const WEIGHTS: Record<string, number> = {
  "vehicles/car": 66,
  "vehicles/police-car": 10,
  "vehicles/fire-truck": 8,
  "vehicles/bus": 8,
  "vehicles/double-decker-bus": 8,
};
/** How briskly each kind speeds up and brakes, compared with a car. */
const RATES: Record<string, { accelerate: number; brake: number }> = {
  "vehicles/police-car": { accelerate: 1.25, brake: 1.2 },
  "vehicles/fire-truck": { accelerate: 0.8, brake: 0.85 },
  "vehicles/bus": { accelerate: 0.6, brake: 0.7 },
  "vehicles/double-decker-bus": { accelerate: 0.55, brake: 0.65 },
};
const EMERGENCY = new Set(["vehicles/police-car", "vehicles/fire-truck"]);
/** Emergency vehicles sometimes arrive with the siren on, and turn it on if kept waiting. */
const SIREN = { arriving: 0.3, patience: 5 };
const FLEET: VehicleType[] = Object.entries(BUMPERS).map(([kind, [back, front]]) => ({
  kind,
  length: (front - back) * SCALE,
  weight: WEIGHTS[kind] ?? 1,
  rates: RATES[kind],
  siren: EMERGENCY.has(kind) ? SIREN : undefined,
}));
/** Each kind's horn when clicked, and its siren. */
const HONKS: Record<string, string> = {
  "vehicles/car": "honk-car",
  "vehicles/police-car": "honk-police",
  "vehicles/fire-truck": "honk-fire-truck",
  "vehicles/bus": "honk-fire-truck",
  "vehicles/double-decker-bus": "honk-fire-truck",
};
const SIRENS: Record<string, string[]> = {
  "vehicles/police-car": ["police-car"],
  "vehicles/fire-truck": ["fire-truck-wail", "fire-truck"],
};
const BUSY: Text[] = [
  { en: "Very quiet road", nl: "Heel rustige weg" },
  { en: "Quiet road", nl: "Rustige weg" },
  { en: "Some cars", nl: "Een paar auto's" },
  { en: "Busy road", nl: "Drukke weg" },
  { en: "Very busy road", nl: "Heel drukke weg" },
];
/** Kinds that come in several colours, taken in turn: the drawing's colour, and the choices. */
const PAINT: Record<string, { drawn: string; colors: string[] }> = {
  "vehicles/car": {
    drawn: "#e0605a",
    colors: ["#e0605a", "#6fb1dc", "#f2c33d", "#7dbb6b", "#a98bd0"],
  },
  "vehicles/bus": { drawn: "#4f7fcf", colors: ["#4f7fcf", "#e0605a"] },
};

const WORDS: Record<Light, Text> = {
  green: { en: "Green! Go!", nl: "Groen! Rijden!" },
  yellow: { en: "Yellow! Slow down!", nl: "Oranje! Langzaam!" },
  red: { en: "Red! Stop!", nl: "Rood! Stoppen!" },
};

/** The zebra crossing, just beyond the stop line. */
const CROSSING = { from: 650, to: 770 };

function start(context: GameContext): void {
  const { stage, player, audio, input, signal, toggle, choice, picks, status } = context;
  const sim = new Simulation({
    lane: { start: VIEW.x - 20, end: VIEW.x + VIEW.width + 20, stopLine: 612 },
    fleet: FLEET,
    light: "red",
    crossing: CROSSING,
  });
  // Start with cars waiting at red, so the first press sends them off.
  sim.queueAtLine(2);

  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("traffic-scene");
  scene.setAttribute("viewBox", `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMax slice");
  scene.innerHTML = backdrop(sim.lane.stopLine);
  const sky = scene.querySelector(".traffic-sky") as SVGGElement;
  sky.prepend(placed("scenery/sun", "traffic-sun", -190, -20, 170));
  sky.prepend(placed("scenery/moon", "traffic-moon", -190, -20, 170));
  for (const [x, y, size] of STARS) {
    scene.querySelector(".traffic-stars")?.append(placed("props/star", "", x, y, size));
  }
  for (const [x, y, size] of CLOUDS) {
    scene.querySelector(".traffic-clouds")?.append(placed("scenery/cloud", "", x, y, size));
  }
  const walkLight = placed("props/pedestrian-light", "traffic-walk-light", 790, 196, 110);
  scene.querySelector(".traffic-crossing")?.append(walkLight);
  const light = placed("props/traffic-light", "traffic-light", 520, 40, 200, 210);
  const far = document.createElementNS(SVG, "g");
  const beams = document.createElementNS(SVG, "g");
  const road = document.createElementNS(SVG, "g");
  const near = document.createElementNS(SVG, "g");
  const rain = document.createElementNS(SVG, "g");
  rain.classList.add("traffic-rain");
  for (const [x, delay] of DROPS) {
    const drop = document.createElementNS(SVG, "line");
    for (const [name, value] of Object.entries({ x1: x, y1: -70, x2: x - 4, y2: -46 })) {
      drop.setAttribute(name, String(value));
    }
    drop.style.animationDelay = `${-delay}s`;
    rain.append(drop);
  }
  scene.append(light, far, beams, road, near, rain);
  stage.append(scene);

  const people = createPeople();
  people.element.addEventListener(
    "click",
    (event) => {
      event.stopPropagation(); // a click on the people changes how they cross, not the light
      const gait = sim.people?.gait ?? "walk";
      setGait(GAITS[(GAITS.indexOf(gait) + 1) % GAITS.length] ?? "walk");
    },
    { signal },
  );
  people.element.toggleAttribute("data-hidden", true);
  near.append(people.element);
  const footstep = createFootsteps(audio.context, signal);
  /** Seconds into this crossing, and the footsteps heard so far, to keep in step. */
  let stepClock = 0;
  let steps = 0;
  const prompt = createPrompt(stage, player, signal);

  const drawn = new Map<number, SVGSVGElement>();
  /** Each vehicle's headlight beam, under all the vehicles, and where it starts. */
  const lit = new Map<number, { beam: SVGPathElement; dx: number; y: number }>();
  // Sirens and horns play over the lights' words and sounds, not instead of them.
  const sirens = audio.layer();
  const horns = audio.layer();
  // Engines idle quietly under everything, a little louder as the queue grows.
  const engines = audio.loop("engine-idle");

  function vehicleElement(vehicle: Vehicle): SVGSVGElement {
    const element = svgAsset(vehicle.kind);
    const { width, height } = element.viewBox.baseVal;
    element.setAttribute("width", String(width * SCALE));
    element.setAttribute("height", String(height * SCALE));
    element.setAttribute("y", String(GROUND - (height - 34) * SCALE));
    element.classList.add("traffic-car");
    const paint = PAINT[vehicle.kind];
    if (paint) {
      const color = paint.colors[vehicle.id % paint.colors.length] ?? paint.drawn;
      for (const part of element.querySelectorAll(`[data-part="body"] [fill="${paint.drawn}"]`)) {
        part.setAttribute("fill", color);
      }
    }
    return element;
  }

  function draw(): void {
    for (const vehicle of sim.vehicles) {
      const element = drawn.get(vehicle.id);
      if (!element) continue;
      const [, front] = BUMPERS[vehicle.kind] ?? [0, 200];
      element.setAttribute("x", (vehicle.front - front * SCALE).toFixed(1));
      element.dataset.front = vehicle.front.toFixed(0);
      const light = lit.get(vehicle.id);
      light?.beam.setAttribute(
        "transform",
        `translate(${(vehicle.front + light.dx).toFixed(1)} ${light.y.toFixed(1)})`,
      );
      // Wheels turn with the distance driven.
      const turn = (vehicle.front / (2 * Math.PI * 18)) * 360;
      for (const wheel of element.querySelectorAll<SVGElement>('[data-part="wheel"]')) {
        wheel.style.transform = `rotate(${turn.toFixed(1)}deg)`;
      }
    }
  }

  function add(vehicle: Vehicle): void {
    const element = vehicleElement(vehicle);
    // A group around the drawing, so it can hop when it honks.
    const holder = document.createElementNS(SVG, "g");
    holder.append(element);
    holder.addEventListener("click", (event) => {
      event.stopPropagation(); // a click on a car honks; it doesn't change the light
      honk(vehicle.kind, holder);
    });
    road.append(holder);
    drawn.set(vehicle.id, element);
    const headlight = beam(element, BUMPERS[vehicle.kind]?.[1] ?? 200);
    lit.set(vehicle.id, headlight);
    beams.append(headlight.beam);
    if (vehicle.siren) sound(vehicle);
  }

  function honk(kind: string, holder: SVGGElement): void {
    const clip = HONKS[kind];
    if (clip) horns.play({ clip });
    holder.animate(
      [
        { transform: "translateY(0)" },
        { transform: "translateY(-10px)" },
        { transform: "translateY(0)" },
        { transform: "translateY(-5px)" },
        { transform: "translateY(0)" },
      ],
      { duration: 450, easing: "ease-out" },
    );
  }

  /** Turns on a vehicle's siren: its lights flash, and the siren sounds. */
  function sound(vehicle: Vehicle): void {
    drawn.get(vehicle.id)?.classList.add("siren");
    const clips = SIRENS[vehicle.kind] ?? [];
    const clip = clips[Math.floor(Math.random() * clips.length)];
    if (clip) sirens.play({ clip });
  }

  /** Shows the light, and with `announce` says it and plays its sound. */
  function show(announce: boolean): void {
    const color = sim.light;
    scene.dataset.light = color;
    for (const lamp of ["red", "yellow", "green"] as Light[]) {
      light.querySelector(`[data-part="lamp-${lamp}"]`)?.classList.toggle("on", lamp === color);
    }
    status({ level: BUSY[sim.busy - 1] ?? { en: "" } });
    const labels: Text[] = [
      sim.signal.timed
        ? { en: "Lights change by themselves", nl: "Lichten wisselen vanzelf" }
        : { en: "Space: change the light", nl: "Spatie: ander licht" },
      BUSY[sim.busy - 1] ?? { en: "" },
    ];
    if (sim.people) labels.push(GAIT_WORDS[sim.people.gait]);
    prompt(WORDS[color], labels);
    if (!announce) return;
    animate(light, { part: `lamp-${color}`, move: "swell" });
    const steps: Step[] = [{ say: WORDS[color] }];
    // Quieter than sirens and horns, which play on top of it.
    if (color === "green") steps.push({ clip: "car-go", volume: 0.3 });
    audio.play(...steps);
  }

  /** The walking man, and the people where the simulation has them. */
  function drawPeople(): void {
    const walk = sim.walk;
    scene.dataset.walk = String(walk);
    walkLight.querySelector('[data-part="man-green"]')?.classList.toggle("on", walk);
    walkLight.querySelector('[data-part="man-red"]')?.classList.toggle("on", !walk);
    const state = sim.people;
    // Gone people fade away where they stand; they fade in again on the next stage.
    people.element.toggleAttribute("data-hidden", !state);
    if (!state) return;
    people.draw(state);
    // Behind the cars on the far pavement, in front of them otherwise.
    const layer = state.side === "far" && !state.crossing ? far : near;
    if (people.element.parentNode !== layer) layer.append(people.element);
  }

  function setGait(gait: Gait): void {
    if (!sim.people) return;
    sim.setGait(gait);
    stepClock = 0;
    steps = 0;
    people.element.animate([{ translate: "0 0" }, { translate: "0 -10px" }, { translate: "0 0" }], {
      duration: 350,
      easing: "ease-out",
    });
    audio.play({ say: GAIT_WORDS[gait] });
    show(false);
    drawPeople();
  }

  /** Footsteps in time with the legs, while the people cross. */
  function walkSounds(dt: number): void {
    const state = sim.people;
    if (!state?.crossing) return;
    stepClock += dt;
    const now = Math.floor(stepClock / (STRIDE[state.gait] / 2));
    if (now > steps) footstep(state.gait, scene.dataset.stage === "rain");
    steps = now;
  }

  const cycle = new StageCycle("all");
  function setStage(next: Stage): void {
    scene.dataset.stage = next;
    sim.setPeople(hasPeople(next));
    people.umbrella(next === "rain");
    picks(sim.people ? GAITS.map((gait) => localize(GAIT_WORDS[gait], player.language).text) : []);
    show(false);
    drawPeople();
  }

  for (const vehicle of sim.vehicles) add(vehicle);
  draw();
  setStage(cycle.stage);

  let last = performance.now();
  function frame(now: number): void {
    if (signal.aborted) return;
    const dt = (now - last) / 1000;
    const events = sim.update(dt);
    last = now;
    for (const event of events) {
      if (event.type === "light") {
        show(true);
        const next = cycle.light(event.light, sim.holding);
        if (next) setStage(next);
      }
      if (event.type === "cross") {
        stepClock = 0;
        steps = 0;
        audio.play({ say: GAIT_WORDS[event.gait] });
      }
      if (event.type === "enter") add(event.vehicle);
      if (event.type === "siren") sound(event.vehicle);
      if (event.type === "leave") {
        drawn.get(event.vehicle.id)?.parentElement?.remove();
        drawn.delete(event.vehicle.id);
        lit.get(event.vehicle.id)?.beam.remove();
        lit.delete(event.vehicle.id);
      }
    }
    draw();
    drawPeople();
    walkSounds(dt);
    engines.volume = towards(engines.volume, idleVolume(sim.idling), dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // The lights change by themselves unless the adult turns it off, so a child can
  // watch the cars without anyone pressing. The menu remembers the choice.
  sim.setTimed(true);
  show(false);
  toggle({
    id: "timed",
    section: "Lights",
    label: "Change by themselves",
    value: true,
    onChange: (timed) => {
      sim.setTimed(timed);
      show(false);
    },
  });

  choice({
    id: "stage",
    section: "Road",
    label: "Where",
    value: "all",
    choices: STAGE_CHOICES,
    onChange: (value) => {
      if (isStageChoice(value)) setStage(cycle.choose(value));
    },
  });

  // Light changes show up as events on the next frame.
  scene.addEventListener("click", () => sim.nextLight(), { signal });
  input({
    onChild: () => sim.nextLight(),
    onPick: (index) => {
      const gait = GAITS[index];
      if (gait) setGait(gait);
    },
    onAdult: (action) => {
      if (action === "next" || action === "skip") sim.nextLight();
      if (action === "back" || action === "skip-back") sim.previousLight();
      if (action === "harder" || action === "easier") {
        sim.setBusy(sim.busy + (action === "harder" ? 1 : -1));
        show(false);
      }
      if (action === "repeat") show(true);
    },
  });
}

/** How loud the idling engines are, for `count` idling vehicles. */
function idleVolume(count: number): number {
  return count === 0 ? 0 : Math.min(0.24, 0.1 + 0.035 * (count - 1));
}

/** Moves a volume toward `target`, a full step taking about a second, so it fades. */
function towards(volume: number, target: number, dt: number): number {
  const step = Math.min(dt, 0.25) * 0.3;
  return Math.abs(target - volume) <= step ? target : volume + Math.sign(target - volume) * step;
}

/** A picture from the assets, placed in the scene. */
function placed(
  name: string,
  className: string,
  x: number,
  y: number,
  width: number,
  height = width,
): SVGSVGElement {
  const element = svgAsset(name);
  for (const [key, value] of Object.entries({ x, y, width, height })) {
    element.setAttribute(key, String(value));
  }
  if (className) element.classList.add(className);
  return element;
}

/**
 * A soft cone of light ahead of a vehicle's headlight, seen at night, and where it
 * starts: `dx` from the front bumper, at height `y` in the scene.
 */
function beam(vehicle: SVGSVGElement, front: number) {
  const lamp = vehicle.querySelector('[data-part="lights"] circle');
  const { width, height } = vehicle.viewBox.baseVal;
  const x = Number(lamp?.getAttribute("cx") ?? width - 10);
  const y = Number(lamp?.getAttribute("cy") ?? 130);
  const path = document.createElementNS(SVG, "path");
  path.classList.add("traffic-beam");
  path.setAttribute("d", "M0 -5 L140 -22 V30 L0 5Z");
  path.setAttribute("fill", "url(#traffic-beam-fade)");
  return { beam: path, dx: (x - front) * SCALE, y: GROUND - (height - 34 - y) * SCALE };
}

/** Stars in the night sky, clear of the moon and the traffic light: x, y, size. */
const STARS: [number, number, number][] = [
  [20, 10, 40],
  [180, 90, 30],
  [330, 0, 44],
  [440, 150, 28],
  [790, 30, 38],
  [930, 120, 30],
  [60, 190, 26],
];
/** Rain clouds: x, y, size. */
const CLOUDS: [number, number, number][] = [
  [-230, -60, 230],
  [160, -90, 260],
  [760, -70, 240],
];
/** Raindrops, few and slow: x, and how far into its fall each one starts, in seconds. */
const DROPS: [number, number][] = Array.from({ length: 22 }, (_, i) => [
  VIEW.x + 30 + ((i * 613) % VIEW.width),
  (i * 0.83) % 2.6,
]);

/** The ground, the roads and the crossing, under everything that moves. */
function backdrop(stopLine: number): string {
  const left = -500;
  const right = WIDTH + 500;
  const { from, to } = CROSSING;
  const stripes = Array.from(
    { length: 5 },
    (_, i) =>
      `<rect class="traffic-stripe" x="${from}" y="${369 + i * 21}" width="${to - from}" height="12" rx="2"/>`,
  ).join("");
  return `
    <defs>
      <linearGradient id="traffic-beam-fade">
        <stop offset="0" stop-color="#fff6c8" stop-opacity="0.75"/>
        <stop offset="1" stop-color="#fff6c8" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <g class="traffic-sky"><g class="traffic-stars"></g><g class="traffic-clouds"></g></g>
    <rect class="traffic-grass" x="${left}" y="300" width="${right - left}" height="${HEIGHT}"/>
    <g class="traffic-side">
      <rect class="traffic-road" x="650" y="300" width="130" height="${HEIGHT}"/>
    </g>
    <rect class="traffic-road" x="${left}" y="360" width="${right - left}" height="120"/>
    <path class="traffic-edge" d="M${left} 360 H650 M780 360 H${right} M${left} 480 H650 M780 480 H${right}"/>
    <g class="traffic-crossing">
      <rect class="traffic-grass" x="645" y="300" width="140" height="${HEIGHT}"/>
      <rect class="traffic-road" x="640" y="363" width="150" height="114"/>
      <path class="traffic-edge" d="M640 360 H790 M640 480 H790"/>
      <rect class="traffic-pavement" x="${left}" y="316" width="${right - left}" height="40"/>
      <rect class="traffic-pavement" x="${left}" y="484" width="${right - left}" height="56"/>
      ${stripes}
      <rect class="traffic-pole" x="838" y="290" width="14" height="60" rx="4"/>
    </g>
    <g class="traffic-wet">
      <ellipse cx="80" cy="420" rx="110" ry="6"/>
      <ellipse cx="420" cy="440" rx="80" ry="5"/>
      <ellipse cx="900" cy="410" rx="120" ry="6"/>
      <ellipse class="traffic-puddle" cx="330" cy="512" rx="60" ry="9"/>
      <ellipse class="traffic-puddle" cx="960" cy="336" rx="50" ry="7"/>
    </g>
    <rect class="traffic-stop-line" x="${stopLine + 6}" y="364" width="12" height="112"/>
    <rect class="traffic-pole" x="612" y="240" width="16" height="110" rx="4"/>
  `;
}
