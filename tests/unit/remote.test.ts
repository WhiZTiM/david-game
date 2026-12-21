import { describe, expect, it } from "vitest";
import { Hub, type Peer } from "../../server/hub";
import { fileFor } from "../../server/static";
import { parseFromPhone, parseInput, type ScreenState } from "../../src/remote/protocol";
import { phoneAddress } from "../../src/remote/tv";

/** A connection that keeps what it was sent. */
function peer() {
  const sent: Record<string, unknown>[] = [];
  let closed = false;
  const self: Peer & { sent: typeof sent; closed: () => boolean; last: () => unknown } = {
    send: (text) => sent.push(JSON.parse(text)),
    close: () => {
      closed = true;
    },
    sent,
    closed: () => closed,
    last: () => sent.at(-1),
  };
  return self;
}

function setup() {
  let tokens = 0;
  let codes = 0;
  let now = 0;
  const hub = new Hub({
    newCode: () => ["1234", "5678", "9012"][codes++] ?? "0000",
    newToken: () => `token-${++tokens}`,
    hosts: () => ["192.168.1.20"],
    now: () => now,
  });
  const join = (hello: object) => {
    const p = peer();
    const connection = hub.join(p);
    connection.receive(JSON.stringify(hello));
    return { ...p, ...connection, say: (m: object) => connection.receive(JSON.stringify(m)) };
  };
  return { hub, join, later: (ms: number) => (now += ms) };
}

const SCREEN = {
  games: [],
  controls: [],
  picks: [],
  options: [],
  started: true,
} as unknown as ScreenState;

describe("remote messages", () => {
  it("accepts what a phone may send, and nothing else", () => {
    expect(parseInput({ kind: "child", side: "left" })).toEqual({ kind: "child", side: "left" });
    expect(parseInput({ kind: "adult", action: "skip-back" })).toEqual({
      kind: "adult",
      action: "skip-back",
    });
    expect(parseInput({ kind: "go", game: "bunny" })).toEqual({ kind: "go", game: "bunny" });
    expect(parseInput({ kind: "go" })).toEqual({ kind: "go" });
    expect(parseInput({ kind: "pick", index: 2 })).toEqual({ kind: "pick", index: 2 });
    expect(parseInput({ kind: "option", id: "room", value: "garden" })).toEqual({
      kind: "option",
      id: "room",
      value: "garden",
    });
    for (const bad of [
      { kind: "child", side: "up" },
      { kind: "adult", action: "explode" },
      { kind: "go", game: "../../etc" },
      { kind: "pick", index: -1 },
      { kind: "pick", index: 1.5 },
      { kind: "option", id: "room", value: { nested: true } },
      { kind: "nope" },
      null,
      "child",
    ]) {
      expect(parseInput(bad), JSON.stringify(bad)).toBeUndefined();
    }
  });

  it("keeps only the settings it knows, of the right types", () => {
    expect(
      parseInput({
        kind: "settings",
        settings: { language: "nl", muted: true, voice: "yes", evil: 1, name: "x".repeat(99) },
      }),
    ).toEqual({
      kind: "settings",
      settings: { language: "nl", muted: true, name: "x".repeat(30) },
    });
  });

  it("reads a pairing code of four digits only", () => {
    expect(parseFromPhone('{"type":"pair","code":"0042"}')).toEqual({ type: "pair", code: "0042" });
    expect(parseFromPhone('{"type":"pair","code":"42"}')).toBeUndefined();
    expect(parseFromPhone("not json")).toBeUndefined();
  });
});

describe("the hub", () => {
  it("shows the TV its code, and pairs a phone that knows it", () => {
    const { join } = setup();
    const tv = join({ type: "tv" });
    expect(tv.last()).toEqual({ type: "code", code: "1234", hosts: ["192.168.1.20"], phones: 0 });

    const phone = join({ type: "phone" });
    expect(phone.last()).toEqual({ type: "unpaired", reason: "new" });
    phone.say({ type: "pair", code: "1234" });
    expect(phone.sent).toContainEqual({ type: "paired", token: "token-1" });
    expect(tv.last()).toMatchObject({ type: "code", phones: 1 });

    tv.say({ type: "state", state: SCREEN });
    expect(phone.last()).toEqual({ type: "screen", state: SCREEN });

    phone.say({ type: "input", input: { kind: "child", side: "right" } });
    expect(tv.last()).toEqual({ type: "input", input: { kind: "child", side: "right" } });
  });

  it("ignores input from a phone that has not paired", () => {
    const { join } = setup();
    const tv = join({ type: "tv" });
    const stranger = join({ type: "phone", token: "made-up" });
    stranger.say({ type: "input", input: { kind: "adult", action: "next" } });
    expect(tv.sent.filter((m) => m.type === "input")).toEqual([]);
    expect(stranger.last()).toEqual({ type: "unpaired", reason: "new" });
  });

  it("lets a paired phone come back with its token, until the code changes", () => {
    const { join } = setup();
    const tv = join({ type: "tv" });
    const phone = join({ type: "phone" });
    phone.say({ type: "pair", code: "1234" });
    phone.leave();

    const again = join({ type: "phone", token: "token-1" });
    expect(again.sent[0]).toEqual({ type: "paired", token: "token-1" });

    tv.say({ type: "new-code" });
    expect(again.last()).toEqual({ type: "unpaired", reason: "code-changed" });
    expect(tv.last()).toMatchObject({ type: "code", code: "5678", phones: 0 });
    const old = join({ type: "phone", token: "token-1" });
    expect(old.last()).toEqual({ type: "unpaired", reason: "new" });
  });

  it("pauses pairing after too many wrong codes", () => {
    const { join, later } = setup();
    join({ type: "tv" });
    const guesser = join({ type: "phone" });
    for (let i = 0; i < 10; i++) guesser.say({ type: "pair", code: String(i).padStart(4, "0") });
    guesser.say({ type: "pair", code: "1234" });
    expect(guesser.last()).toEqual({ type: "unpaired", reason: "too-many-tries" });
    later(61_000);
    guesser.say({ type: "pair", code: "1234" });
    expect(guesser.sent).toContainEqual({ type: "paired", token: "token-1" });
  });

  it("has one TV: a new one takes over, and phones lose the screen when it leaves", () => {
    const { join } = setup();
    const first = join({ type: "tv" });
    const phone = join({ type: "phone" });
    phone.say({ type: "pair", code: "1234" });
    const second = join({ type: "tv" });
    expect(first.last()).toEqual({ type: "replaced" });
    expect(first.closed()).toBe(true);
    // The old TV's messages no longer count.
    first.say({ type: "state", state: SCREEN });
    expect(phone.sent.filter((m) => m.type === "screen" && m.state)).toEqual([]);

    second.say({ type: "state", state: SCREEN });
    expect(phone.last()).toEqual({ type: "screen", state: SCREEN });
    second.leave();
    expect(phone.last()).toEqual({ type: "screen", state: null });
  });

  it("closes a connection that does not say who it is", () => {
    const { hub } = setup();
    const p = peer();
    hub.join(p).receive('{"type":"hello"}');
    expect(p.closed()).toBe(true);
  });
});

describe("serving files", () => {
  const root = "/srv/games/dist";
  it("finds files inside the built site", () => {
    expect(fileFor(root, "/")).toBe("/srv/games/dist/index.html");
    expect(fileFor(root, "/assets/app-1234.js?v=1")).toBe("/srv/games/dist/assets/app-1234.js");
  });

  it("never leaves it", () => {
    for (const path of ["/../secret", "/%2e%2e/secret", "/assets/../../x", "/a%00b", "/%E0%A4%A"]) {
      expect(fileFor(root, path), path).toBeUndefined();
    }
  });
});

describe("the phone's address", () => {
  it("is the TV's own address, unless the TV is on this machine's localhost", () => {
    expect(phoneAddress(["192.168.1.20"], new URL("http://pi.local:5190/#/tv"))).toBe(
      "http://pi.local:5190",
    );
    expect(phoneAddress(["192.168.1.20"], new URL("http://localhost:5180/#/tv"))).toBe(
      "http://192.168.1.20:5180",
    );
    expect(phoneAddress([], new URL("http://localhost:5190/"))).toBe("http://localhost:5190");
    expect(phoneAddress(["10.0.0.2"], new URL("https://games.home/#/tv"))).toBe(
      "https://games.home",
    );
  });
});
