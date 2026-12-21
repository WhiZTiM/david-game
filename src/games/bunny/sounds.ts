/**
 * Small sounds made on the spot: a rising "pop" when Bunny pops out, and a soft "shh" of
 * cloth or cardboard when a place opens.
 */
export function createSounds(
  context: () => AudioContext,
  signal: AbortSignal,
): { pop: () => void; rustle: () => void } {
  let noise: AudioBuffer | undefined;

  const pop = () => {
    if (signal.aborted) return;
    const made = context();
    const at = made.currentTime + 0.01;
    const tone = made.createOscillator();
    tone.type = "sine";
    tone.frequency.setValueAtTime(320, at);
    tone.frequency.exponentialRampToValueAtTime(1100, at + 0.12);
    const gain = made.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
    tone.connect(gain).connect(made.destination);
    tone.start(at);
    tone.stop(at + 0.22);
  };

  const rustle = () => {
    if (signal.aborted) return;
    const made = context();
    const at = made.currentTime + 0.01;
    if (!noise) {
      noise = made.createBuffer(1, Math.round(made.sampleRate * 0.5), made.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = made.createBufferSource();
    source.buffer = noise;
    const band = made.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(900, at);
    band.frequency.linearRampToValueAtTime(2600, at + 0.4);
    const gain = made.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.16, at + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.45);
    source.connect(band).connect(gain).connect(made.destination);
    source.start(at);
    source.stop(at + 0.5);
  };

  return { pop, rustle };
}
