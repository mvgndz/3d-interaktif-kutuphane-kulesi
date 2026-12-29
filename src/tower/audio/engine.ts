import { AUDIO, type EffectName } from "./config";
import { createGrain, scheduleEffect } from "./effects";

/** Kahverengi gürültü: enerjisi alçak frekanslarda toplanır, rüzgâr ve uğultunun hammaddesidir. */
function createNoise(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    // Döngünün başı ile sonu birbirine karışır; dikiş sesi duyulmaz.
    const seam = Math.floor(context.sampleRate * 0.4);
    for (let i = 0; i < seam; i += 1) {
      const t = i / seam;
      data[i] = data[i]! * t + data[length - seam + i]! * (1 - t);
    }
  }
  return buffer;
}

type Graph = {
  context: AudioContext;
  master: GainNode;
  glass: BiquadFilterNode;
  outdoor: GainNode;
  room: GainNode;
  whoosh: { filter: BiquadFilterNode; gain: GainNode };
  grain: AudioBuffer;
};

type Sway = { every: number; depth: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Sentezlenen ortam sesi; ses dosyası indirilmez. Dış katmanlar tek bir "cam" süzgecinden geçer:
 * kamera içeri girdikçe süzgeç kapanır, odanın kendi tonu yükselir. Bütün değerler config.ts dosyasındadır.
 * Yalnızca kullanıcı hareketiyle başlatılmalıdır.
 */
export class AmbienceEngine {
  private graph: Graph | null = null;
  private isOn = false;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;
  private indoor = 0;
  private sent = { indoor: -1, speed: -1 };

  private build(): Graph {
    const context = new AudioContext({ latencyHint: "playback" });
    const master = new GainNode(context, { gain: 0 });
    master.connect(new DynamicsCompressorNode(context, { threshold: AUDIO.master.limit })).connect(context.destination);

    const noise = createNoise(context, 9);
    const outdoor = new GainNode(context, { gain: 1 });
    const glass = new BiquadFilterNode(context, { type: "lowpass", frequency: AUDIO.glass.outsideFrequency, Q: 0.4 });
    outdoor.connect(glass).connect(master);

    const layer = (type: BiquadFilterType, { frequency, q, level }: { frequency: number; q: number; level: number }, rate: number, output: AudioNode) => {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: rate });
      const filter = new BiquadFilterNode(context, { type, frequency, Q: q });
      const gain = new GainNode(context, { gain: level });
      source.connect(filter).connect(gain).connect(output);
      source.start(0, Math.random() * 6);
      return { filter, gain };
    };
    const sway = (target: AudioParam, { every, depth }: Sway) => {
      const oscillator = new OscillatorNode(context, { frequency: 1 / every });
      oscillator.connect(new GainNode(context, { gain: depth })).connect(target);
      oscillator.start();
    };

    // Birbirine denk düşmeyen yavaş salınımlar esintiyi tekrarsız kılar.
    const wind = layer("bandpass", AUDIO.wind, 1, outdoor);
    sway(wind.filter.frequency, AUDIO.wind.sway.pitch);
    sway(wind.gain.gain, AUDIO.wind.sway.level);
    const whistle = layer("bandpass", AUDIO.whistle, 1.4, outdoor);
    sway(whistle.filter.frequency, AUDIO.whistle.sway.pitch);
    sway(whistle.gain.gain, AUDIO.whistle.sway.level);
    const city = layer("lowpass", AUDIO.city, 0.7, outdoor);
    sway(city.gain.gain, AUDIO.city.sway.level);

    const room = new GainNode(context, { gain: 0 });
    room.connect(master);
    layer("lowpass", AUDIO.room, 0.55, room);
    const hum = new OscillatorNode(context, { frequency: AUDIO.room.hum.frequency });
    hum.connect(new GainNode(context, { gain: AUDIO.room.hum.level })).connect(room);
    hum.start();

    const whoosh = layer("bandpass", { frequency: AUDIO.whoosh.lowFrequency, q: AUDIO.whoosh.q, level: 0 }, 1.25, outdoor);
    return { context, master, glass, outdoor, room, whoosh, grain: createGrain(context) };
  }

  async start() {
    clearTimeout(this.suspendTimer);
    this.graph ??= this.build();
    this.sent = { indoor: -1, speed: -1 };
    this.travel(this.indoor, 0);
    await this.graph.context.resume();
    this.isOn = true;
    this.fade(AUDIO.master.level, AUDIO.master.fadeIn);
  }

  stop() {
    if (!this.graph) return;
    this.isOn = false;
    this.fade(0, AUDIO.master.fadeOut);
    this.suspendTimer = setTimeout(() => void this.graph?.context.suspend(), AUDIO.master.fadeOut * 1000 + 200);
  }

  /** Her karede çağrılabilir. `indoor`: camın dışında 0, içinde 1. `speed`: kameranın hızı (m/sn). */
  travel(indoor: number, speed: number) {
    this.indoor = indoor;
    if (!this.graph) return;
    const { context, glass, outdoor, room, whoosh } = this.graph;
    const now = context.currentTime;
    if (Math.abs(indoor - this.sent.indoor) > 0.004) {
      this.sent.indoor = indoor;
      const { outsideFrequency, insideFrequency, insideLevel, follow } = AUDIO.glass;
      // Kulak frekansı oransal duyar; süzgeç doğrusal değil üstel kapanır.
      glass.frequency.setTargetAtTime(outsideFrequency * (insideFrequency / outsideFrequency) ** indoor, now, follow);
      outdoor.gain.setTargetAtTime(1 + (insideLevel - 1) * indoor, now, follow);
      room.gain.setTargetAtTime(indoor, now, follow * 2);
    }
    const { fromSpeed, fullSpeed, lowFrequency, highFrequency, level, follow } = AUDIO.whoosh;
    const rush = clamp01((speed - fromSpeed) / (fullSpeed - fromSpeed));
    if (Math.abs(rush - this.sent.speed) > 0.008) {
      this.sent.speed = rush;
      whoosh.filter.frequency.setTargetAtTime(lowFrequency * (highFrequency / lowFrequency) ** rush, now, follow);
      whoosh.gain.gain.setTargetAtTime(level * rush ** 1.3, now, follow);
    }
  }

  /** Kısa ses; ses kapalıyken hiçbir şey çalınmaz. */
  effect(name: EffectName) {
    if (this.graph && this.isOn) scheduleEffect(this.graph.context, this.graph.master, this.graph.grain, name, this.graph.context.currentTime + 0.01);
  }

  private fade(level: number, seconds: number) {
    if (!this.graph) return;
    const { context, master } = this.graph;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(level, context.currentTime, seconds / 3);
  }

  dispose() {
    clearTimeout(this.suspendTimer);
    void this.graph?.context.close();
    this.graph = null;
  }
}
