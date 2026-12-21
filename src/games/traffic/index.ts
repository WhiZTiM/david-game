import { svgAsset } from "../../lib/assets";
import type { Step } from "../../lib/audio";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import type { Text } from "../../lib/text";
import type { Game, GameContext } from "../types";
import type { Vehicle } from "./sim/driver";
import type { Light } from "./sim/signal";
import { Simulation, type VehicleType } from "./sim/simulation";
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

function start({ stage, player, audio, input, signal, toggle, status }: GameContext): void {
  const sim = new Simulation({
    lane: { start: VIEW.x - 20, end: VIEW.x + VIEW.width + 20, stopLine: 612 },
    fleet: FLEET,
    light: "red",
  });
  // Start with cars waiting at red, so the first press sends them off.
  sim.queueAtLine(2);

  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("traffic-scene");
  scene.setAttribute("viewBox", `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMax slice");
  scene.innerHTML = `
    <rect class="traffic-grass" x="-500" y="300" width="${WIDTH + 1000}" height="${HEIGHT}"/>
    <rect class="traffic-road" x="650" y="300" width="130" height="${HEIGHT}"/>
    <rect class="traffic-road" x="-500" y="360" width="${WIDTH + 1000}" height="120"/>
    <path class="traffic-edge" d="M-500 360 H650 M780 360 H${WIDTH + 500} M-500 480 H650 M780 480 H${WIDTH + 500}"/>
    <rect class="traffic-stop-line" x="${sim.lane.stopLine + 6}" y="364" width="12" height="112"/>
    <rect class="traffic-pole" x="612" y="240" width="16" height="110" rx="4"/>
  `;
  const light = svgAsset("props/traffic-light");
  for (const [name, value] of Object.entries({ x: 520, y: 40, width: 200, height: 210 })) {
    light.setAttribute(name, String(value));
  }
  light.classList.add("traffic-light");
  const road = document.createElementNS(SVG, "g");
  scene.append(light, road);
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  const drawn = new Map<number, SVGSVGElement>();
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
    prompt(WORDS[color], [
      sim.signal.timed
        ? { en: "Lights change by themselves", nl: "Lichten wisselen vanzelf" }
        : { en: "Space: change the light", nl: "Spatie: ander licht" },
      BUSY[sim.busy - 1] ?? { en: "" },
    ]);
    if (!announce) return;
    animate(light, { part: `lamp-${color}`, move: "swell" });
    const steps: Step[] = [{ say: WORDS[color] }];
    // Quieter than sirens and horns, which play on top of it.
    if (color === "green") steps.push({ clip: "car-go", volume: 0.3 });
    audio.play(...steps);
  }

  for (const vehicle of sim.vehicles) add(vehicle);
  draw();
  show(false);

  let last = performance.now();
  function frame(now: number): void {
    if (signal.aborted) return;
    const dt = (now - last) / 1000;
    const events = sim.update(dt);
    last = now;
    for (const event of events) {
      if (event.type === "light") show(true);
      if (event.type === "enter") add(event.vehicle);
      if (event.type === "siren") sound(event.vehicle);
      if (event.type === "leave") {
        drawn.get(event.vehicle.id)?.parentElement?.remove();
        drawn.delete(event.vehicle.id);
      }
    }
    draw();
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

  // Light changes show up as events on the next frame.
  scene.addEventListener("click", () => sim.nextLight(), { signal });
  input({
    onChild: () => sim.nextLight(),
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
