import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";

const files = globSync("src/assets/svg/**/*.svg");

it("finds assets", () => expect(files.length).toBeGreaterThan(0));

describe.each(files)("%s", (file) => {
  const svg = readFileSync(file, "utf8");

  it("follows the house format", () => {
    expect(file).toMatch(/svg\/[a-z-]+\/[a-z0-9-]+\.svg$/);
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/) ?? [];
    if (file.includes("/vehicles/")) {
      // Long or tall vehicles get a bigger canvas at the same scale, the road 34 units up.
      expect(Number(width)).toBeGreaterThanOrEqual(200);
      expect(Number(width)).toBeLessThanOrEqual(600);
      expect(Number(height)).toBeGreaterThanOrEqual(200);
      expect(Number(height)).toBeLessThanOrEqual(300);
    } else {
      expect([width, height]).toEqual(["200", "200"]);
    }
    expect(svg).toContain(`<title>${basename(file, ".svg").replaceAll("-", " ")}</title>`);
    expect(svg.length).toBeLessThan(8 * 1024);
  });

  it("is well formed: no tag repeats an attribute", () => {
    for (const [tag] of svg.matchAll(/<[a-z][^>]*>/gi)) {
      const names = [...tag.matchAll(/\s([a-z-]+)=/gi)].map((m) => m[1]);
      expect(names, tag).toEqual([...new Set(names)]);
    }
  });

  it("is safe to inline several times on one page", () => {
    expect(svg).not.toMatch(/<script|<style|<image|<foreignObject|\son\w+=|href=|\sid=/i);
  });
});
