import { AUDIO, type EffectName } from "./config";

type Hit = { at: number; attack: number; decay: number; level: number; frequency: number } & ({ kind: "tone" } | { kind: "noise"; type: BiquadFilterType; q: number });

/** Beyaz gürültü: kâğıt, taş ve ahşap vuruşlarının hammaddesi. */
export function createGrain(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Sesi `when` anına kurar. Çevrimdışı bağlamda da çalışır; düzeyler böyle ölçülür. */
export function scheduleEffect(context: BaseAudioContext, output: AudioNode, grain: AudioBuffer, name: EffectName, when: number) {
  const { hits, spread } = AUDIO.effects[name];
  const pitch = 1 + (Math.random() * 2 - 1) * spread;
  for (const hit of hits as readonly Hit[]) {
    const start = when + hit.at;
    const end = start + hit.attack + hit.decay * 3;
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(hit.level, start + hit.attack);
    gain.gain.setTargetAtTime(0, start + hit.attack, hit.decay / 2);
    gain.connect(output);
    if (hit.kind === "tone") {
      const source = new OscillatorNode(context, { frequency: hit.frequency * pitch });
      source.connect(gain);
      source.start(start);
      source.stop(end);
    } else {
      const source = new AudioBufferSourceNode(context, { buffer: grain, loop: true });
      source.connect(new BiquadFilterNode(context, { type: hit.type, frequency: hit.frequency * pitch, Q: hit.q })).connect(gain);
      source.start(start, Math.random() * 0.9);
      source.stop(end);
    }
  }
}
