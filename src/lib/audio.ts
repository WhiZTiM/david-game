import type { Player } from "./player";
import { SETTINGS_CHANGED } from "./prompt";
import { type Language, localize, type Text } from "./text";

/** Every clip under src/assets/audio, keyed by file name, e.g. "cow". */
const clips = new Map(
  Object.entries(
    import.meta.glob<string>("../assets/audio/*.m4a", {
      query: "?url",
      import: "default",
      eager: true,
    }),
  ).map(([path, url]) => [path.replace("../assets/audio/", "").replace(".m4a", ""), url]),
);

// Voices load in the background; asking early has them ready for the first words.
window.speechSynthesis.getVoices();

/** A clip, at `volume` from 0 to 1 (default 1), or words to say. */
export type Step = { clip: string; volume?: number } | { say: Text };

export interface Channel {
  /** Plays the steps in order, replacing whatever was playing on this channel. */
  play: (...steps: Step[]) => void;
  readonly playing: boolean;
}

interface OwnChannel extends Channel {
  stop: () => void;
}

export interface GameAudio extends Channel {
  /**
   * A new channel that plays on top of the others, so a scene can layer sounds: a
   * siren keeps going while a horn honks. Each channel replaces only its own sound.
   */
  layer: () => Channel;
  /** A clip that repeats quietly under everything else, such as an engine idling. */
  loop: (clip: string) => Loop;
  /**
   * The Web Audio context for sounds made in code, such as jet engines. Made at the first
   * call, which should follow a key press; muted with everything else; closed with the game.
   */
  context: () => AudioContext;
}

export interface Loop {
  /** From 0 to 1. At 0 the loop pauses; above 0 it plays. */
  volume: number;
}

/**
 * Reads the player's language and voice setting at each `play`, so changes made in the
 * settings popup apply straight away. With the voice off, only clips play. Muted, nothing
 * plays, and muting stops what is playing.
 */
export function createAudio(player: Player, signal: AbortSignal): GameAudio {
  const channels: OwnChannel[] = [];
  const loops: ((muted: boolean) => void)[] = [];
  let context: AudioContext | undefined;
  const channel = () => {
    const made = createChannel(player, signal);
    channels.push(made);
    return made;
  };
  const main = channel();

  window.addEventListener(
    SETTINGS_CHANGED,
    () => {
      if (player.muted) for (const each of channels) each.stop();
      for (const mute of loops) mute(player.muted);
      if (context?.state === "running" && player.muted) void context.suspend();
      if (context?.state === "suspended" && !player.muted) void context.resume();
    },
    { signal },
  );
  signal.addEventListener("abort", () => void context?.close());

  return {
    play: main.play,
    get playing() {
      return main.playing;
    },
    layer: channel,
    loop: (clip) => {
      const { loop, mute } = createLoop(clip, player, signal);
      loops.push(mute);
      return loop;
    },
    context: () => {
      context ??= new AudioContext();
      // Browsers start it suspended until a key press; muted, it stays quiet.
      if (context.state === "suspended" && !player.muted) void context.resume();
      if (context.state === "running" && player.muted) void context.suspend();
      return context;
    },
  };
}

function createLoop(
  name: string,
  player: Player,
  signal: AbortSignal,
): { loop: Loop; mute: (muted: boolean) => void } {
  const url = clips.get(name);
  if (!url) console.warn(`No audio clip "${name}"`);
  const audio = url ? new Audio(url) : undefined;
  if (audio) {
    audio.loop = true;
    audio.muted = player.muted;
  }
  let level = 0;
  signal.addEventListener("abort", () => audio?.pause());
  const loop: Loop = {
    get volume() {
      return level;
    },
    set volume(value) {
      level = Math.min(1, Math.max(0, value));
      if (!audio || signal.aborted) return;
      audio.volume = level;
      if (level === 0) {
        if (!audio.paused) audio.pause();
      } else if (audio.paused) {
        // Blocked until the first click or key press; a later setting tries again.
        audio.play().catch(() => {});
      }
    },
  };
  return {
    loop,
    mute: (muted) => {
      if (audio) audio.muted = muted;
    },
  };
}

function createChannel(player: Player, signal: AbortSignal): OwnChannel {
  let current: AbortController | undefined;

  signal.addEventListener("abort", () => current?.abort());

  return {
    get playing() {
      return current !== undefined;
    },
    stop() {
      current?.abort();
      current = undefined;
    },
    play(...steps) {
      current?.abort();
      current = undefined;
      if (signal.aborted || player.muted) return;
      const { language, voice } = player;
      const audible = voice ? steps : steps.filter((step) => "clip" in step);
      if (audible.length === 0) return;
      const run = new AbortController();
      current = run;
      void (async () => {
        for (const step of audible) {
          if (run.signal.aborted) return;
          if ("clip" in step) await playClip(step.clip, step.volume ?? 1, run.signal);
          else await speak(step.say, language, run.signal);
        }
        if (current === run) current = undefined;
      })();
    },
  };
}

/** Never rejects: a missing or blocked sound must not stop the game. */
function playClip(name: string, volume: number, signal: AbortSignal): Promise<void> {
  const url = clips.get(name);
  if (!url) {
    console.warn(`No audio clip "${name}"`);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.volume = Math.min(1, Math.max(0, volume));
    audio.addEventListener("ended", () => resolve());
    audio.addEventListener("error", () => resolve());
    signal.addEventListener("abort", () => {
      audio.pause();
      resolve();
    });
    // Browsers block sound until the first click or key press.
    audio.play().catch(() => resolve());
  });
}

function speak(text: Text, language: Language, signal: AbortSignal): Promise<void> {
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  const hasDutch = voices.length === 0 || voices.some((voice) => voice.lang.startsWith("nl"));
  const local = localize(text, language === "nl" && !hasDutch ? "en" : language);

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(local.text);
    utterance.lang = local.language === "nl" ? "nl-NL" : "en-US";
    utterance.voice =
      voices.find((voice) => voice.lang.replace("_", "-") === utterance.lang && voice.default) ??
      voices.find((voice) => voice.lang.replace("_", "-") === utterance.lang) ??
      null;
    utterance.rate = 0.85;
    // Some browsers never report the end of speech, so don't wait forever.
    const timeout = setTimeout(resolve, 3000 + local.text.length * 120);
    const finish = () => {
      clearTimeout(timeout);
      resolve();
    };
    utterance.addEventListener("end", finish);
    utterance.addEventListener("error", finish);
    signal.addEventListener("abort", () => {
      synth.cancel();
      finish();
    });
    synth.speak(utterance);
  });
}
