import type { Player } from "./player";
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

export type Step = { clip: string } | { say: Text };

export interface GameAudio {
  /** Plays the steps in order, replacing whatever was playing. */
  play: (...steps: Step[]) => void;
  readonly playing: boolean;
}

/**
 * Reads the player's language and voice setting at each `play`, so changes made in the
 * settings popup apply straight away. With the voice off, only clips play.
 */
export function createAudio(player: Player, signal: AbortSignal): GameAudio {
  let current: AbortController | undefined;

  signal.addEventListener("abort", () => current?.abort());

  return {
    get playing() {
      return current !== undefined;
    },
    play(...steps) {
      current?.abort();
      if (signal.aborted) return;
      const { language, voice } = player;
      const audible = voice ? steps : steps.filter((step) => "clip" in step);
      if (audible.length === 0) return;
      const run = new AbortController();
      current = run;
      void (async () => {
        for (const step of audible) {
          if (run.signal.aborted) return;
          if ("clip" in step) await playClip(step.clip, run.signal);
          else await speak(step.say, language, run.signal);
        }
        if (current === run) current = undefined;
      })();
    },
  };
}

/** Never rejects: a missing or blocked sound must not stop the game. */
function playClip(name: string, signal: AbortSignal): Promise<void> {
  const url = clips.get(name);
  if (!url) {
    console.warn(`No audio clip "${name}"`);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const audio = new Audio(url);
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
