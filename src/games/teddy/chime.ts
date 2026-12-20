/** A note: when it starts, in seconds from the chime's start, and its pitch in hertz. */
export interface Note {
  at: number;
  pitch: number;
}

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

/** A small "ding" for each right pick, and a rising "ta-da" once Teddy has everything. */
export const CHIMES = {
  ding: [
    { at: 0, pitch: G5 },
    { at: 0.12, pitch: C6 },
  ],
  tada: [
    { at: 0, pitch: C5 },
    { at: 0.13, pitch: E5 },
    { at: 0.26, pitch: G5 },
    { at: 0.39, pitch: C6 },
  ],
} satisfies Record<string, Note[]>;

export type Chime = keyof typeof CHIMES;

/**
 * Plays soft bell notes made on the spot, so no file is needed. The audio context is
 * made at the first chime, after a key press, and closed with the game.
 */
export function createChimes(signal: AbortSignal): (chime: Chime) => void {
  let context: AudioContext | undefined;
  signal.addEventListener("abort", () => void context?.close());
  return (chime) => {
    if (signal.aborted) return;
    context ??= new AudioContext();
    const now = context.currentTime + 0.02;
    for (const note of CHIMES[chime]) bell(context, note.pitch, now + note.at);
  };
}

/** A sine with a quieter octave above it, struck and fading like a small bell. */
function bell(context: AudioContext, pitch: number, at: number): void {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.18, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
  gain.connect(context.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2, 0.25],
  ] as const) {
    const tone = context.createOscillator();
    tone.frequency.value = pitch * ratio;
    const part = context.createGain();
    part.gain.value = level;
    tone.connect(part).connect(gain);
    tone.start(at);
    tone.stop(at + 1);
  }
}
