import { svgAsset } from "../../lib/assets";
import { createChimes } from "../../lib/chime";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Deck, Rounds, roundText } from "../../lib/rounds";
import { type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  changeLevel,
  type Item,
  type Level,
  type Need,
  type Side,
  type Situation,
  type Slot,
  sillyText,
  situations,
  TURNS,
  Visit,
  type Weather,
} from "./content";
import "./teddy.css";

export const teddy: Game = {
  id: "teddy",
  title: "Help Teddy",
  icon: "toys/teddy",
  audience: "toddler",
  menu: {
    controls: [
      ["← Back", "back"],
      ["Next →", "next"],
      ["⇤ Previous Teddy", "skip-back"],
      ["Next Teddy ⇥", "skip"],
      ["Easier", "easier"],
      ["Harder", "harder"],
      ["Show again", "repeat"],
    ],
    keys: [
      ["Left or right letters", "The child's key: pick the thing on that side"],
      ["Space", "Wiggles both things: which one?"],
      ["→", "Gives Teddy the right thing, then the next question"],
      ["←", "One step back"],
      ["Shift + →  ←", "Next or previous Teddy"],
      ["↑  ↓", "Harder or easier: silly, alike, two things"],
      ["Enter", "Show Teddy's trouble again"],
    ],
  },
  start,
};

const SVG = "http://www.w3.org/2000/svg";
const GROUND_Y = 560;
/** Teddy's square on the scene; his own drawing is 200 units across. */
const TEDDY = { x: 410, y: 180, size: 380 };
const K = TEDDY.size / 200;
/** Where the two things wait, by their centres. */
const HOME: Record<Side, Box> = {
  left: { x: 190 - 125, y: 430 - 125, size: 250 },
  right: { x: 1010 - 125, y: 430 - 125, size: 250 },
};
/** Each slot's centre and size, in Teddy's own units. */
const SLOTS: Record<Slot, { x: number; y: number; size: number }> = {
  above: { x: 156, y: 16, size: 200 },
  head: { x: 100, y: -12, size: 150 },
  eyes: { x: 100, y: 58, size: 95 },
  neck: { x: 100, y: 110, size: 120 },
  hand: { x: 166, y: 138, size: 84 },
  lap: { x: 100, y: 158, size: 96 },
  cover: { x: 100, y: 168, size: 156 },
  feet: { x: 100, y: 174, size: 112 },
  behind: { x: 100, y: 74, size: 190 },
};
const FLY_MS = 700;
/** How long a wrong thing stays on Teddy before it goes back. */
const STAY_MS = 1500;

const LEVELS: Record<Level, Text> = {
  1: { en: "Right or silly", nl: "Goed of gek" },
  2: { en: "Two alike", nl: "Twee die lijken" },
  3: { en: "Two things", nl: "Twee dingen" },
};

/** What Teddy shows while his trouble lasts. */
const MARKS: Partial<Record<Weather, string>> = {
  rain: "drips",
  sun: "sweat",
  muddy: "mud",
};

/** Sounds that go with a right pick, by the thing picked. */
const ON_SOUNDS: Record<string, string> = {
  "props/cup": "slurp",
  "props/soap": "bubbles",
};
/** Sounds once Teddy is all right. */
const FIXED_SOUNDS: Partial<Record<Weather, string>> = { sleepy: "snore" };

interface Box {
  x: number;
  y: number;
  size: number;
}

/** "choose": two things wait. "why": the right one is on. "done": Teddy has everything. */
type Phase = "choose" | "why" | "done";

function start({ stage, player, audio, input, signal, status }: GameContext): void {
  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("teddy-scene");
  scene.setAttribute("viewBox", "0 0 1200 700");
  scene.setAttribute("preserveAspectRatio", "xMidYMid meet");
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);
  const chime = createChimes(audio.context, signal);
  const effects = audio.layer();

  let level: Level = 1;
  const deck = new Deck(situations);
  let rounds = new Rounds(deck.upcoming(), TURNS);
  let visit: Visit | undefined;
  let phase: Phase = "choose";
  /** A thing is flying; the child's presses wait for it to land. */
  let busy = false;
  /** Bumped on every redraw, so timers of an older drawing do nothing. */
  let drawing = 0;

  let bear: SVGSVGElement = svgAsset("toys/teddy");
  let behind: SVGGElement = group("teddy-behind");
  let front: SVGGElement = group("teddy-front");
  let weatherLayer: SVGGElement = group("teddy-weather");
  let particles: SVGGElement | undefined;

  function setBusy(value: boolean): void {
    busy = value;
    scene.dataset.busy = String(value);
  }

  function group(name: string): SVGGElement {
    const g = document.createElementNS(SVG, "g");
    g.classList.add(name);
    return g;
  }

  function later(ms: number, then: () => void): void {
    const mine = drawing;
    const timer = setTimeout(() => {
      if (mine === drawing) then();
    }, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  }

  const slotBox = (slot: Slot): Box => {
    const s = SLOTS[slot];
    return {
      x: TEDDY.x + (s.x - s.size / 2) * K,
      y: TEDDY.y + (s.y - s.size / 2) * K,
      size: s.size * K,
    };
  };

  /** A thing to pick or wear, drawn in its box. */
  function thing(item: Item, box: Box, at: Side | "teddy"): SVGGElement {
    const g = group("teddy-item");
    g.dataset.item = item.icon;
    g.dataset.at = at;
    const art = svgAsset(item.icon);
    g.append(art);
    place(g, box);
    return g;
  }

  function place(g: SVGGElement, box: Box): void {
    const art = g.firstElementChild as SVGSVGElement;
    art.setAttribute("x", String(box.x));
    art.setAttribute("y", String(box.y));
    art.setAttribute("width", String(box.size));
    art.setAttribute("height", String(box.size));
  }

  /** Moves a thing to a new box along a little arc. */
  function fly(g: SVGGElement, to: Box, from: Box): Animation {
    place(g, to);
    const lift: Box = {
      x: (from.x + to.x) / 2,
      y: Math.min(from.y, to.y) - 120,
      size: (from.size + to.size) / 2,
    };
    // Each frame draws the box `b` while the thing is placed at `to`.
    const as = (b: Box) => {
      const r = b.size / to.size;
      return `translate(${b.x - to.x * r}px, ${b.y - to.y * r}px) scale(${r})`;
    };
    g.style.transformBox = "view-box";
    g.style.transformOrigin = "0 0";
    return g.animate(
      [{ transform: as(from) }, { transform: as(lift) }, { transform: "translate(0, 0) scale(1)" }],
      { duration: FLY_MS, easing: "ease-in-out" },
    );
  }

  function mark(part: string, on: boolean): void {
    for (const el of bear.querySelectorAll<SVGElement>(`[data-part="${part}"]`)) {
      el.style.opacity = on ? "1" : "0";
    }
  }

  function raiseArm(up: boolean): void {
    const arm = bear.querySelector<SVGElement>('[data-part="arm-right"]');
    if (arm) arm.style.transform = up ? "rotate(-118deg)" : "";
  }

  function sleep(asleep: boolean): void {
    mark("eyes", !asleep);
    mark("eyes-closed", asleep);
    scene.querySelector(".teddy-zzz")?.classList.toggle("on", asleep);
  }

  /** The sky, the ground and what the weather brings. */
  function drawWeather(weather: Weather): void {
    weatherLayer.replaceChildren();
    scene.dataset.weather = weather;
    const rect = (cls: string, x: number, y: number, w: number, h: number) => {
      const r = document.createElementNS(SVG, "rect");
      r.classList.add(cls);
      for (const [k, v] of Object.entries({ x, y, width: w, height: h })) {
        r.setAttribute(k, String(v));
      }
      weatherLayer.append(r);
    };
    rect("teddy-ground", -3000, GROUND_Y - 20, 7200, 3000);
    const art = (name: string, x: number, y: number, size: number) => {
      const a = svgAsset(name);
      for (const [k, v] of Object.entries({ x, y, width: size, height: size })) {
        a.setAttribute(k, String(v));
      }
      weatherLayer.append(a);
      return a;
    };
    const blob = (cls: string, cx: number, cy: number, rx: number, ry: number) => {
      const e = document.createElementNS(SVG, "ellipse");
      e.classList.add(cls);
      for (const [k, v] of Object.entries({ cx, cy, rx, ry })) e.setAttribute(k, String(v));
      weatherLayer.append(e);
    };
    if (weather === "rain") {
      art("scenery/cloud", 120, -30, 230);
      art("scenery/cloud", 820, -50, 260);
      blob("teddy-puddle", 300, 620, 120, 22);
      blob("teddy-puddle", 920, 640, 150, 26);
    }
    if (weather === "snow") {
      art("scenery/cloud", 860, -40, 240);
    }
    if (weather === "sun") art("scenery/sun", 930, 10, 210);
    if (weather === "sleepy") {
      art("scenery/moon", 960, 10, 170);
      for (const [x, y] of [
        [120, 80],
        [300, 160],
        [760, 60],
        [880, 230],
        [560, 40],
        [210, 260],
      ] as const) {
        blob("teddy-star", x, y, 6, 6);
      }
    }
    if (weather === "hungry") blob("teddy-rug", 600, 572, 280, 34);
    if (weather === "muddy") blob("teddy-mud", 600, 575, 300, 42);
    particles = makeParticles(weather);
    if (particles) weatherLayer.append(particles);
  }

  /** Rain or snow: still, until something sets it falling. */
  function makeParticles(weather: Weather): SVGGElement | undefined {
    if (weather !== "rain" && weather !== "snow") return undefined;
    const g = group(`teddy-${weather}`);
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const count = weather === "rain" ? 70 : 55;
    for (let i = 0; i < count; i++) {
      const x = random() * 1300 - 50;
      const y = random() * (GROUND_Y - 30);
      if (weather === "rain") {
        const line = document.createElementNS(SVG, "path");
        line.setAttribute("d", `M${x} ${y} l-8 26`);
        g.append(line);
      } else {
        const flake = document.createElementNS(SVG, "circle");
        flake.setAttribute("cx", String(x));
        flake.setAttribute("cy", String(y));
        flake.setAttribute("r", String(5 + random() * 5));
        g.append(flake);
      }
    }
    return g;
  }

  function fall(): void {
    if (!particles) return;
    const rain = scene.dataset.weather === "rain";
    particles.animate(
      rain
        ? [{ transform: "translate(140px, -560px)" }, { transform: "translate(0, 0)" }]
        : [
            { transform: "translate(0, -560px)" },
            { transform: "translate(30px, -280px)" },
            { transform: "translate(0, 0)" },
          ],
      { duration: rain ? 800 : 3000, iterations: rain ? 3 : 1, easing: "linear" },
    );
  }

  /** Teddy's trouble: the weather acts and Teddy shows it. */
  function trouble(situation: Situation): void {
    const weather = situation.weather;
    if (situation.clip) effects.play({ clip: situation.clip });
    fall();
    const part = MARKS[weather];
    if (part) mark(part, true);
    if (weather === "snow") animate(bear, { move: "shake" });
    if (weather === "rain") later(900, () => animate(bear, { move: "shake" }));
    if (weather === "sun") animate(bear, { move: "wiggle" });
    if (weather === "hungry") {
      animate(bear, { part: "tummy", move: "swell" });
      animate(bear, { move: "shake" });
    }
    if (weather === "sleepy") {
      animate(bear, { part: "mouth-open", move: "open" });
      animate(bear, { part: "eyes", move: "blink" });
    }
    if (weather === "muddy") animate(bear, { move: "wiggle" });
  }

  /** Teddy has everything: the weather acts again, and he is fine. */
  function fixed(situation: Situation, quiet = false): void {
    const weather = situation.weather;
    const part = MARKS[weather];
    if (part) mark(part, false);
    mark("drips", false);
    if (weather === "sleepy") sleep(true);
    if (quiet) return;
    const sound = FIXED_SOUNDS[weather] ?? situation.clip;
    if (sound && weather !== "hungry") effects.play({ clip: sound });
    if (weather === "rain" || weather === "snow") fall();
    if (weather === "hungry") {
      animate(bear, { part: "mouth-open", move: "open" });
    }
    if (weather !== "sleepy") later(300, () => animate(bear, { move: "hop" }));
  }

  /** Draws the visit as it stands, with nothing moving. */
  function draw(): void {
    drawing += 1;
    setBusy(false);
    stage.querySelector(".teddy-ending")?.remove();
    if (!visit) return;
    const situation = visit.situation;
    weatherLayer = group("teddy-weather");
    behind = group("teddy-behind");
    front = group("teddy-front");
    bear = svgAsset("toys/teddy");
    bear.classList.add("teddy-bear");
    for (const [k, v] of Object.entries({
      x: TEDDY.x,
      y: TEDDY.y,
      width: TEDDY.size,
      height: TEDDY.size,
    })) {
      bear.setAttribute(k, String(v));
    }
    const zzz = document.createElementNS(SVG, "text");
    zzz.classList.add("teddy-zzz");
    zzz.setAttribute("x", String(TEDDY.x + 160 * K));
    zzz.setAttribute("y", String(TEDDY.y + 10 * K));
    zzz.textContent = "z Z";
    scene.replaceChildren(weatherLayer, behind, bear, front, zzz);
    drawWeather(situation.weather);

    // A later thing in the same place replaces the earlier one: the towel after the soap.
    const got = visit.got;
    got.forEach((need, i) => {
      if (!got.slice(i + 1).some((later) => later.slot === need.slot)) wear(need);
    });
    const part = MARKS[situation.weather];
    if (part) mark(part, !visit.done);
    if (situation.weather === "muddy" && visit.level === 3 && visit.got.length === 1) {
      mark("mud", false);
      mark("drips", true); // washed, and now wet
    }
    if (visit.done) fixed(situation, true);
    const choice = visit.choice;
    if (phase === "choose" && choice) {
      for (const side of ["left", "right"] as const) {
        front.append(thing(choice[side], HOME[side], side));
      }
    }
    scene.dataset.phase = phase;
    scene.dataset.level = String(visit.level);
    scene.dataset.right = visit.rightSide ?? ""; // for tests
    showPrompt();
  }

  /** Puts a thing on Teddy straight away. */
  function wear(need: Need): SVGGElement {
    const g = thing(need.item, slotBox(need.slot), "teddy");
    g.dataset.slot = need.slot;
    (need.slot === "behind" ? behind : front).append(g);
    if (need.slot === "above") raiseArm(true);
    return g;
  }

  function showPrompt(note?: Text): void {
    if (!visit) return;
    reportStatus();
    const chips: Text[] = [
      {
        en: `Level ${visit.level}: ${LEVELS[visit.level].en}`,
        nl: `Niveau ${visit.level}: ${LEVELS[visit.level].nl}`,
      },
    ];
    const last = visit.got.at(-1);
    if (phase === "choose") {
      chips.push({ en: "Left or right: pick", nl: "Links of rechts: kiezen" });
      prompt(note ?? visit.choice?.need.ask ?? { en: "" }, chips);
    } else if (phase === "why" && last) {
      chips.push({ en: "→ next", nl: "→ verder" });
      prompt(last.why, chips);
    } else {
      chips.push({ en: "→ next Teddy", nl: "→ volgende Teddy" });
      prompt(visit.situation.done, chips);
    }
  }

  /** The child's pick, or the adult's click on a thing. */
  function pick(side: Side): void {
    if (!visit || busy || phase !== "choose") return;
    const choice = visit.choice;
    if (!choice) return;
    const g = front.querySelector<SVGGElement>(`.teddy-item[data-at="${side}"]`);
    if (!g) return;
    const result = visit.pick(side);
    if (!result) return;
    setBusy(true);
    const need = result.need;
    const home = HOME[side];
    const target = slotBox(need.slot);
    // Only the pillow goes behind Teddy; a silly thing stays in front, to be seen.
    if (need.slot === "behind" && result.kind === "right") behind.append(g);
    if (need.slot === "above") raiseArm(true);
    g.dataset.at = "teddy";
    fly(g, target, home);

    if (result.kind === "wrong") {
      showPrompt(sillyText(result.item));
      const situation = visit.situation;
      later(FLY_MS, () => {
        audio.play({ clip: result.item.clip ?? "boing" });
        trouble(situation);
      });
      later(FLY_MS + STAY_MS, () => {
        if (need.slot === "above" && !visit?.got.some((n) => n.slot === "above")) raiseArm(false);
        front.append(g);
        g.dataset.at = side;
        fly(g, home, target);
      });
      later(2 * FLY_MS + STAY_MS, () => {
        setBusy(false);
      });
      return;
    }

    // Right: the other thing goes away, and Teddy is pleased.
    const other = front.querySelector<SVGGElement>(
      `.teddy-item[data-at="${side === "left" ? "right" : "left"}"]`,
    );
    const replaced = scene.querySelector<SVGGElement>(
      `.teddy-item[data-at="teddy"][data-slot="${need.slot}"]`,
    );
    g.dataset.slot = need.slot;
    for (const gone of [other, replaced]) {
      gone?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
    }
    phase = "why";
    showPrompt();
    scene.dataset.phase = phase;
    const situation = visit.situation;
    later(FLY_MS, () => {
      other?.remove();
      replaced?.remove();
      const sound = ON_SOUNDS[result.item.icon];
      if (result.done) {
        chime("tada");
        fixed(situation);
        if (sound) audio.play({ clip: sound });
      } else {
        chime("ding");
        if (sound) audio.play({ clip: sound });
        animate(bear, { move: "nod" });
        if (situation.weather === "muddy") {
          mark("mud", false);
          later(800, () => mark("drips", true));
        }
      }
      setBusy(false);
    });
  }

  /** Space: both things wiggle, as if to ask "which one?" */
  function hint(): void {
    if (busy || phase !== "choose") {
      if (phase !== "choose" && visit) animate(bear, { move: "hop" });
      return;
    }
    for (const g of front.querySelectorAll<SVGGElement>(".teddy-item:not([data-at='teddy'])")) {
      animate(g.firstElementChild as SVGSVGElement, { move: "wiggle" });
    }
  }

  function showTurn(): void {
    const situation = rounds.current;
    if (!situation) {
      showEnding();
      return;
    }
    visit = new Visit(situation, level);
    phase = "choose";
    draw();
    later(300, () => visit && trouble(visit.situation));
  }

  /** The previous Teddy, with everything on. */
  function showSolved(): void {
    const situation = rounds.current;
    if (!situation) return;
    visit = new Visit(situation, level);
    while (!visit.done) visit.pick(visit.rightSide ?? "left");
    phase = "done";
    draw();
  }

  /** The chosen level and the round, for the phone remote. */
  function reportStatus(): void {
    // A new level may only start with the next turn: say so until then.
    const later = visit !== undefined && visit.level !== level;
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
    visit = undefined;
    reportStatus();
    setBusy(false);
    scene.replaceChildren();
    scene.dataset.phase = "ending";
    delete scene.dataset.weather;
    const ending = document.createElement("div");
    ending.className = "teddy-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    ending.append(svgAsset("toys/teddy"), words);
    stage.append(ending);
    prompt({ en: "How did we help Teddy today?", nl: "Hoe hebben we Teddy geholpen?" }, [
      ...(rounds.canAddTurn ? [{ en: "→ one more", nl: "→ nog eentje" }] : []),
      { en: "Enter: play again", nl: "Enter: opnieuw" },
    ]);
    chime("tada");
    audio.play({
      say: {
        en: `All done! ${withName("Thank you", player.name)}`,
        nl: `Klaar! ${withName("Dank je wel", player.name)}`,
      },
    });
  }

  /** One step: give the right thing, then the next question, then the next Teddy. */
  function next(): void {
    if (!visit) {
      if (rounds.next()) showTurn();
      return;
    }
    if (phase === "choose") {
      if (busy) draw(); // finish a wrong pick at once
      const side = visit.rightSide;
      if (side) pick(side);
    } else if (phase === "why") {
      phase = visit.done ? "done" : "choose";
      if (phase === "choose") draw();
      else showPrompt();
      scene.dataset.phase = phase;
    } else if (rounds.next()) showTurn();
  }

  /** The exact reverse of `next`. */
  function back(): void {
    if (!visit) {
      if (rounds.current === undefined && rounds.back()) showSolved();
      return;
    }
    if (phase === "done") {
      phase = "why";
      draw();
    } else if (phase === "why") {
      visit.undo();
      phase = "choose";
      draw();
    } else if (visit.got.length > 0) {
      phase = "why";
      draw();
    } else if (rounds.back()) showSolved();
    else draw();
  }

  function skip(): void {
    if (rounds.next()) showTurn();
  }

  function skipBack(): void {
    if (visit && (visit.got.length > 0 || phase !== "choose")) showTurn();
    else if (rounds.back()) showTurn();
  }

  function setLevel(step: 1 | -1): void {
    const changed = changeLevel(level, step);
    if (changed === level) return;
    level = changed;
    reportStatus();
    // A new level starts with this Teddy only if nothing is on him yet.
    if (visit && visit.got.length === 0 && phase === "choose") showTurn();
  }

  scene.addEventListener(
    "click",
    (event) => {
      const g = (event.target as Element).closest<SVGGElement>(".teddy-item");
      const at = g?.dataset.at;
      if (at === "left" || at === "right") pick(at);
    },
    { signal },
  );

  input({
    onChild: (side) => {
      if (side === "middle") hint();
      else pick(side);
    },
    onAdult: (action) => {
      if (action === "next") next();
      if (action === "back") back();
      if (action === "skip") skip();
      if (action === "skip-back") skipBack();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") {
        if (!visit) {
          deck.deal(rounds.dealt);
          rounds = new Rounds(deck.upcoming(), TURNS);
          showTurn();
        } else if (phase === "choose" && !busy) trouble(visit.situation);
        else if (phase !== "choose") fixed(visit.situation);
      }
    },
  });

  audio.play({
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  });
  showTurn();
}
