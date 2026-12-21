/**
 * The sounds of fixing the bridge and of puddles, made on the spot like the footsteps:
 * a bang for the hammer, a ratchet for the screw, a click for the nut, and a plip.
 */
export type Noise = "bang" | "ratchet" | "click" | "plip";

/** How many clicks the screw's ratchet makes, and how far apart, in seconds. */
export const RATCHET = { clicks: 7, apart: 0.07 };

export function createNoises(
  context: () => AudioContext,
  signal: AbortSignal,
): (noise: Noise) => void {
  let hiss: AudioBuffer | undefined;
  const noiseBuffer = (made: AudioContext): AudioBuffer => {
    if (!hiss) {
      hiss = made.createBuffer(1, Math.round(made.sampleRate * 0.2), made.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return hiss;
  };

  /** A short tone that falls from `from` to `to` hertz. */
  function tone(
    made: AudioContext,
    at: number,
    type: OscillatorType,
    from: number,
    to: number,
    length: number,
    level: number,
  ): void {
    const osc = made.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    const gain = made.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(made.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** A burst of noise through a band filter. */
  function burst(
    made: AudioContext,
    at: number,
    centre: number,
    q: number,
    length: number,
    level: number,
  ): void {
    const source = made.createBufferSource();
    source.buffer = noiseBuffer(made);
    const band = made.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = centre;
    band.Q.value = q;
    const gain = made.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    source.connect(band).connect(gain).connect(made.destination);
    source.start(at);
    source.stop(at + length + 0.02);
  }

  return (noise) => {
    if (signal.aborted) return;
    const made = context();
    const at = made.currentTime + 0.01;
    switch (noise) {
      case "bang":
        // A low thump and a short metal ring.
        tone(made, at, "triangle", 180, 70, 0.25, 0.5);
        tone(made, at, "square", 1300, 1250, 0.12, 0.05);
        burst(made, at, 2400, 2, 0.08, 0.5);
        break;
      case "ratchet":
        for (let i = 0; i < RATCHET.clicks; i++) {
          burst(made, at + i * RATCHET.apart, 3200 + i * 120, 8, 0.03, 0.45);
        }
        break;
      case "click":
        tone(made, at, "square", 2200, 1600, 0.05, 0.12);
        burst(made, at, 4200, 6, 0.04, 0.4);
        break;
      case "plip":
        tone(made, at, "sine", 900, 320, 0.16, 0.2);
        burst(made, at, 1800, 1.5, 0.1, 0.18);
        break;
    }
  };
}
