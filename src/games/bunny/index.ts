import { svgAsset } from "../../lib/assets";
import { createChimes } from "../../lib/chime";
import { sideIndex } from "../../lib/input";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Deck, Rounds, roundText } from "../../lib/rounds";
import { localize, type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  type Backdrop,
  BUNNY,
  changeLevel,
  clueText,
  emptyText,
  type Friend,
  foundText,
  type Level,
  nextSearch,
  placeText,
  ROOMS,
  type RoomId,
  type Search,
  type Spot,
  soughtIcon,
  THING_SCALE,
  THINGS,
  TURNS,
} from "./content";
import { createSounds } from "./sounds";
import "./bunny.css";

export const bunny: Game = {
  id: "bunny",
  title: "Where's Bunny?",
  icon: "toys/bunny",
  audience: "toddler",
  menu: {
    controls: [
      ["← Back", "back"],
      ["Find Bunny →", "next"],
      ["⇤ Previous", "skip-back"],
      ["Next ⇥", "skip"],
      ["Easier", "easier"],
      ["Harder", "harder"],
      ["Help", "repeat"],
    ],
    keys: [
      ["Click a place", "Look there, where the child points or says"],
      ["Left or right letters", "The child's key: look in the place on that side"],
      ["Space", "The middle place of three; with two, Bunny wiggles"],
      ["→", "Shows where Bunny is, then the next hiding place"],
      ["←", "One step back"],
      ["Shift + →  ←", "Next or previous hiding place"],
      ["↑  ↓", "Harder or easier: Bunny peeks, one word, two words"],
      ["Enter", "Bunny's place wiggles, to help"],
    ],
  },
  start,
};

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 1200;
const HEIGHT = 700;
const FLOOR = 610;
const OPEN_MS = 500;

const LEVELS: Record<Level, Text> = {
  1: { en: "Bunny peeks", nl: "Konijntje kijkt" },
  2: { en: "In, under, behind", nl: "In, onder, achter" },
  3: { en: "Colours too", nl: "Ook kleuren" },
};

/** Where each place stands, by its middle, and how big it is. */
function spotsAt(count: number): { x: number; size: number }[] {
  return count === 3
    ? [
        { x: 215, size: 300 },
        { x: 600, size: 300 },
        { x: 985, size: 300 },
      ]
    : [
        { x: 340, size: 340 },
        { x: 860, size: 340 },
      ];
}

/** "seek": looking for Bunny. "found": Bunny is out. */
type Phase = "seek" | "found";

function start({ stage, player, audio, input, signal, choice, picks, status }: GameContext): void {
  const scene = document.createElementNS(SVG, "svg");
  scene.classList.add("bunny-scene");
  scene.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  scene.setAttribute("preserveAspectRatio", "xMidYMid meet");
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);
  const chime = createChimes(audio.context, signal);
  const sounds = createSounds(audio.context, signal);
  const effects = audio.layer();

  let level: Level = 1;
  /** The stage chosen in the menu, or every stage in turn. */
  let roomChoice: RoomId | "all" = "all";
  /** The lost things, each found once before any is lost again. */
  let things = new Deck(THINGS);
  /** Each turn's search, kept so going back shows the same places. */
  const searches = new Map<number, Search>();
  let rounds = new Rounds(
    Array.from({ length: 100 }, (_, i) => i),
    TURNS,
  );
  let search: Search | undefined;
  let phase: Phase = "seek";
  let busy = false;
  let drawing = 0;
  /** Friends found in this round, for the ending. */
  const met = new Set<string>();

  function setBusy(value: boolean): void {
    busy = value;
    scene.dataset.busy = String(value);
  }

  function later(ms: number, then: () => void): void {
    const mine = drawing;
    const timer = setTimeout(() => {
      if (mine === drawing) then();
    }, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  }

  function el<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string | number>,
    parent?: Element,
  ): SVGElementTagNameMap[K] {
    const made = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes)) made.setAttribute(k, String(v));
    parent?.append(made);
    return made;
  }

  function sized(svg: SVGSVGElement, x: number, y: number, size: number): SVGSVGElement {
    for (const [k, v] of Object.entries({ x, y, width: size, height: size })) {
      svg.setAttribute(k, String(v));
    }
    return svg;
  }

  // ---- The room ----

  /**
   * The room: its wall and floor, with something on the wall unless the words need the
   * space. The colours are in the CSS, by the scene's data-room.
   */
  function room(id: Backdrop, picture = true): SVGGElement {
    scene.dataset.room = id;
    const g = el("g", { class: "bunny-room" });
    el("rect", { class: "bunny-wall", x: -400, y: -100, width: 2000, height: FLOOR + 100 }, g);
    if (id === "bathroom" || id === "kitchen") {
      // Tiles: all over the bathroom, a band behind the kitchen worktop.
      const from = id === "bathroom" ? -100 : FLOOR - 300;
      for (let y = from; y < FLOOR; y += 60)
        el("path", { class: "bunny-tile", d: `M-400 ${y} H1600` }, g);
      for (let x = -400; x < 1600; x += 60) {
        el("path", { class: "bunny-tile", d: `M${x} ${Math.max(from, -100)} V${FLOOR}` }, g);
      }
    }
    el("rect", { class: "bunny-floor", x: -400, y: FLOOR, width: 2000, height: 400 }, g);
    if (id === "garden") {
      // Grass, and a fence along the back.
      for (let x = -390; x < 1600; x += 70) {
        el("rect", { class: "bunny-fence", x, y: FLOOR - 120, width: 46, height: 126, rx: 8 }, g);
      }
      el("rect", { class: "bunny-fence", x: -400, y: FLOOR - 92, width: 2000, height: 18 }, g);
    } else {
      for (const y of [FLOOR + 34, FLOOR + 76]) {
        el("path", { class: "bunny-board", d: `M-400 ${y} H1600` }, g);
      }
      el("rect", { class: "bunny-skirting", x: -400, y: FLOOR - 16, width: 2000, height: 18 }, g);
    }
    if (!picture) return g;
    // Something up high and out of the way, that says which room this is.
    if (id === "garden") {
      g.append(sized(svgAsset("scenery/sun"), 980, 20, 120));
      g.append(sized(svgAsset("scenery/cloud"), 300, 30, 130));
    } else if (id === "kitchen") {
      g.append(sized(svgAsset("props/clock"), 550, 30, 100));
    } else if (id === "bathroom") {
      el("ellipse", { class: "bunny-mirror", cx: 600, cy: 90, rx: 56, ry: 66 }, g);
    } else if (id === "hall") {
      // A lamp hanging from the ceiling.
      el("path", { class: "bunny-cord", d: "M600 -10 V40" }, g);
      el("path", { class: "bunny-lamp", d: "M556 92 Q560 40 600 40 Q640 40 644 92Z" }, g);
    } else {
      el("rect", { class: "bunny-frame", x: 540, y: 40, width: 120, height: 96, rx: 6 }, g);
      g.append(sized(svgAsset(id === "bedroom" ? "scenery/moon" : "scenery/flower"), 562, 50, 76));
    }
    return g;
  }

  // ---- A hiding place ----

  /** Who is in a place, as a picture in a group that can rise. */
  function occupant(spot: Spot, x: number, top: number, k: number): SVGGElement {
    const { hide } = spot.way;
    const lost = spot.who === "bunny" && search?.thing;
    const size = hide.size * k * (lost ? THING_SCALE : 1);
    const icon = spot.who === "bunny" ? (search ? soughtIcon(search) : BUNNY) : spot.who.icon;
    const g = el("g", { class: "bunny-who" });
    g.dataset.who = spot.who === "bunny" ? "bunny" : "friend";
    const art = sized(
      svgAsset(icon),
      x - 100 * k + hide.x * k - size / 2,
      top + hide.y * k - size,
      size,
    );
    g.append(art);
    return g;
  }

  function drawSpot(spot: Spot, index: number, count: number): SVGGElement {
    const { x, size } = spotsAt(count)[index] as { x: number; size: number };
    const k = size / 200;
    const top = FLOOR - 192 * k;
    const g = el("g", { class: "bunny-place" });
    g.dataset.index = String(index);
    g.dataset.place = spot.place.id;
    g.dataset.paint = spot.paint;
    g.dataset.k = String(k);
    g.dataset.x = String(x);
    g.dataset.way = spot.way.relation; // for tests
    if (spot.who === "bunny" && search?.thing) g.dataset.lost = "true";
    if (spot.place.id === "curtain") {
      // A window behind the curtain, so there is something to see when it opens.
      el(
        "rect",
        {
          class: "bunny-window",
          x: x - 66 * k,
          y: top + 34 * k,
          width: 132 * k,
          height: 112 * k,
          rx: 6,
        },
        g,
      );
      el(
        "path",
        {
          class: "bunny-window-bars",
          d: `M${x} ${top + 34 * k} V${top + 146 * k} M${x - 66 * k} ${top + 90 * k} H${x + 66 * k}`,
        },
        g,
      );
    }
    const inside = spot.place.inside;
    if (inside) {
      // The inside, seen through the open door, behind whoever is in it.
      const shape = el(
        "rect",
        {
          class: "bunny-inside",
          x: x + (inside.x - 100) * k,
          y: top + inside.y * k,
          width: inside.width * k,
          height: inside.height * k,
          rx: inside.round ? (inside.width * k) / 2 : 4,
        },
        g,
      );
      if (inside.lit) shape.classList.add("bunny-lit");
    }
    const who = occupant(spot, x, top, k);
    /** A point in the place's own 200 units. */
    const u = (px: number, py: number) => `${x + (px - 100) * k} ${top + py * k}`;
    const opening = spot.way.opening;
    // In a pocket or under a cushion: in front of the place, behind its cover.
    const front = opening === "pocket" || opening === "cushion";
    if (!front) g.append(who);
    if (spot.place.id === "stairs") {
      // A cupboard under the stairs, with a little door, hiding whoever is behind it.
      el(
        "path",
        {
          class: "bunny-understairs",
          "fill-rule": "evenodd",
          d: `M${u(44, 188)} L${u(158, 88)} L${u(186, 88)} L${u(186, 188)}Z M${u(120, 126)} L${u(176, 126)} L${u(176, 188)} L${u(120, 188)}Z`,
        },
        g,
      );
      const hatch = el("g", { class: "bunny-hatch" }, g);
      el(
        "rect",
        { x: x + 20 * k, y: top + 126 * k, width: 56 * k, height: 62 * k, rx: 3 * k },
        hatch,
      );
      el("circle", { class: "bunny-knob", cx: x + 66 * k, cy: top + 160 * k, r: 5 * k }, hatch);
    }
    if (opening === "swing") {
      // A hook on the wall, for the jacket to hang on.
      el("path", { class: "bunny-hook", d: `M${u(100, 14)} L${u(100, -6)} L${u(112, -6)}` }, g);
    }
    const art = sized(svgAsset(spot.place.icon), x - size / 2, top, size);
    art.classList.add("bunny-thing");
    if (opening === "swing") el("g", { class: "bunny-hang" }, g).append(art);
    else g.append(art);
    if (front) g.append(who);
    if (opening === "pocket") {
      el(
        "rect",
        {
          class: "bunny-pocket",
          x: x - 38 * k,
          y: top + 108 * k,
          width: 76 * k,
          height: 70 * k,
          rx: 12 * k,
        },
        g,
      );
    }
    if (opening === "cushion") {
      el(
        "rect",
        {
          class: "bunny-cushion",
          "data-part": "paint",
          x: x - 66 * k,
          y: top + 92 * k,
          width: 132 * k,
          height: 60 * k,
          rx: 22 * k,
        },
        g,
      );
    }
    if (spot.way.opening === "raise") {
      // Upside down over whoever is under it: a box with its flaps tucked in.
      for (const flap of art.querySelectorAll<SVGElement>('[data-part^="flap"]')) {
        flap.style.display = "none";
      }
    }
    if (spot.way.opening === "duvet") {
      // Tucked in: a duvet over whoever is in bed, in the bed's colour.
      el(
        "path",
        {
          class: "bunny-duvet",
          "data-part": "paint",
          d: `M${u(52, 114)} Q${u(46, 6)} ${u(118, 4)} Q${u(190, 6)} ${u(184, 114)}Z`,
        },
        g,
      );
      if (spot.who === "bunny") sleep(who, true);
    }
    // An invisible box so a click anywhere on the place counts.
    el(
      "rect",
      { class: "bunny-hit", x: x - size / 2, y: top - 40, width: size, height: size + 40 },
      g,
    );
    return g;
  }

  /** Sets a transform on an element, sliding there over `ms` if given. */
  function move(
    target: SVGElement,
    transform: string,
    origin: string,
    ms: number,
    easing = "ease-in-out",
  ): void {
    target.style.transformBox = "fill-box";
    target.style.transformOrigin = origin;
    const from = target.style.transform || "none";
    target.style.transform = transform;
    if (ms) target.animate([{ transform: from }, { transform }], { duration: ms, easing });
  }

  /**
   * Shows a place closed, with a bit of Bunny peeking out, or open with whoever was in it
   * showing. Each way to hide opens its own way.
   */
  function pose(g: SVGGElement, spot: Spot, state: "closed" | "peek" | "open", ms = 0): void {
    const way = spot.way;
    const k = Number(g.dataset.k);
    const art = g.querySelector<SVGSVGElement>(".bunny-thing");
    const who = g.querySelector<SVGGElement>(".bunny-who");
    if (!art || !who) return;
    const open = state === "open";
    const amount = (opened: number) => (open ? opened : state === "peek" ? way.peek : 0);
    /** How shut a cover is: 1 shut, the peek, or nearly folded away. */
    const shut = (opened: number) => (open ? opened : state === "peek" ? way.peek : 1);
    const parts = (name: string) => [...art.querySelectorAll<SVGElement>(`[data-part="${name}"]`)];
    g.dataset.open = String(open);

    let rise = 0;
    let side = 0;
    switch (way.opening) {
      case "flaps": {
        rise = amount(way.rise);
        const turn = open ? 100 : 0;
        for (const flap of parts("flap-left")) move(flap, `rotate(${-turn}deg)`, "0% 100%", ms);
        for (const flap of parts("flap-right")) move(flap, `rotate(${turn}deg)`, "100% 100%", ms);
        break;
      }
      case "none":
        rise = amount(way.rise);
        break;
      case "lid":
        rise = amount(way.rise);
        for (const lid of parts("lid")) move(lid, `rotate(${open ? -110 : 0}deg)`, "0% 100%", ms);
        break;
      case "bubbles":
        rise = amount(way.rise);
        for (const foam of [...parts("bubbles"), ...parts("heap")]) {
          move(foam, `scale(${open ? 0.55 : 1})`, "50% 100%", ms);
        }
        break;
      case "scatter":
        // The leaves blow down flat, and whoever was under them is there.
        for (const heap of parts("heap")) {
          move(heap, `scale(${open ? 1.3 : 1}, ${shut(0.2)})`, "50% 100%", ms);
        }
        break;
      case "toss": {
        // Pulled up and a little aside, like a blanket. Nested pictures only move: a turn
        // or a scale would pivot on the scene's corner.
        const t = open ? 1 : state === "peek" ? way.peek / 100 : 0;
        const outward = Number(g.dataset.x) > WIDTH / 2 + 10 ? 1 : -1;
        move(art, `translate(${outward * 36 * k * t}px, ${-132 * k * t}px)`, "50% 100%", ms);
        break;
      }
      case "lift":
        for (const cover of parts("cover")) move(cover, `scaleY(${shut(0.22)})`, "50% 0%", ms);
        break;
      case "part":
        for (const [name, origin] of [
          ["curtain-left", "0% 50%"],
          ["curtain-right", "100% 50%"],
        ] as const) {
          for (const half of parts(name)) move(half, `scaleX(${shut(0.3)})`, origin, ms);
        }
        break;
      case "doors":
        for (const [name, origin] of [
          ["door-left", "0% 50%"],
          ["door-right", "100% 50%"],
          ["door", "0% 50%"],
        ] as const) {
          for (const door of parts(name)) move(door, `scaleX(${shut(0.12)})`, origin, ms);
        }
        break;
      case "raise":
        move(art, `translateY(${-amount(124) * k}px)`, "50% 100%", ms);
        break;
      case "slide":
        side = amount(100);
        break;
      case "duvet": {
        const duvet = g.querySelector<SVGElement>(".bunny-duvet");
        if (duvet) move(duvet, `scaleY(${shut(0.2)})`, "50% 100%", ms);
        break;
      }
      case "hatch": {
        const hatch = g.querySelector<SVGElement>(".bunny-hatch");
        if (hatch) move(hatch, `scaleX(${shut(0.12)})`, "0% 50%", ms);
        break;
      }
      case "pocket":
        rise = amount(way.rise);
        break;
      case "cushion": {
        // Lifted up off the sofa, and tipped a little.
        const cushion = g.querySelector<SVGElement>(".bunny-cushion");
        const tip = open ? -8 : 0;
        if (cushion) {
          move(cushion, `translateY(${-amount(88) * k}px) rotate(${tip}deg)`, "50% 50%", ms);
        }
        break;
      }
      case "swing": {
        // The jacket swings aside on its hook, towards the middle; whoever was behind it
        // steps out the other way.
        const hang = g.querySelector<SVGElement>(".bunny-hang");
        const outward = Number(g.dataset.x) > WIDTH / 2 + 10 ? 1 : -1;
        if (hang) move(hang, `rotate(${outward * 40 * (1 - shut(0))}deg)`, "50% 0%", ms);
        side = open ? 80 : state === "peek" ? 24 : 0;
        break;
      }
    }
    // A lost thing is smaller than Bunny, so it comes up further to show as much.
    if (rise && g.dataset.lost) rise += way.hide.size * (1 - THING_SCALE);
    // Steps out towards the edge of the room, where there is space, and in front.
    const x = Number(g.dataset.x);
    const outward = x > WIDTH / 2 + 10 ? 1 : -1;
    // ...but no further than the edge of the room.
    const middle = x + (way.hide.x - 100) * k;
    const room = WIDTH / 2 - Math.abs(middle - WIDTH / 2) - way.hide.size * k * 0.5 - 16;
    const step = Math.min(side * k, Math.max(0, room));
    const shift = (state === "closed" ? 0 : (way.shift ?? 0)) * k;
    const delay = ms && rise ? ms * 0.4 : 0;
    later(delay, () =>
      move(
        who,
        `translate(${outward * step + shift}px, ${-rise * k}px)`,
        "50% 100%",
        ms,
        rise ? "cubic-bezier(0.3, 1.5, 0.6, 1)" : "ease-in-out",
      ),
    );
    if (open && (way.opening === "slide" || way.opening === "swing")) {
      const body = g.querySelector(".bunny-hang") ?? art;
      later(ms / 2, () => g.insertBefore(who, body.nextSibling));
    }
  }

  /** Bunny asleep, eyes shut, or awake again. */
  function sleep(who: SVGGElement, asleep: boolean): void {
    for (const [part, shown] of [
      ["eyes", !asleep],
      ["eyes-closed", asleep],
    ] as const) {
      for (const piece of who.querySelectorAll<SVGElement>(`[data-part="${part}"]`)) {
        piece.style.opacity = shown ? "1" : "0";
      }
    }
  }

  function whoArt(g: SVGGElement): SVGSVGElement | null {
    return g.querySelector<SVGSVGElement>(".bunny-who svg");
  }

  // ---- A turn ----

  function draw(): void {
    drawing += 1;
    setBusy(false);
    stage.querySelector(".bunny-ending")?.remove();
    if (!search) return;
    const current = search;
    const places = current.spots.map((spot, i) => drawSpot(spot, i, current.spots.length));
    scene.replaceChildren(room(current.room.backdrop), ...places);
    scene.dataset.stage = current.room.id;
    if (current.thing) scene.dataset.thing = current.thing.name.en;
    else delete scene.dataset.thing;
    current.spots.forEach((spot, i) => {
      const g = places[i] as SVGGElement;
      if (current.isOpen(i)) {
        pose(g, spot, "open");
        sleep(g.querySelector(".bunny-who") as SVGGElement, false);
      } else if (i === current.bunny && current.level === 1) pose(g, spot, "peek");
    });
    scene.dataset.phase = phase;
    scene.dataset.level = String(current.level);
    const count = current.spots.length;
    scene.dataset.bunny =
      current.bunny === 0 ? "left" : current.bunny === count - 1 ? "right" : "middle";
    showPrompt();
    showPicks();
  }

  /** The places, by name, for the phone remote's buttons, while there is one to look in. */
  function showPicks(): void {
    if (!search || phase !== "seek") {
      picks([]);
      return;
    }
    const withColour = search.level === 3;
    picks(search.spots.map((spot) => localize(placeText(spot, withColour), player.language).text));
  }

  function showPrompt(note?: Text): void {
    if (!search) return;
    reportStatus();
    const chips: Text[] = [
      {
        en: `Level ${search.level}: ${LEVELS[search.level].en}`,
        nl: `Niveau ${search.level}: ${LEVELS[search.level].nl}`,
      },
    ];
    if (phase === "seek") {
      chips.push({ en: "Click where he points", nl: "Klik waar hij wijst" });
      prompt(note ?? clueText(search), chips);
    } else {
      chips.push({ en: "→ hide again", nl: "→ nog een keer" });
      prompt(foundText(search), chips);
    }
  }

  function placeEl(index: number): SVGGElement | null {
    return scene.querySelector<SVGGElement>(`.bunny-place[data-index="${index}"]`);
  }

  /** Looks in a place: the child's key, or the adult's click. */
  function look(index: number): void {
    if (!search || busy || phase !== "seek") return;
    const g = placeEl(index);
    const spot = search.spots[index];
    if (!g || !spot) return;
    if (search.isOpen(index)) {
      // Already open: the friend says hello again.
      if (spot.who !== "bunny") greet(g, spot.who);
      return;
    }
    const result = search.pick(index);
    if (!result) return;
    setBusy(true);
    sounds.rustle();
    pose(g, spot, "open", OPEN_MS);
    const who = g.querySelector<SVGGElement>(".bunny-who");
    if (result.kind === "empty") {
      const friend = spot.who as Friend;
      met.add(friend.icon);
      showPrompt(emptyText(spot));
      later(OPEN_MS, () => greet(g, friend));
      later(OPEN_MS + 200, () => setBusy(false));
      return;
    }
    phase = "found";
    scene.dataset.phase = phase;
    showPrompt();
    showPicks();
    const thing = search.thing;
    if (thing) met.add(thing.icon);
    later(OPEN_MS * 0.6, () => {
      if (thing) sounds.jingle();
      else sounds.pop();
      chime("tada");
    });
    // Asleep in bed: Bunny opens its eyes, then hops.
    const asleep = spot.way.opening === "duvet";
    later(OPEN_MS + 150, () => {
      if (asleep && who) sleep(who, false);
      later(asleep ? 350 : 0, () => {
        cheer(whoArt(g));
        setBusy(false);
      });
    });
  }

  function greet(g: SVGGElement, friend: Friend): void {
    const art = whoArt(g);
    effects.play({ clip: friend.clip });
    if (!art) return;
    animate(art, { move: "wiggle" });
    if (art.querySelector('[data-part="mouth-open"]')) {
      animate(art, { part: "mouth-open", move: "open" });
    }
  }

  /** Bunny is happy to be found. */
  function cheer(art: SVGSVGElement | null): void {
    if (!art) return;
    animate(art, { move: "hop" });
    animate(art, { part: "ear-left", move: "wiggle", origin: "60% 100%" });
    animate(art, { part: "ear-right", move: "wiggle", origin: "40% 100%", mirror: true });
  }

  /** Space with two places, or Enter: Bunny's place wiggles, and a peeking Bunny too. */
  function hint(): void {
    if (!search || busy) return;
    const g = placeEl(search.bunny);
    if (!g) return;
    if (phase === "found") {
      if (search.thing) sounds.jingle();
      else sounds.pop();
      cheer(whoArt(g));
      return;
    }
    const art = g.querySelector<SVGSVGElement>(".bunny-thing");
    if (art) animate(art, { move: "wiggle" });
    sounds.rustle();
    const bunnyArt = whoArt(g);
    if (bunnyArt && search.level === 1) {
      if (search.thing) animate(bunnyArt, { move: "wiggle" });
      animate(bunnyArt, { part: "ear-left", move: "wiggle", origin: "60% 100%" });
      animate(bunnyArt, { part: "ear-right", move: "wiggle", origin: "40% 100%", mirror: true });
    }
  }

  function searchFor(turn: number): Search {
    let found = searches.get(turn);
    if (!found || found.level !== level || (roomChoice !== "all" && found.room.id !== roomChoice)) {
      // The same lost thing again, if only the level changed.
      const keep = found?.thing;
      found = nextSearch(level, roomChoice, things, searches.get(turn - 1), Math.random, keep);
      searches.set(turn, found);
    }
    return found;
  }

  function showTurn(): void {
    const turn = rounds.current;
    if (turn === undefined) {
      showEnding();
      return;
    }
    search = searchFor(turn);
    search.close();
    phase = "seek";
    draw();
  }

  /** The previous search, with Bunny found. */
  function showSolved(): void {
    const turn = rounds.current;
    if (turn === undefined) return;
    search = searchFor(turn);
    search.close();
    search.pick(search.bunny);
    phase = "found";
    draw();
  }

  /** The chosen level and the round, for the phone remote. */
  function reportStatus(): void {
    // A new level may only start with the next turn: say so until then.
    const later = search !== undefined && search.level !== level;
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
    search = undefined;
    picks([]);
    reportStatus();
    setBusy(false);
    scene.dataset.phase = "ending";
    delete scene.dataset.bunny;
    delete scene.dataset.thing;
    const crowd = el("g", { class: "bunny-crowd" });
    const hero = sized(svgAsset(BUNNY), WIDTH / 2 - 150, FLOOR - 300, 300);
    crowd.append(hero);
    const friendsMet = [...met];
    friendsMet.forEach((icon, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const step = Math.floor(i / 2);
      const x = WIDTH / 2 + side * (250 + step * 150);
      const art = sized(svgAsset(icon), x - 70, FLOOR - 140, 140);
      crowd.append(art);
      later(500 + i * 220, () => animate(art, { move: "hop" }));
    });
    scene.replaceChildren(room((scene.dataset.room as Backdrop) ?? "living", false), crowd);
    later(200, () => cheer(hero));
    const ending = document.createElement("div");
    ending.className = "bunny-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    ending.append(words);
    stage.append(ending);
    const thingsFound = friendsMet.some((icon) => THINGS.some((t) => t.icon === icon));
    prompt(
      thingsFound
        ? { en: "What did we find today?", nl: "Wat hebben we vandaag gevonden?" }
        : friendsMet.length > 0
          ? { en: "Who did we find with Bunny?", nl: "Wie vonden we bij Konijntje?" }
          : { en: "Where did Bunny hide today?", nl: "Waar verstopte Konijntje zich vandaag?" },
      [
        ...(rounds.canAddTurn ? [{ en: "→ one more", nl: "→ nog eentje" }] : []),
        { en: "Enter: play again", nl: "Enter: opnieuw" },
      ],
    );
    chime("tada");
    audio.play({
      say: {
        en: `All done! ${withName("Thank you for finding me", player.name)}`,
        nl: `Klaar! ${withName("Dank je wel", player.name)}`,
      },
    });
  }

  /** One step: show where Bunny is, then hide again somewhere new. */
  function next(): void {
    if (!search) {
      if (rounds.next()) showTurn();
      return;
    }
    if (phase === "seek") {
      if (busy) draw(); // finish an opening at once
      look(search.bunny);
    } else if (rounds.next()) showTurn();
  }

  /** The reverse of `next`. */
  function back(): void {
    if (!search) {
      if (rounds.current === undefined && rounds.back()) showSolved();
      return;
    }
    if (phase === "found") {
      search.unfind();
      phase = "seek";
      draw();
    } else if (search.emptied.length > 0) {
      search.close();
      draw();
    } else if (rounds.back()) showSolved();
    else draw();
  }

  function skip(): void {
    if (rounds.next()) showTurn();
  }

  function skipBack(): void {
    if (search && (phase === "found" || search.emptied.length > 0)) showTurn();
    else if (rounds.back()) showTurn();
  }

  function setLevel(step: 1 | -1): void {
    const changed = changeLevel(level, step);
    if (changed === level) return;
    level = changed;
    reportStatus();
    // A new level starts at once, unless something is open already.
    if (search && phase === "seek" && search.emptied.length === 0) showTurn();
  }

  // The adult's choice of room.
  choice({
    id: "room",
    section: "Room",
    label: "Where Bunny hides",
    value: "all",
    choices: [
      ["all", "Every room, in turn"],
      ...ROOMS.map((r): [string, string] => [r.id, r.label]),
    ],
    onChange: (value) => {
      roomChoice = value as RoomId | "all";
      // The new room shows at once, unless something is open already.
      if (search && phase === "seek" && search.emptied.length === 0) showTurn();
    },
  });

  scene.addEventListener(
    "click",
    (event) => {
      const g = (event.target as Element).closest<SVGGElement>(".bunny-place");
      if (g) look(Number(g.dataset.index));
    },
    { signal },
  );

  input({
    onChild: (side) => {
      const index = sideIndex(side, search?.spots.length ?? 0);
      if (index === undefined) hint();
      else look(index);
    },
    onPick: look,
    onAdult: (action) => {
      if (action === "next") next();
      if (action === "back") back();
      if (action === "skip") skip();
      if (action === "skip-back") skipBack();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") {
        if (search) hint();
        else {
          met.clear();
          searches.clear();
          things = new Deck(THINGS);
          rounds = new Rounds(
            Array.from({ length: 100 }, (_, i) => i),
            TURNS,
          );
          showTurn();
        }
      }
    },
  });

  audio.play({
    say: {
      en: withName("Hello", player.name),
      nl: withName("Hallo", player.name),
    },
  });
  showTurn();
}
