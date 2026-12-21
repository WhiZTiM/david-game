/** How a footstep on the wooden bridge sounds: heavy and low, or tiny and high. */
export type Tread = "heavy" | "light" | "tiny" | "soft";

/** A step's pitch in hertz, how long it rings in seconds, and how loud it is (0 to 1). */
export const TREADS: Record<Tread, { pitch: number; ring: number; level: number }> = {
  heavy: { pitch: 95, ring: 0.28, level: 0.55 },
  light: { pitch: 240, ring: 0.12, level: 0.3 },
  tiny: { pitch: 700, ring: 0.05, level: 0.16 },
  soft: { pitch: 180, ring: 0.1, level: 0.14 },
};

/** A step played higher or lower, louder or softer, than its tread: 1 is as it is. */
export interface Accent {
  pitch?: number;
  level?: number;
  ring?: number;
}

/**
 * Plays a hollow "tok" on wooden planks, made on the spot: a falling tone for the knock
 * and a puff of filtered noise for the wood.
 */
export function createSteps(
  context: () => AudioContext,
  signal: AbortSignal,
): (tread: Tread, accent?: Accent) => void {
  let noise: AudioBuffer | undefined;
  return (tread, accent = {}) => {
    if (signal.aborted) return;
    const made = context();
    const pitch = TREADS[tread].pitch * (accent.pitch ?? 1);
    const ring = TREADS[tread].ring * (accent.ring ?? 1);
    const level = Math.min(0.8, TREADS[tread].level * (accent.level ?? 1));
    const at = made.currentTime + 0.01;

    const knock = made.createOscillator();
    knock.type = "triangle";
    knock.frequency.setValueAtTime(pitch * 1.6, at);
    knock.frequency.exponentialRampToValueAtTime(pitch, at + 0.04);
    const knockGain = made.createGain();
    knockGain.gain.setValueAtTime(level, at);
    knockGain.gain.exponentialRampToValueAtTime(0.001, at + ring);
    knock.connect(knockGain).connect(made.destination);
    knock.start(at);
    knock.stop(at + ring + 0.02);

    if (!noise) {
      noise = made.createBuffer(1, Math.round(made.sampleRate * 0.1), made.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const wood = made.createBufferSource();
    wood.buffer = noise;
    const band = made.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = pitch * 6;
    band.Q.value = 3;
    const woodGain = made.createGain();
    woodGain.gain.setValueAtTime(level * 0.8, at);
    woodGain.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
    wood.connect(band).connect(woodGain).connect(made.destination);
    wood.start(at);
  };
}
