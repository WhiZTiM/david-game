/** Every SVG under src/assets/svg, keyed "category/name", e.g. "animals/cow". */
const files = import.meta.glob<string>("../assets/svg/**/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

const svgs = new Map(
  Object.entries(files).map(([path, svg]) => [
    path.replace("../assets/svg/", "").replace(".svg", ""),
    svg,
  ]),
);

export function assetNames(): string[] {
  return [...svgs.keys()].sort();
}

/** Inline SVG element, so games can animate its `data-part` groups with CSS. */
export function svgAsset(name: string): SVGSVGElement {
  const source = svgs.get(name);
  if (!source) throw new Error(`Unknown asset "${name}". See #/gallery for the list.`);
  const svg = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
  return document.importNode(svg, true) as unknown as SVGSVGElement;
}
