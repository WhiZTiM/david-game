import { svgAsset } from "../../lib/assets";
import type { Step as Sound } from "../../lib/audio";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Rounds, roundText } from "../../lib/rounds";
import { type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import { Flight, HOLD_AT, VIEW_WIDTH } from "./flight";
import { createJetSound } from "./jet-sound";
import { type Action, changeLevel, type Level, SCRIPTS, type Step, TURNS, Turn } from "./script";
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

/** The clip each step plays, besides its words. The jet engines are made as it flies. */
const SOUNDS: Partial<Record<Action, string>> = {
  go: "car-go",
  "gear-up": "gear",
  "gear-down": "gear",
};

function start({ stage, player, audio, input, signal, status }: GameContext): void {
  let level: Level = 2;
  let rounds = new Rounds(
    Array.from({ length: MOST_TURNS }, (_, i) => i),
    TURNS,
  );
  let turn = new Turn(SCRIPTS[level]);
  let flight = new Flight();
  /** The vehicle has finished its last move: gone, or stopped after landing. */
  let finished = false;

  // Sounds layer, so a boing or the gear never cuts off the engines.
  const engines = audio.layer();
  const effects = audio.layer();
  const idle = audio.loop("engine-idle");
  const jet = createJetSound(audio.context, signal);

  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("takeoff-scene");
  scene.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${HEIGHT}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMax slice");
  scene.innerHTML = `
    <g class="takeoff-clouds"></g>
    <g class="takeoff-far"></g>
    <rect class="takeoff-grass" x="-500" y="380" width="${VIEW_WIDTH + 1000}" height="${HEIGHT}"/>
    <g class="takeoff-near"></g>
    <rect class="takeoff-runway" x="-500" y="420" width="${VIEW_WIDTH + 1000}" height="100"/>
    <path class="takeoff-edge" d="M-500 426 H${VIEW_WIDTH + 500} M-500 514 H${VIEW_WIDTH + 500}"/>
    <path class="takeoff-centre" d="M-500 470 H${VIEW_WIDTH + 500}"/>
    <g class="takeoff-marks"></g>
  `;
  const layer = (name: string) => scene.querySelector(`.takeoff-${name}`) as SVGGElement;
  const centre = layer("centre") as unknown as SVGPathElement;
  const holder = document.createElementNS(SVG, "g");
  scene.append(holder);
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  /** Scenery that repeats every `period` units, moving at `depth` times the camera. */
  const scenery: { element: SVGElement; x: number; depth: number; period: number }[] = [];
  function place(
    group: SVGGElement,
    asset: string,
    box: { x: number; y: number; size: number },
    depth: number,
    period: number,
  ): void {
    const element = svgAsset(asset);
    element.setAttribute("width", String(box.size));
    element.setAttribute("height", String(box.size));
    element.setAttribute("y", String(box.y));
    group.append(element);
    scenery.push({ element, x: box.x, depth, period });
  }
  place(layer("clouds"), "scenery/cloud", { x: 120, y: 10, size: 170 }, 0.12, 1300);
  place(layer("clouds"), "scenery/cloud", { x: 640, y: 70, size: 130 }, 0.12, 1300);
  place(layer("clouds"), "scenery/cloud", { x: 1100, y: 150, size: 100 }, 0.12, 1300);
  place(layer("far"), "scenery/control-tower", { x: 720, y: 166, size: 230 }, 0.5, 2600);
  place(layer("near"), "scenery/windsock", { x: 70, y: 302, size: 110 }, 0.85, 1900);

  let vehicle: SVGSVGElement = svgAsset("vehicles/airplane");
  const shape = () => (level === 1 ? SHAPES.car : SHAPES.plane);

  /** A fresh vehicle at the start of the runway, waiting for the first call. */
  function startTurn(): void {
    const index = rounds.current;
    if (index === undefined) {
      showEnding();
      return;
    }
    turn = new Turn(SCRIPTS[level]);
    flight = new Flight();
    finished = false;
    engines.play();
    idle.volume = 0;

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

    // A chequered start line for the car.
    const marks = layer("marks");
    marks.replaceChildren();
    if (level === 1) {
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
    status({
      level: { en: `${level} · ${LEVELS[level].en}`, nl: `${level} · ${LEVELS[level].nl}` },
      round: roundText(rounds),
    });
    const step = turn.current;
    const index = rounds.current ?? 0;
    const name =
      level === 1
        ? { en: `Car ${index + 1} of ${TURNS}`, nl: `Auto ${index + 1} van ${TURNS}` }
        : { en: `Plane ${index + 1} of ${TURNS}`, nl: `Vliegtuig ${index + 1} van ${TURNS}` };
    if (!step) {
      prompt(finished ? { en: "Again?", nl: "Nog een keer?" } : { en: "Look!", nl: "Kijk!" }, [
        { en: "→ next one", nl: "→ volgende" },
        name,
        LEVELS[level],
      ]);
      return;
    }
    const whose: Text =
      step.who === "adult"
        ? { en: "Say it, then →", nl: "Zeg het, dan →" }
        : { en: "Child says it and presses a key", nl: "Kind zegt het en drukt" };
    scene.dataset.turn = step.who;
    prompt(step.call, [whose, name, LEVELS[level]]);
  }

  /** Does a step: the vehicle moves, and its sound and words play. */
  function act(step: Step): void {
    flight.do(step.action);
    scene.dataset.step = step.action;
    const sound = SOUNDS[step.action];
    // The servo whirrs on through the slow gear.
    if (sound === "gear") effects.play({ clip: sound }, { clip: sound });
    else if (sound) engines.play({ clip: sound });
    audio.play({ say: step.call });

    if (step.action === "ready") idle.volume = 0.5;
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
    jet.set(level === 1 ? 0 : flight.thrust, away);
    if (turn.done && !finished && (level === 3 ? flight.stopped : flight.gone)) {
      finished = true;
      scene.dataset.state = "finished";
      showStep();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function showEnding(): void {
    status({
      level: { en: `${level} · ${LEVELS[level].en}`, nl: `${level} · ${LEVELS[level].nl}` },
      round: roundText(rounds),
    });
    holder.replaceChildren();
    idle.volume = 0;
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

  startTurn();
}
