import { svgAsset } from "../../lib/assets";
import { createChimes } from "../../lib/chime";
import { sideIndex } from "../../lib/input";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Rounds } from "../../lib/rounds";
import { type Text, withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  BUNNY,
  changeLevel,
  clueText,
  emptyText,
  type Friend,
  foundText,
  type Level,
  type Place,
  Search,
  type Spot,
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

function start({ stage, player, audio, input, signal }: GameContext): void {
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

  /** The wall and floor, with a picture on the wall unless the words need the space. */
  function room(picture = true): SVGGElement {
    const g = el("g", { class: "bunny-room" });
    el("rect", { class: "bunny-wall", x: -400, y: -100, width: 2000, height: FLOOR + 100 }, g);
    el("rect", { class: "bunny-floor", x: -400, y: FLOOR, width: 2000, height: 400 }, g);
    for (const y of [FLOOR + 34, FLOOR + 76]) {
      el("path", { class: "bunny-board", d: `M-400 ${y} H1600` }, g);
    }
    el("rect", { class: "bunny-skirting", x: -400, y: FLOOR - 16, width: 2000, height: 18 }, g);
    if (!picture) return g;
    // A picture on the wall, up high and out of the way.
    el("rect", { class: "bunny-frame", x: 540, y: 40, width: 120, height: 96, rx: 6 }, g);
    const flower = sized(svgAsset("scenery/flower"), 562, 50, 76);
    g.append(flower);
    return g;
  }

  // ---- A hiding place ----

  /** Who is in a place, as a picture in a group that can rise. */
  function occupant(spot: Spot, x: number, top: number, k: number): SVGGElement {
    const { hide } = spot.place;
    const size = hide.size * k;
    const icon = spot.who === "bunny" ? BUNNY : spot.who.icon;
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
    g.append(occupant(spot, x, top, k));
    const art = sized(svgAsset(spot.place.icon), x - size / 2, top, size);
    art.classList.add("bunny-thing");
    g.append(art);
    // An invisible box so a click anywhere on the place counts.
    el(
      "rect",
      { class: "bunny-hit", x: x - size / 2, y: top - 40, width: size, height: size + 40 },
      g,
    );
    return g;
  }

  /** The cover's parts and how they look at `amount` open, for each kind of opening. */
  function coverMoves(place: Place, closedness: number): [string, string, string][] {
    switch (place.opening) {
      case "flaps": {
        const turn = (1 - closedness) * 100;
        return [
          ["flap-left", "0% 100%", `rotate(${-turn}deg)`],
          ["flap-right", "100% 100%", `rotate(${turn}deg)`],
        ];
      }
      case "lift":
        return [["cover", "50% 0%", `scaleY(${closedness})`]];
      case "part":
        return [
          ["curtain-left", "0% 50%", `scaleX(${closedness})`],
          ["curtain-right", "100% 50%", `scaleX(${closedness})`],
        ];
      default:
        return [];
    }
  }

  /** Opens a place's cover part way (1 is closed, 0 wide open), animated or at once. */
  function setCover(g: SVGGElement, place: Place, closedness: number, ms = 0): void {
    const art = g.querySelector<SVGSVGElement>(".bunny-thing");
    if (!art) return;
    for (const [part, origin, transform] of coverMoves(place, closedness)) {
      for (const piece of art.querySelectorAll<SVGElement>(`[data-part="${part}"]`)) {
        piece.style.transformBox = "fill-box";
        piece.style.transformOrigin = origin;
        const from = piece.style.transform || "none";
        piece.style.transform = transform;
        if (ms)
          piece.animate([{ transform: from }, { transform }], {
            duration: ms,
            easing: "ease-in-out",
          });
      }
    }
  }

  /** Moves whoever is in a place up by `rise` of the place's units, animated or at once. */
  function setRise(g: SVGGElement, rise: number, ms = 0): void {
    const who = g.querySelector<SVGGElement>(".bunny-who");
    if (!who) return;
    const k = Number(g.dataset.k);
    const transform = `translateY(${-rise * k}px)`;
    const from = who.style.transform || "translateY(0px)";
    who.style.transform = transform;
    if (ms) {
      who.animate([{ transform: from }, { transform }], {
        duration: ms,
        easing: "cubic-bezier(0.3, 1.5, 0.6, 1)", // a little overshoot, like popping up
      });
    }
  }

  /** A place as it looks open, with whoever was in it showing. */
  function showOpen(g: SVGGElement, spot: Spot, ms = 0): void {
    g.dataset.open = "true";
    setCover(g, spot.place, spot.place.opening === "lift" ? 0.22 : 0.3, ms);
    if (spot.place.rise) later(ms ? ms * 0.4 : 0, () => setRise(g, spot.place.rise, ms));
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
    scene.replaceChildren(room(), ...places);
    current.spots.forEach((spot, i) => {
      const g = places[i] as SVGGElement;
      if (current.isOpen(i)) showOpen(g, spot);
      else if (i === current.bunny && current.level === 1) peek(g, spot);
    });
    scene.dataset.phase = phase;
    scene.dataset.level = String(current.level);
    const count = current.spots.length;
    scene.dataset.bunny =
      current.bunny === 0 ? "left" : current.bunny === count - 1 ? "right" : "middle";
    showPrompt();
  }

  /** At the easiest level, a bit of Bunny shows: ears, or feet. */
  function peek(g: SVGGElement, spot: Spot): void {
    if (spot.place.rise) setRise(g, spot.place.peek);
    else setCover(g, spot.place, spot.place.peek);
  }

  function showPrompt(note?: Text): void {
    if (!search) return;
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
    showOpen(g, spot, OPEN_MS);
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
    later(OPEN_MS * 0.6, () => {
      sounds.pop();
      chime("tada");
    });
    later(OPEN_MS + 150, () => {
      cheer(whoArt(g));
      setBusy(false);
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
      sounds.pop();
      cheer(whoArt(g));
      return;
    }
    const art = g.querySelector<SVGSVGElement>(".bunny-thing");
    if (art) animate(art, { move: "wiggle" });
    sounds.rustle();
    const bunnyArt = whoArt(g);
    if (bunnyArt && search.level === 1) {
      animate(bunnyArt, { part: "ear-left", move: "wiggle", origin: "60% 100%" });
      animate(bunnyArt, { part: "ear-right", move: "wiggle", origin: "40% 100%", mirror: true });
    }
  }

  function searchFor(turn: number): Search {
    let found = searches.get(turn);
    if (!found || found.level !== level) {
      const before = searches.get(turn - 1);
      const avoid = before?.spots[before.bunny]?.place.id;
      found = new Search(level, Math.random, avoid);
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

  function showEnding(): void {
    drawing += 1;
    search = undefined;
    setBusy(false);
    scene.dataset.phase = "ending";
    delete scene.dataset.bunny;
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
    scene.replaceChildren(room(false), crowd);
    later(200, () => cheer(hero));
    const ending = document.createElement("div");
    ending.className = "bunny-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    ending.append(words);
    stage.append(ending);
    prompt(
      friendsMet.length > 0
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
    // A new level starts at once, unless something is open already.
    if (search && phase === "seek" && search.emptied.length === 0) showTurn();
  }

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
