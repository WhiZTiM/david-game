import type { OptionState, RemoteSettings, ScreenState } from "./protocol";

/**
 * What the screen shows, kept up to date by the shell, the prompt bar and the games, so
 * a phone remote can follow along. Standalone, nobody listens and it costs nothing.
 */
const state: ScreenState = {
  games: [],
  controls: [],
  picks: [],
  status: {},
  options: [],
  settings: { name: "", language: "en", voice: false, muted: false, hidePrompt: false },
  started: false,
};

let listener: ((state: ScreenState) => void) | undefined;
let queued = false;

export function setScreen(change: Partial<ScreenState>): void {
  Object.assign(state, change);
  // Many changes come at once, such as a new turn with its prompt: send them together.
  if (!listener || queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    listener?.(screenState());
  });
}

export function screenState(): ScreenState {
  return structuredClone(state);
}

export function onScreenChange(listen: (state: ScreenState) => void): void {
  listener = listen;
  listen(screenState());
}

/** Hooks into the running page, for what the phone asks for. Set by the shell. */
export const screenHooks: {
  setOption?: (id: string, value: boolean | string) => void;
  applySettings?: (settings: Partial<RemoteSettings>) => void;
} = {};

export type { OptionState };
