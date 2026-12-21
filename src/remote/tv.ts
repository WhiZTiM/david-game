import { sendAdult, sendChild, sendPick } from "../lib/input";
import { connect, type Link } from "./link";
import type { RemoteInput, ToTv } from "./protocol";
import { onScreenChange, screenHooks, screenState, setScreen } from "./screen";

/** Remembered in this browser: it is the TV of a remote server. */
const MODE_KEY = "remote-tv";

export interface TvStatus {
  connected: boolean;
  code?: string;
  /** Where the phone opens the games, for example http://192.168.1.20:5190 */
  address?: string;
  phones: number;
  /** Another screen took over. */
  replaced: boolean;
}

let link: Link | undefined;
const status: TvStatus = { connected: false, phones: 0, replaced: false };
const watchers = new Set<(status: TvStatus) => void>();

export function isTv(): boolean {
  return localStorage.getItem(MODE_KEY) === "on";
}

export function tvStatus(): TvStatus {
  return { ...status };
}

/** Calls `watch` now and on every change, until `signal` aborts. */
export function watchTv(watch: (status: TvStatus) => void, signal: AbortSignal): void {
  watchers.add(watch);
  signal.addEventListener("abort", () => watchers.delete(watch));
  watch(tvStatus());
}

function changed(change: Partial<TvStatus>): void {
  Object.assign(status, change);
  for (const watch of watchers) watch(tvStatus());
}

/** Becomes the TV, connecting to the server, and stays one after a reload. */
export function startTv(): void {
  localStorage.setItem(MODE_KEY, "on");
  if (link) return;
  changed({ replaced: false });
  link = connect({
    hello: () => ({ type: "tv" }),
    onStatus: (connected) => {
      changed({ connected });
      if (connected) link?.send({ type: "state", state: screenState() });
    },
    onMessage: (message) => receive(message as ToTv),
  });
  onScreenChange((state) => link?.send({ type: "state", state }));
  // Browsers allow sound only after a real press here, so the phone needs to know.
  const start = () => setScreen({ started: true });
  window.addEventListener("pointerdown", start, { once: true });
  window.addEventListener("keydown", start, { once: true });
}

/** Stops being a TV: back to playing on this screen alone. */
export function stopTv(): void {
  localStorage.removeItem(MODE_KEY);
  link?.close();
  link = undefined;
  changed({ connected: false, code: undefined, phones: 0 });
}

/** A new code: every phone has to pair again. */
export function newCode(): void {
  link?.send({ type: "new-code" });
}

/** After another screen took over: take it back. */
export function reconnect(): void {
  link?.close();
  link = undefined;
  startTv();
}

/**
 * Where a phone finds these games: this screen's own address, unless it is only this
 * machine's name, such as localhost; then the server's address on the network, with this
 * screen's port, which in development is the dev server's.
 */
export function phoneAddress(hosts: string[], here: URL = new URL(location.href)): string {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(here.hostname);
  const host = local && hosts[0] ? hosts[0] : here.hostname;
  return `${here.protocol}//${host}${here.port ? `:${here.port}` : ""}`;
}

function receive(message: ToTv): void {
  if (message.type === "code") {
    changed({
      code: message.code,
      address: message.publicUrl ?? phoneAddress(message.hosts),
      phones: message.phones,
    });
  }
  if (message.type === "replaced") {
    link?.close();
    link = undefined;
    changed({ replaced: true, connected: false });
  }
  if (message.type === "input") act(message.input);
}

/** Does what the phone asked, the same way a key or click here would. */
export function act(input: RemoteInput): void {
  switch (input.kind) {
    case "child":
      sendChild(input.side);
      break;
    case "adult":
      sendAdult(input.action);
      break;
    case "go":
      location.hash = input.game ? `#/play/${input.game}` : "#/";
      break;
    case "pick":
      sendPick(input.index);
      break;
    case "option":
      screenHooks.setOption?.(input.id, input.value);
      break;
    case "settings":
      screenHooks.applySettings?.(input.settings);
      break;
  }
}
