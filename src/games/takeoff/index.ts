import { svgAsset } from "../../lib/assets";
import type { Step as Sound } from "../../lib/audio";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Rounds, roundText } from "../../lib/rounds";
import { type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import { Flight, HOLD_AT, VIEW_WIDTH } from "./flight";
import { createJetSound } from "./jet-sound";
import {
  type Action,
  changeLevel,
  type Level,
  STAGE_NAMES,
  STAGES,
  type Stage,
  type StageChoice,
  type Step,
  scriptFor,
  stageFor,
  TURNS,
  Turn,
  vehicleFor,
} from "./script";
import { createToolSounds, type ToolSound } from "./tool-sounds";
import "./takeoff.css";

export const takeoff: Game = {
  id: "takeoff",
  title: "Take Off!",
  icon: "vehicles/airplane",
  audience: "toddler",
  menu: {
    childKey: "Answer the call",
    controls: [
      ["← Start again", "back"],
      ["Next call →", "next"],
      ["Easier", "easier"],
      ["Harder", "harder"],
      ["Next plane ⇥", "skip"],
      ["Say it again", "repeat"],
    ],
    keys: [
      ["→", "Your call; when it's the child's turn, does it for them"],
      ["Space or a letter", "The child's key: their answer"],
      ["←", "Start this one again"],
      ["Shift → ←", "Next or previous plane"],
      ["↑  ↓", "Harder or easier: car, take off, take off and land"],
      ["Enter", "Say the call again"],
    ],
  },
  start,
};

const SVG = "http://www.w3.org/2000/svg";
const HEIGHT = 560;
/** The y of the runway under the wheels. */
const GROUND_Y = 478;
/** Each vehicle's size on screen, and the point it stands on and tips around. */
const SHAPES = {
  plane: { asset: "vehicles/airplane", size: 300, pivot: [129, 246], paint: "#6fb1dc" },
  car: { asset: "vehicles/car", size: 240, pivot: [67, 199], paint: "#e0605a" },
} as const;
const COLORS = ["#6fb1dc", "#e0605a", "#7dbb6b", "#f2c33d", "#a98bd0"];
/** How long the gear takes to fold up or come down. */
const GEAR_MS = 2500;
/** Enough turns for a long session; a round plays `TURNS` of them. */
const MOST_TURNS = 30;

const LEVELS: Record<Level, Text> = {
  1: { en: "Car: ready, steady, go", nl: "Auto: klaar, af" },
  2: { en: "Take off", nl: "Opstijgen" },
  3: { en: "Take off and land", nl: "Opstijgen en landen" },
};
/** The car's wheel is the same at every level. */
const FIX_THE_WHEEL: Text = { en: "Car: fix the wheel, go", nl: "Auto: wiel maken, af" };

/** The sound each wheel step makes, as well as its words. */
const TOOL_SOUNDS: Partial<Record<Action, ToolSound>> = {
  "wheel-on": "clunk",
  "screw-it": "ratchet",
  bang: "bang",
};
/** The car's missing front wheel, in the car picture's own units (it is drawn at 1.2×). */
const HUB = { x: 144 * 1.2, y: 142 * 1.2, size: 24 * 1.2 * (200 / 84) };
/** Where the stars are in the night sky: x, y and size. */
const STARS = [
  [70, 40, 34],
  [250, 110, 26],
  [420, 30, 40],
  [560, 150, 24],
  [880, 190, 30],
  [960, 60, 26],
] as const;

/** The clip each step plays, besides its words. The jet engines are made as it flies. */
const SOUNDS: Partial<Record<Action, string>> = {
  go: "car-go",
  "gear-up": "gear",
  "gear-down": "gear",
};

function start({ stage, player, audio, input, signal, status, choice }: GameContext): void {
  let level: Level = 2;
  let stageChoice: StageChoice = "all";
  /** The stage of the turn on screen. */
  let place: Stage = "day";
  let rounds = new Rounds(
    Array.from({ length: MOST_TURNS }, (_, i) => i),
    TURNS,
  );
  let turn = new Turn(scriptFor(place, level));
  let flight = new Flight();
  /** The vehicle has finished its last move: gone, or stopped after landing. */
  let finished = false;

  // Sounds layer, so a boing or the gear never cuts off the engines.
  const engines = audio.layer();
  const effects = audio.layer();
  const idle = audio.loop("engine-idle");
  const jet = createJetSound(audio.context, signal);
  const tools = createToolSounds(audio.context, signal);
  const rain = audio.loop("rain");

  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("takeoff-scene");
  scene.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${HEIGHT}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMax slice");
  const edges = `M-500 426 H${VIEW_WIDTH + 500} M-500 514 H${VIEW_WIDTH + 500}`;
  scene.innerHTML = `
    <g class="takeoff-sun"></g>
    <g class="takeoff-clouds"></g>
    <g class="takeoff-far"></g>
    <rect class="takeoff-grass" x="-500" y="380" width="${VIEW_WIDTH + 1000}" height="${HEIGHT}"/>
    <g class="takeoff-near"></g>
    <rect class="takeoff-dim" x="-500" y="-500" width="${VIEW_WIDTH + 1000}" height="${HEIGHT + 1000}"/>
    <g class="takeoff-night"></g>
    <rect class="takeoff-runway" x="-500" y="420" width="${VIEW_WIDTH + 1000}" height="100"/>
    <g class="takeoff-puddles"></g>
    <path class="takeoff-edge" d="${edges}"/>
    <path class="takeoff-centre" d="M-500 470 H${VIEW_WIDTH + 500}"/>
    <path class="takeoff-glow" d="${edges}"/>
    <path class="takeoff-lamps" d="${edges}"/>
    <g class="takeoff-marks"></g>
  `;
  const layer = (name: string) => scene.querySelector(`.takeoff-${name}`) as SVGGElement;
  const centre = layer("centre") as unknown as SVGPathElement;
  const lamps = [layer("glow"), layer("lamps")];
  const holder = document.createElementNS(SVG, "g");
  // Rain falls in front of everything.
  const drops = document.createElementNS(SVG, "g");
  drops.classList.add("takeoff-rain");
  for (let i = 0; i < 40; i++) {
    const drop = document.createElementNS(SVG, "path");
    // Spread evenly, not in rows: each drop's place and start come from its number.
    const x = ((i * 397) % 1100) - 50;
    const y = (i * 131) % 560;
    drop.setAttribute("d", `M${x} ${y - 600} l-5 18`);
    drop.style.animationDelay = `${-((i * 0.37) % 2.4).toFixed(2)}s`;
    drops.append(drop);
  }
  scene.append(holder, drops);
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  /** Scenery that repeats every `period` units, moving at `depth` times the camera. */
  const scenery: { element: SVGElement; x: number; depth: number; period: number }[] = [];
  function put(
    group: SVGGElement,
    asset: string | SVGSVGElement,
    box: { x: number; y: number; size: number },
    depth: number,
    period: number,
  ): void {
    const element = typeof asset === "string" ? svgAsset(asset) : asset;
    element.setAttribute("width", String(box.size));
    element.setAttribute("height", String(box.size));
    element.setAttribute("y", String(box.y));
    group.append(element);
    scenery.push({ element, x: box.x, depth, period });
  }
  put(layer("clouds"), "scenery/cloud", { x: 120, y: 10, size: 170 }, 0.12, 1300);
  put(layer("clouds"), "scenery/cloud", { x: 640, y: 70, size: 130 }, 0.12, 1300);
  put(layer("clouds"), "scenery/cloud", { x: 1100, y: 150, size: 100 }, 0.12, 1300);
  put(layer("far"), "scenery/control-tower", { x: 720, y: 166, size: 230 }, 0.5, 2600);
  put(layer("near"), "scenery/windsock", { x: 70, y: 302, size: 110 }, 0.85, 1900);
  // Puddles on the wet runway, sliding past with it.
  for (const [x, width] of [
    [120, 150],
    [620, 110],
  ] as const) {
    const puddle = document.createElementNS(SVG, "svg");
    puddle.setAttribute("overflow", "visible");
    puddle.innerHTML = `
      <ellipse cx="0" cy="0" rx="${width / 2}" ry="12"/>
      <path d="M${-width / 4} -3 h${width / 3}"/>`;
    put(layer("puddles"), puddle, { x, y: x > 300 ? 446 : 496, size: 1 }, 1, 1000);
  }
  // The night sky, and the sun that comes up for a landing after night or rain.
  const moon = svgAsset("scenery/moon");
  moon.classList.add("takeoff-moon");
  for (const [name, value] of Object.entries({ x: 660, y: 26, width: 140, height: 140 })) {
    moon.setAttribute(name, String(value));
  }
  layer("night").append(moon);
  for (const [x, y, size] of STARS) {
    const star = svgAsset("props/star");
    for (const [name, value] of Object.entries({ x, y, width: size, height: size })) {
      star.setAttribute(name, String(value));
    }
    layer("night").append(star);
  }
  const sun = svgAsset("scenery/sun");
  for (const [name, value] of Object.entries({ x: 790, y: 60, width: 170, height: 170 })) {
    sun.setAttribute(name, String(value));
  }
  layer("sun").append(sun);

  let vehicle: SVGSVGElement = svgAsset("vehicles/airplane");
  const shape = () => SHAPES[vehicleFor(place, level)];
  const levelName = () => (place === "wheel" ? FIX_THE_WHEEL : LEVELS[level]);

  /** A fresh vehicle at the start of the runway, waiting for the first call. */
  function startTurn(): void {
    const index = rounds.current;
    if (index === undefined) {
      showEnding();
      return;
    }
    place = stageFor(stageChoice, index);
    turn = new Turn(scriptFor(place, level));
    flight = new Flight();
    finished = false;
    engines.play();
    idle.volume = 0;
    rain.volume = place === "rain" ? 0.25 : 0;
    scene.dataset.stage = place;
    scene.dataset.sky = "";

    const { asset, size, paint } = shape();
    vehicle = svgAsset(asset);
    vehicle.classList.add("takeoff-vehicle");
    vehicle.setAttribute("width", String(size));
    vehicle.setAttribute("height", String(size));
    const color = COLORS[index % COLORS.length] ?? paint;
    for (const part of vehicle.querySelectorAll(
      `[data-part="body"] [fill="${paint}"], [data-part="wing"] [fill="${paint}"]`,
    )) {
      part.setAttribute("fill", color);
    }
    holder.replaceChildren(vehicle);
    if (vehicleFor(place, level) === "plane") addBeacons();
    if (place === "wheel") loseWheel();

    // A chequered start line for the car.
    const marks = layer("marks");
    marks.replaceChildren();
    if (vehicleFor(place, level) === "car") {
      for (let row = 0; row < 6; row++) {
        for (const column of [0, 1]) {
          const square = document.createElementNS(SVG, "rect");
          square.setAttribute("x", String(180 + column * 14));
          square.setAttribute("y", String(428 + row * 14.5));
          square.setAttribute("width", "14");
          square.setAttribute("height", "14.5");
          square.setAttribute("class", (row + column) % 2 ? "takeoff-dark" : "takeoff-light");
          marks.append(square);
        }
      }
    }
    scene.dataset.level = String(level);
    scene.dataset.state = "waiting";
    scene.dataset.step = "";
    draw();
    showStep();
  }

  function showStep(): void {
    showStatus();
    const step = turn.current;
    const index = rounds.current ?? 0;
    const name =
      vehicleFor(place, level) === "car"
        ? { en: `Car ${index + 1} of ${TURNS}`, nl: `Auto ${index + 1} van ${TURNS}` }
        : { en: `Plane ${index + 1} of ${TURNS}`, nl: `Vliegtuig ${index + 1} van ${TURNS}` };
    if (!step) {
      prompt(finished ? { en: "Again?", nl: "Nog een keer?" } : { en: "Look!", nl: "Kijk!" }, [
        { en: "→ next one", nl: "→ volgende" },
        name,
        levelName(),
      ]);
      return;
    }
    const whose: Text =
      step.who === "adult"
        ? { en: "Say it, then →", nl: "Zeg het, dan →" }
        : { en: "Child says it and presses a key", nl: "Kind zegt het en drukt" };
    scene.dataset.turn = step.who;
    prompt(step.call, [whose, name, levelName()]);
  }

  function showStatus(): void {
    const named = levelName();
    status({
      level: { en: `${level} · ${named.en}`, nl: `${level} · ${named.nl ?? named.en}` },
      round: roundText(rounds),
    });
  }

  /** Little lights on the plane, blinking in the dark. */
  function addBeacons(): void {
    const beacons = document.createElementNS(SVG, "g");
    beacons.classList.add("takeoff-beacons");
    beacons.innerHTML = `
      <circle class="takeoff-beacon-red" cx="16" cy="34" r="6"/>
      <circle class="takeoff-beacon-white" cx="48" cy="154" r="5"/>
      <circle class="takeoff-beacon-red" cx="112" cy="134" r="4"/>`;
    vehicle.append(beacons);
  }

  /**
   * The car's front wheel is off, and the car tips forward onto its nose. The wheel
   * and the tools are drawn on top of the car, in its own units.
   */
  function loseWheel(): void {
    const wheels = vehicle.querySelectorAll<SVGElement>('[data-part="wheel"]');
    wheels[1]?.setAttribute("visibility", "hidden");
    tip(5, 0);
  }

  /** Tips the car about its back wheel, slowly. */
  function tip(degrees: number, duration: number): void {
    vehicle.style.transformOrigin = "28% 83%";
    vehicle.animate([{ transform: `rotate(${degrees}deg)` }], {
      duration,
      fill: "forwards",
      easing: "ease-in-out",
    });
  }

  /** A picture of a tool, centred on (x, y) in the car's units, inside a group to move. */
  function tool(asset: string, x: number, y: number, size: number): SVGGElement {
    const group = document.createElementNS(SVG, "g");
    group.classList.add("takeoff-tool");
    group.dataset.tool = asset.split("/")[1];
    const picture = svgAsset(asset);
    for (const [name, value] of Object.entries({
      x: x - size / 2,
      y: y - size / 2,
      width: size,
      height: size,
    })) {
      picture.setAttribute(name, String(value));
    }
    group.append(picture);
    group.style.transformBox = "fill-box";
    group.style.transformOrigin = "center";
    holder.append(group);
    return group;
  }

  const found = (name: string) =>
    holder.querySelector<SVGGElement>(`.takeoff-tool[data-tool="${name}"]`);

  /** The wheel steps: each tool comes in on the adult's call, and works on the child's. */
  function fix(action: Action): void {
    const { x, y, size } = HUB;
    const move = (element: Element, frames: Keyframe[], duration: number) =>
      element.animate(frames, { duration, easing: "ease-in-out", fill: "forwards" });
    if (action === "wheel-here") {
      // It rolls in from the right and stops in front of the car.
      move(
        tool("props/wheel", x, y, size),
        [
          { transform: "translateX(850px) rotate(0deg)" },
          { transform: "translateX(150px) rotate(-1000deg)", easing: "ease-out" },
        ],
        2400,
      );
    }
    const wheel = found("wheel");
    if (action === "wheel-on" && wheel) {
      for (const old of wheel.getAnimations()) old.cancel();
      move(
        wheel,
        [
          { transform: "translateX(150px) rotate(0deg)" },
          { transform: "translateX(0px) rotate(-300deg)" },
        ],
        900,
      )
        .finished.then(() => {
          // In place: the car stands level on its own wheel again.
          wheel.remove();
          vehicle
            .querySelectorAll<SVGElement>('[data-part="wheel"]')[1]
            ?.removeAttribute("visibility");
          tip(0, 400);
        })
        .catch(() => {});
    }
    if (action === "screw-here") {
      // It drops in, pointing at the middle of the wheel.
      move(
        tool("props/screw", x + 4, y - 6, 64),
        [
          { transform: "translateY(-160px)", opacity: 0 },
          { transform: "translateY(0px)", opacity: 1 },
        ],
        900,
      );
    }
    const screw = found("screw");
    if (action === "screw-it" && screw) {
      for (const old of screw.getAnimations()) old.cancel();
      move(
        screw,
        [
          { transform: "rotate(0deg) scale(1)" },
          { transform: "rotate(360deg) scale(0.7)", offset: 0.45 },
          { transform: "rotate(720deg) scale(0.4)" },
        ],
        1400,
      );
    }
    // The hammer stands up beside the wheel, its flat face turned to the middle of it.
    // It swings about the end of its handle, at 24% 87% of its picture.
    const HAMMER = 95;
    const handle = { x: x + 25, y: y + 72 };
    const lifted = { transform: "rotate(-5deg)", easing: "ease-in" };
    const hit = { transform: "rotate(-37deg)", easing: "ease-out" };
    if (action === "hammer-here") {
      const hammer = tool(
        "props/hammer",
        handle.x - 0.24 * HAMMER + HAMMER / 2,
        handle.y - 0.87 * HAMMER + HAMMER / 2,
        HAMMER,
      );
      hammer.style.transformBox = "view-box";
      hammer.style.transformOrigin = `${handle.x}px ${handle.y}px`;
      move(
        hammer,
        [
          { transform: "translateX(120px) rotate(-5deg)", opacity: 0 },
          { ...lifted, opacity: 1 },
        ],
        800,
      );
    }
    const hammer = found("hammer");
    if (action === "bang" && hammer) {
      for (const old of hammer.getAnimations()) old.cancel();
      move(hammer, [lifted, hit, lifted, hit, lifted], 1300)
        .finished.then(() => {
          // All fixed: the tools go away.
          for (const done of holder.querySelectorAll(".takeoff-tool")) {
            done
              .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: "forwards" })
              .finished.then(() => done.remove())
              .catch(() => {});
          }
        })
        .catch(() => {});
    }
  }

  /** Does a step: the vehicle moves, and its sound and words play. */
  function act(step: Step): void {
    flight.do(step.action);
    scene.dataset.step = step.action;
    const sound = SOUNDS[step.action];
    // The servo whirrs on through the slow gear.
    if (sound === "gear") effects.play({ clip: sound }, { clip: sound });
    else if (sound) engines.play({ clip: sound });
    const tool = TOOL_SOUNDS[step.action];
    if (tool) tools(tool);
    audio.play({ say: step.call });
    fix(step.action);

    if (step.action === "ready") {
      idle.volume = 0.5;
      // Anything the adult skipped past is put away.
      for (const left of holder.querySelectorAll(".takeoff-tool")) left.remove();
      vehicle.querySelector('[data-part="wheel"][visibility]')?.removeAttribute("visibility");
      if (place === "wheel") tip(0, 300);
    }
    // Coming in to land after night or rain, the sun comes out.
    if (step.action === "approach" && place !== "day") {
      scene.dataset.sky = "sun";
      rain.volume = 0;
    }
    if (step.action === "go") idle.volume = 0;
    if (step.action === "steady") {
      // The car crouches on its back wheels, ready to spring.
      vehicle.style.transformOrigin = "28% 83%";
      vehicle.animate([{ transform: "none" }, { transform: "translateX(-4px) rotate(-2.5deg)" }], {
        duration: 500,
        fill: "forwards",
        easing: "ease-out",
      });
    }
    if (step.action === "go") {
      for (const old of vehicle.getAnimations()) old.cancel();
    }
    if (step.action === "gear-up") moveGear("up");
    if (step.action === "gear-down") moveGear("down");
    showStep();
  }

  /** Folds the wheels up into the plane, or lowers them, slowly enough to watch. */
  function moveGear(way: "up" | "down"): void {
    const down = { transform: "scaleY(1)" };
    const up = { transform: "scaleY(0.05)" };
    for (const gear of vehicle.querySelectorAll<SVGElement>('[data-part="gear"]')) {
      for (const old of gear.getAnimations()) old.cancel();
      gear.style.transformBox = "fill-box";
      gear.style.transformOrigin = "50% 0%";
      gear.animate(way === "up" ? [down, up] : [up, down], {
        duration: GEAR_MS,
        easing: "ease-in-out",
        fill: "forwards",
      });
    }
  }

  /** A press before the adult's call: a funny wobble, and nothing else changes. */
  function wobble(): void {
    animate(vehicle, { move: "wiggle" });
    effects.play({ clip: "boing" });
  }

  function draw(): void {
    const { size, pivot } = shape();
    const [px, py] = pivot;
    const x = flight.screenX - px;
    const y = GROUND_Y - flight.altitude - py;
    // Tipped and shrunk about the point it stands on.
    holder.setAttribute(
      "transform",
      `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-flight.pitch).toFixed(2)} ${px} ${py}) ` +
        `translate(${px} ${py}) scale(${flight.scale.toFixed(3)}) translate(${-px} ${-py})`,
    );
    vehicle.dataset.scale = flight.scale.toFixed(2);
    vehicle.dataset.thrust = flight.thrust.toFixed(2);
    vehicle.dataset.x = flight.screenX.toFixed(0);
    vehicle.dataset.altitude = flight.altitude.toFixed(0);
    vehicle.dataset.pitch = flight.pitch.toFixed(1);
    // Wheels turn on the ground.
    const angle = flight.altitude === 0 ? (flight.x / (2 * Math.PI * 24 * (size / 200))) * 360 : 0;
    for (const wheel of vehicle.querySelectorAll<SVGElement>('[data-part="wheel"]')) {
      wheel.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    }
    // The runway markings and scenery slide past as the camera follows.
    const camera = flight.camera;
    centre.style.strokeDashoffset = String(camera % 110);
    for (const lamp of lamps) lamp.style.strokeDashoffset = String(camera % 90);
    layer("marks").setAttribute("transform", `translate(${(-camera).toFixed(1)} 0)`);
    for (const item of scenery) {
      // Off one side, it comes round again on the other.
      const span = VIEW_WIDTH + item.period;
      const at = item.x - (camera + HOLD_AT) * item.depth + item.period / 2;
      item.element.setAttribute("x", ((((at % span) + span) % span) - item.period / 2).toFixed(1));
    }
  }

  let last = performance.now();
  function frame(now: number): void {
    if (signal.aborted) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    flight.update(dt);
    draw();
    // Further away it sounds quieter and duller; out of the picture it fades out.
    const away = finished || rounds.current === undefined ? 1 : ((1 - flight.scale) / 0.65) * 0.85;
    jet.set(vehicleFor(place, level) === "car" ? 0 : flight.thrust, away);
    const lands = turn.steps.at(-1)?.action === "touchdown";
    if (turn.done && !finished && (lands ? flight.stopped : flight.gone)) {
      finished = true;
      scene.dataset.state = "finished";
      showStep();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function showEnding(): void {
    showStatus();
    holder.replaceChildren();
    idle.volume = 0;
    rain.volume = 0;
    scene.dataset.state = "done";
    const ending = document.createElement("div");
    ending.className = "takeoff-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    ending.append(svgAsset("props/star"), words);
    stage.append(ending);
    prompt({ en: "Where did the planes go?", nl: "Waar zijn de vliegtuigen heen?" }, [
      ...(rounds.canAddTurn ? [{ en: "→ one more", nl: "→ nog eentje" }] : []),
      { en: "Enter: play again", nl: "Enter: opnieuw" },
    ]);
    audio.play({
      say: {
        en: `All done! ${withName("Well done", player.name)}`,
        nl: `Klaar! ${withName("Goed gedaan", player.name)}`,
      },
    });
  }

  function nextTurn(): void {
    stage.querySelector(".takeoff-ending")?.remove();
    if (rounds.next()) startTurn();
  }

  function press(who: "adult" | "child"): void {
    if (rounds.current === undefined) return;
    const result = turn.press(who);
    if (result.kind === "step") act(result.step);
    else if (result.kind === "early") wobble();
    else if (who === "adult") nextTurn();
  }

  scene.addEventListener("click", () => press("adult"), { signal });

  input({
    onChild: () => press("child"),
    onAdult: (action) => {
      if (action === "next") {
        if (rounds.current === undefined) nextTurn();
        else press("adult");
      }
      if (action === "back" && rounds.current !== undefined) startTurn();
      if (action === "skip") nextTurn();
      if (action === "skip-back" && rounds.back()) {
        stage.querySelector(".takeoff-ending")?.remove();
        startTurn();
      }
      if (action === "harder" || action === "easier") {
        const changed = changeLevel(level, action === "harder" ? 1 : -1);
        if (changed !== level && rounds.current !== undefined) {
          level = changed;
          startTurn();
        }
      }
      if (action === "repeat") {
        if (rounds.current === undefined) {
          stage.querySelector(".takeoff-ending")?.remove();
          rounds = new Rounds(
            Array.from({ length: MOST_TURNS }, (_, i) => i),
            TURNS,
          );
          startTurn();
        } else {
          const step = turn.current ?? turn.taken.at(-1);
          const sounds: Sound[] = step ? [{ say: step.call }] : [];
          audio.play(...sounds);
        }
      }
    },
  });

  let started = false;
  choice({
    id: "stage",
    section: "Flight",
    label: "Where",
    value: "all",
    choices: [
      ["all", "Every stage, in turn"],
      ...STAGES.map((each): [string, string] => [each, STAGE_NAMES[each].en]),
    ],
    onChange: (value) => {
      stageChoice = value as StageChoice;
      // The new stage shows at once, on a fresh turn.
      if (started && rounds.current !== undefined) startTurn();
    },
  });

  startTurn();
  started = true;
}
