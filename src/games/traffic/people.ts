/**
 * The grown-up and the child at the zebra crossing: drawn standing on a pavement, or
 * part way across, swinging their arms and legs the way they cross.
 */
import { svgAsset } from "../../lib/assets";
import type { People, Side } from "./sim/simulation";

const SVG = "http://www.w3.org/2000/svg";
/** Scene units per unit of the people's artwork. */
const SIZE = 0.66;

/** Where their feet are on each pavement, in scene units, and how big they look there. */
export const SPOTS: Record<Side, { x: number; y: number; scale: number }> = {
  near: { x: 665, y: 516, scale: 1 },
  far: { x: 735, y: 350, scale: 0.84 },
};

/** The two of them, side by side; the drawings face right, joints in artwork units. */
const FIGURES = [
  {
    asset: "people/grown-up",
    name: "grown-up",
    x: -26,
    y: 0,
    feet: 191,
    shoulder: "100px 66px",
    hip: "100px 118px",
  },
  {
    asset: "people/child",
    name: "child",
    x: 28,
    y: 6,
    feet: 190,
    shoulder: "100px 120px",
    hip: "100px 150px",
  },
];

export interface PeopleView {
  /** The group to put in the scene, in front of the road or behind it. */
  element: SVGGElement;
  /** Shows them where the simulation has them. */
  draw: (people: People) => void;
  /** Rain: the grown-up holds an umbrella over both. */
  umbrella: (on: boolean) => void;
}

export function createPeople(): PeopleView {
  const element = document.createElementNS(SVG, "g");
  element.classList.add("traffic-people");
  for (const figure of FIGURES) {
    const art = svgAsset(figure.asset);
    art.classList.add(`traffic-${figure.name}`);
    for (const [name, value] of Object.entries({
      x: figure.x - 100 * SIZE,
      y: figure.y - figure.feet * SIZE,
      width: 200 * SIZE,
      height: 200 * SIZE,
    })) {
      art.setAttribute(name, String(value));
    }
    for (const part of art.querySelectorAll<SVGElement>('[data-part^="arm-"]')) {
      part.style.transformOrigin = figure.shoulder;
    }
    for (const part of art.querySelectorAll<SVGElement>('[data-part^="leg-"]')) {
      part.style.transformOrigin = figure.hip;
    }
    if (figure.name === "grown-up") art.querySelector('[data-part="head"]')?.before(umbrella());
    // A group to bob up and down in step.
    const bob = document.createElementNS(SVG, "g");
    bob.classList.add("traffic-bob");
    bob.append(art);
    element.append(bob);
  }

  return {
    element,
    draw: (people) => {
      const from = SPOTS[people.side];
      const to = SPOTS[people.side === "near" ? "far" : "near"];
      const t = people.crossing ? people.progress : 0;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const scale = from.scale + (to.scale - from.scale) * t;
      // They face the way they go: right from the near side, left from the far one.
      const facing = people.side === "near" ? 1 : -1;
      element.setAttribute(
        "transform",
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(facing * scale).toFixed(3)} ${scale.toFixed(3)})`,
      );
      element.dataset.side = people.side;
      element.dataset.gait = people.gait;
      element.dataset.y = y.toFixed(0);
      element.toggleAttribute("data-moving", people.crossing);
      element.dataset.crossing = String(people.crossing);
    },
    umbrella: (on) => element.toggleAttribute("data-umbrella", on),
  };
}

/** The umbrella, held up in the grown-up's raised hand, wide enough for the child too. */
function umbrella(): SVGSVGElement {
  const art = svgAsset("props/umbrella");
  art.classList.add("traffic-umbrella");
  // Just the straight stick under the hand: the hook would hang over the face.
  for (const handle of art.querySelectorAll('[data-part="handle"] path')) {
    handle.setAttribute("d", "M100 96 V150");
  }
  // The raised hand, in the grown-up's artwork, is at about (118, 0).
  const scale = 1.3;
  for (const [name, value] of Object.entries({
    x: 118 - 100 * scale,
    y: 0 - 150 * scale,
    width: 200 * scale,
    height: 200 * scale,
  })) {
    art.setAttribute(name, String(value));
  }
  return art;
}
