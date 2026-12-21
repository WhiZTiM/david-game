/**
 * The sounds of fixing the car's wheel, made in the browser so no file is needed: a
 * "clunk" as the wheel goes on, the clicks of a ratchet turning the screw, and the
 * bang of the hammer.
 */
export type ToolSound = "clunk" | "ratchet" | "bang";

/** `context` is the game's audio context, so the menu's mute silences these too. */
export function createToolSounds(
  context: () => AudioContext,
  signal: AbortSignal,
): (sound: ToolSound) => void {
  return (sound) => {
    if (signal.aborted) return;
    const made = context();
    const now = made.currentTime + 0.02;
    if (sound === "clunk") thump(made, now, 220, 0.25);
    if (sound === "ratchet") {
      // Quick clicks, in two turns of the handle.
      for (let i = 0; i < 12; i++) click(made, now + i * 0.07 + (i >= 6 ? 0.25 : 0));
    }
    if (sound === "bang") {
      // In time with the hammer's two hits.
      for (const at of [0.33, 0.98]) {
        thump(made, now + at, 160, 0.35);
        ring(made, now + at);
      }
    }
  };
}

/** A short burst of noise, shaped by a filter, as a one-off source. */
function noise(context: AudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = context.createBuffer(
    1,
    Math.ceil(context.sampleRate * seconds),
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** One click of the ratchet: a tick of high noise. */
function click(context: AudioContext, at: number): void {
  const source = noise(context, 0.03);
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 3200;
  filter.Q.value = 4;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.5, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.025);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
}

/** A low, soft knock that drops in pitch. */
function thump(context: AudioContext, at: number, pitch: number, level: number): void {
  const tone = context.createOscillator();
  tone.frequency.setValueAtTime(pitch, at);
  tone.frequency.exponentialRampToValueAtTime(pitch / 3, at + 0.18);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
  tone.connect(gain).connect(context.destination);
  tone.start(at);
  tone.stop(at + 0.3);
}

/** The short metal ring of the hammer's head. */
function ring(context: AudioContext, at: number): void {
  const source = noise(context, 0.12);
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1900;
  filter.Q.value = 8;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.35, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
}
