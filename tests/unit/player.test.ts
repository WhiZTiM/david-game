import { expect, it } from "vitest";
import { parsePlayer, rename } from "../../src/lib/player";
import { localize, withName } from "../../src/lib/text";

it("starts fresh when nothing usable is saved", () => {
  const fresh = {
    name: "",
    recentNames: [],
    language: "en",
    voice: false,
    muted: false,
    hidePrompt: false,
  };
  for (const json of [null, "", "oops", "null", '{"name":4,"recentNames":"x"}']) {
    expect(parsePlayer(json)).toEqual(fresh);
  }
});

it("remembers recent names once, latest first", () => {
  let player = parsePlayer(null);
  for (const name of ["Sam", " Mia ", "Sam", ""]) player = rename(player, name);
  expect(player.recentNames).toEqual(["Sam", "Mia"]);
  expect(player.name).toBe("");
});

it("falls back to English when Dutch is missing", () => {
  expect(localize({ en: "cow", nl: "koe" }, "nl")).toEqual({ text: "koe", language: "nl" });
  expect(localize({ en: "cow" }, "nl")).toEqual({ text: "cow", language: "en" });
});

it("leaves the name out when there is none", () => {
  expect(withName("Hello", "Sam")).toBe("Hello, Sam!");
  expect(withName("Hello", "")).toBe("Hello!");
});
