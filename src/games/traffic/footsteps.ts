/** Footsteps made in code: a short soft thump of noise, splashy when the road is wet. */
import type { Gait } from "./sim/simulation";

/** Seconds per stride, two steps, for each way of crossing. Matches the CSS animations. */
export const STRIDE: Record<Gait, number> = { walk: 0.9, run: 0.46, march: 1 };

const SOUND: Record<Gait, { level: number; pitch: number; length: number }> = {
  walk: { level: 0.35, pitch: 700, length: 0.08 },
  run: { level: 0.28, pitch: 900, length: 0.06 },
  march: { level: 0.55, pitch: 450, length: 0.11 },
};

/** Returns a function that plays one footstep, on the game's audio context. */
export function createFootsteps(
  context: () => AudioContext,
  signal: AbortSignal,
): (gait: Gait, wet: boolean) => void {
  let noise: AudioBuffer | undefined;
  return (gait, wet) => {
    if (signal.aborted) return;
    const made = context();
    noise ??= whiteNoise(made);
    const sound = SOUND[gait];
    const at = made.currentTime + 0.01;
    const length = wet ? sound.length * 2 : sound.length;
    const source = made.createBufferSource();
    source.buffer = noise;
    const filter = made.createBiquadFilter();
    filter.type = wet ? "bandpass" : "lowpass";
    filter.frequency.value = wet ? 1600 : sound.pitch;
    const gain = made.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(wet ? sound.level * 0.6 : sound.level, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    source.connect(filter).connect(gain).connect(made.destination);
    source.start(at, Math.random() * 0.5);
    source.stop(at + length + 0.05);
  };
}

function whiteNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
