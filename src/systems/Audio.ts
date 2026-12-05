import * as THREE from "three";

type Surface = "wet" | "tile" | "wood" | "concrete" | "metal" | "grass" | "carpet";

/**
 * Fully procedural audio: ambience, footsteps, doors, broadcast hiss and
 * localised sounds. No remote assets, and everything starts only after a user
 * gesture.
 */
export class AudioEngine {
  context: AudioContext | null = null;
  started = false;

  private master!: GainNode;
  private ambienceBus!: GainNode;
  private sfxBus!: GainNode;
  private dry!: GainNode;
  private wet!: GainNode;
  private compressor!: DynamicsCompressorNode;
  private convolver!: ConvolverNode;
  private noiseBuffer!: AudioBuffer;
  private rainSource?: AudioBufferSourceNode;
  private windSource?: AudioBufferSourceNode;
  private leavesSource?: AudioBufferSourceNode;
  private rainGain?: GainNode;
  private rainFilter?: BiquadFilterNode;
  private windGain?: GainNode;
  private windFilter?: BiquadFilterNode;
  private leavesGain?: GainNode;
  private humGain?: GainNode;
  private buzzGain?: GainNode;
  private tensionGain?: GainNode;
  private tensionOsc?: OscillatorNode;
  private volume = 0.7;
  private indoors = false;
  private heartbeatTimer: number | null = null;
  private heartbeatActive = false;
  private whisperTimer: number | null = null;
  private speechVoice: SpeechSynthesisVoice | null = null;
  private lastSpatialUpdate = 0;

  constructor() {}

  async start() {
    if (this.started) return;
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    this.context = new Ctx();
    const ctx = this.context;
    await ctx.resume();
    this.started = true;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 15;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.24;
    this.master.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = 1;
    this.ambienceBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    this.dry = ctx.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(this.sfxBus);

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.makeImpulse(2.8, 2.5);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.22;
    this.wet.connect(this.convolver);
    this.convolver.connect(this.sfxBus);

    this.noiseBuffer = this.makeNoise(4);
    this.createAmbience();
    this.loadVoices();
    this.startHeartbeat?.(false);
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) {
      this.master.gain.setTargetAtTime(this.volume, this.context!.currentTime, 0.08);
    }
  }

  setIndoor(indoor: boolean) {
    this.indoors = indoor;
    if (!this.context) return;
    const t = this.context.currentTime;
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(indoor ? 0.026 : 0.15, t, 1.3);
    if (this.rainFilter) this.rainFilter.frequency.setTargetAtTime(indoor ? 720 : 5800, t, 1.3);
    if (this.windGain) this.windGain.gain.setTargetAtTime(indoor ? 0.018 : 0.07, t, 1.8);
    if (this.windFilter) this.windFilter.frequency.setTargetAtTime(indoor ? 240 : 620, t, 1.5);
    if (this.leavesGain) this.leavesGain.gain.setTargetAtTime(indoor ? 0 : 0.022, t, 1.6);
    if (this.humGain) this.humGain.gain.setTargetAtTime(indoor ? 0.055 : 0.006, t, 1.5);
    if (this.buzzGain) this.buzzGain.gain.setTargetAtTime(indoor ? 0.017 : 0.0, t, 1.2);
    if (this.wet) this.wet.gain.setTargetAtTime(indoor ? 0.32 : 0.1, t, 1.5);
  }

  setTension(level: number) {
    if (!this.context || !this.tensionGain) return;
    this.tensionGain.gain.setTargetAtTime(Math.max(0, Math.min(0.12, level * 0.1)), this.context.currentTime, 1.4);
    if (this.tensionOsc) {
      this.tensionOsc.frequency.setTargetAtTime(35 + level * 16, this.context.currentTime, 2.2);
    }
  }

  updateListener(camera: THREE.Camera, dt: number) {
    if (!this.context) return;
    const listener = this.context.listener;
    const p = camera.position;
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const t = this.context.currentTime;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(p.x, t, 0.03);
      listener.positionY.setTargetAtTime(p.y, t, 0.03);
      listener.positionZ.setTargetAtTime(p.z, t, 0.03);
      listener.forwardX.setTargetAtTime(forward.x, t, 0.03);
      listener.forwardY.setTargetAtTime(forward.y, t, 0.03);
      listener.forwardZ.setTargetAtTime(forward.z, t, 0.03);
      listener.upX.setTargetAtTime(up.x, t, 0.03);
      listener.upY.setTargetAtTime(up.y, t, 0.03);
      listener.upZ.setTargetAtTime(up.z, t, 0.03);
    } else {
      listener.setPosition(p.x, p.y, p.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  private makeNoise(seconds: number) {
    const ctx = this.context!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.94 + white * 0.06;
        data[i] = white * 0.65 + last * 1.25;
      }
    }
    return buffer;
  }

  private makeImpulse(seconds: number, decay: number) {
    const ctx = this.context!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 44 ? 0 : 1);
      }
    }
    return impulse;
  }

  private createLoopSource(buffer: AudioBuffer) {
    const src = this.context!.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(0, Math.random() * 2);
    return src;
  }

  private createAmbience() {
    const ctx = this.context!;
    const t = ctx.currentTime;

    // rain
    this.rainSource = this.createLoopSource(this.noiseBuffer);
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "lowpass";
    rainFilter.frequency.value = 5600;
    rainFilter.Q.value = 0.4;
    this.rainFilter = rainFilter;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.15;
    this.rainGain = rainGain;
    this.rainSource.connect(rainFilter).connect(rainGain).connect(this.ambienceBus);

    // wind
    this.windSource = this.createLoopSource(this.noiseBuffer);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 580;
    windFilter.Q.value = 0.9;
    this.windFilter = windFilter;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.06;
    this.windGain = windGain;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.075;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.028;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windGain.gain);
    windLfo.start();
    this.windSource.connect(windFilter).connect(windGain).connect(this.ambienceBus);

    // leaves rustle
    this.leavesSource = this.createLoopSource(this.noiseBuffer);
    const leafFilter = ctx.createBiquadFilter();
    leafFilter.type = "bandpass";
    leafFilter.frequency.value = 2800;
    leafFilter.Q.value = 0.7;
    const leavesGain = ctx.createGain();
    leavesGain.gain.value = 0.02;
    this.leavesGain = leavesGain;
    const leafLfo = ctx.createOscillator();
    leafLfo.frequency.value = 0.23;
    const leafLfoGain = ctx.createGain();
    leafLfoGain.gain.value = 0.013;
    leafLfo.connect(leafLfoGain);
    leafLfoGain.connect(leavesGain.gain);
    leafLfo.start();
    this.leavesSource.connect(leafFilter).connect(leavesGain).connect(this.ambienceBus);

    // building hum + fluorescent buzz
    const humGain = ctx.createGain();
    humGain.gain.value = 0.005;
    this.humGain = humGain;
    const humOsc = ctx.createOscillator();
    humOsc.frequency.value = 50;
    const humOsc2 = ctx.createOscillator();
    humOsc2.frequency.value = 100.3;
    const hum2Gain = ctx.createGain();
    hum2Gain.gain.value = 0.35;
    humOsc.connect(humGain);
    humOsc2.connect(hum2Gain).connect(humGain);
    humOsc.start();
    humOsc2.start();
    humGain.connect(this.ambienceBus);

    const buzzGain = ctx.createGain();
    buzzGain.gain.value = 0;
    this.buzzGain = buzzGain;
    const buzzSource = this.createLoopSource(this.noiseBuffer);
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = "bandpass";
    buzzFilter.frequency.value = 240;
    buzzFilter.Q.value = 10;
    const buzzOsc = ctx.createOscillator();
    buzzOsc.frequency.value = 120;
    const buzzOscGain = ctx.createGain();
    buzzOscGain.gain.value = 0.12;
    buzzOsc.connect(buzzOscGain).connect(buzzGain);
    buzzSource.connect(buzzFilter).connect(buzzGain);
    buzzOsc.start();
    buzzGain.connect(this.ambienceBus);

    // low tension drone
    this.tensionGain = ctx.createGain();
    this.tensionGain.gain.value = 0;
    const tensionFilter = ctx.createBiquadFilter();
    tensionFilter.type = "lowpass";
    tensionFilter.frequency.value = 240;
    const tensionOsc = ctx.createOscillator();
    tensionOsc.type = "sawtooth";
    tensionOsc.frequency.value = 36;
    this.tensionOsc = tensionOsc;
    const tensionOsc2 = ctx.createOscillator();
    tensionOsc2.type = "sine";
    tensionOsc2.frequency.value = 55.3;
    const tension2Gain = ctx.createGain();
    tension2Gain.gain.value = 0.4;
    tensionOsc.connect(tensionFilter).connect(this.tensionGain);
    tensionOsc2.connect(tension2Gain).connect(tensionFilter);
    tensionOsc.start();
    tensionOsc2.start();
    this.tensionGain.connect(this.master);

    // fade in ambience
    this.ambienceBus.gain.setValueAtTime(0, t);
    this.ambienceBus.gain.linearRampToValueAtTime(1, t + 3.2);
  }

  private loadVoices() {
    if (!("speechSynthesis" in window)) return;
    const select = () => {
      const voices = speechSynthesis.getVoices();
      this.speechVoice =
        voices.find((v) => /zh[-_]CN|Chinese|Mandarin|Tingting|Meijia|Yu/i.test(`${v.lang} ${v.name}`)) ?? null;
    };
    select();
    speechSynthesis.onvoiceschanged = select;
  }

  private outputNode(position?: THREE.Vector3) {
    if (!position) {
      const g = this.context!.createGain();
      g.connect(this.dry);
      g.connect(this.wet);
      return g;
    }
    const panner = this.context!.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 1.4;
    panner.maxDistance = 25;
    panner.rolloffFactor = 1.4;
    if (panner.positionX) {
      panner.positionX.value = position.x;
      panner.positionY.value = position.y;
      panner.positionZ.value = position.z;
    } else {
      panner.setPosition(position.x, position.y, position.z);
    }
    panner.connect(this.dry);
    const send = this.context!.createGain();
    send.gain.value = 0.8;
    panner.connect(send).connect(this.wet);
    return panner;
  }

  playFootstep(surface: Surface, running: boolean) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const vol = (running ? 0.16 : 0.095) * (0.86 + Math.random() * 0.25);
    const settings: Record<string, { freq: number; q: number; type: BiquadFilterType; decay: number }> = {
      tile: { freq: 1450, q: 0.7, type: "bandpass", decay: 0.095 },
      wood: { freq: 420, q: 0.9, type: "lowpass", decay: 0.12 },
      concrete: { freq: 620, q: 0.65, type: "bandpass", decay: 0.12 },
      metal: { freq: 2100, q: 1.2, type: "bandpass", decay: 0.09 },
      wet: { freq: 900, q: 0.55, type: "bandpass", decay: 0.13 },
      grass: { freq: 1200, q: 0.5, type: "lowpass", decay: 0.1 },
      carpet: { freq: 280, q: 0.6, type: "lowpass", decay: 0.1 },
    };
    const s = settings[surface] ?? settings.tile;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = s.type;
    filter.frequency.value = s.freq * (0.8 + Math.random() * 0.35);
    filter.Q.value = s.q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + s.decay + 0.08);
    src.connect(filter).connect(gain).connect(this.outputNode());
    src.start(t, Math.random() * 0.4, 0.3);
    src.stop(t + 0.35);
    // low body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.frequency.setValueAtTime(90 + Math.random() * 20, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    oscGain.gain.setValueAtTime(vol * 0.45, t);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(oscGain).connect(this.outputNode());
    osc.start(t);
    osc.stop(t + 0.16);
    if (surface === "metal") {
      this.playMetalRing(t, vol * 0.22);
    }
  }

  private playMetalRing(t: number, vol: number) {
    const ctx = this.context!;
    for (const f of [1260, 1710, 2270]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f * (0.97 + Math.random() * 0.06);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(g).connect(this.outputNode());
      osc.start(t);
      osc.stop(t + 0.4);
    }
  }

  playFlashlight(on: boolean) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 2400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(filter).connect(gain).connect(this.outputNode());
    src.start(t, 0, 0.1);
    src.stop(t + 0.09);
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.frequency.value = on ? 1320 : 980;
    og.gain.setValueAtTime(0.025, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(og).connect(this.outputNode());
    osc.start(t);
    osc.stop(t + 0.07);
  }

  playPickup() {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1750;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.06, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter).connect(gain).connect(this.outputNode());
    src.start(t, 0, 0.25);
    src.stop(t + 0.25);
  }

  playPaper() {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1900 + Math.random() * 1600;
      const gain = ctx.createGain();
      const dt = i * 0.05 + Math.random() * 0.035;
      gain.gain.setValueAtTime(0, t + dt);
      gain.gain.linearRampToValueAtTime(0.022 + Math.random() * 0.02, t + dt + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.12);
      src.connect(filter).connect(gain).connect(this.outputNode());
      src.start(t + dt, Math.random() * 1.2, 0.2);
      src.stop(t + dt + 0.22);
    }
  }

  playDoorLock(position?: THREE.Vector3) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const out = this.outputNode(position);
    for (let i = 0; i < 2; i++) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800 + i * 900;
      filter.Q.value = 3;
      const gain = ctx.createGain();
      const at = t + i * 0.11;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.075, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      src.connect(filter).connect(gain).connect(out);
      src.start(at, 0, 0.12);
      src.stop(at + 0.1);
    }
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.frequency.value = 170;
    og.gain.setValueAtTime(0.06, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(og).connect(out);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  playDoorCreak(position?: THREE.Vector3, long = true) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const out = this.outputNode(position);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + (long ? 1.1 : 0.5));
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(86, t);
    osc.frequency.linearRampToValueAtTime(64, t + (long ? 1.25 : 0.55));
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.032, t + 0.12);
    gain.gain.setValueAtTime(0.032, t + (long ? 0.72 : 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (long ? 1.45 : 0.65));
    osc.connect(filter).connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 1.5);
    // hinge noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const nf = ctx.createBiquadFilter();
    nf.type = "bandpass";
    nf.frequency.value = 1250;
    nf.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.012, t + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + (long ? 1.2 : 0.5));
    src.connect(nf).connect(ng).connect(out);
    src.start(t, 0, long ? 1.4 : 0.7);
    src.stop(t + 1.5);
  }

  playDistantFootsteps(position: THREE.Vector3, count = 4, interval = 0.56) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + 0.05;
    for (let i = 0; i < count; i++) {
      const t = start + i * interval;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 330 + Math.random() * 80;
      filter.Q.value = 1.3;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.06 + i * 0.02, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      src.connect(filter).connect(gain).connect(this.outputNode(position));
      src.start(t, Math.random() * 0.5, 0.25);
      src.stop(t + 0.22);
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.frequency.setValueAtTime(70, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.15);
      og.gain.setValueAtTime(0.025, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(og).connect(this.outputNode(position));
      osc.start(t);
      osc.stop(t + 0.17);
    }
  }

  playChairScrape(position: THREE.Vector3, volume = 1) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(880, t);
    filter.frequency.linearRampToValueAtTime(460, t + 0.55);
    filter.Q.value = 1.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.035 * volume, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(filter).connect(gain).connect(this.outputNode(position));
    src.start(t, 0.2, 0.8);
    src.stop(t + 0.82);
  }

  playStinger(intensity = 1) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(62 * intensity, t);
    boom.frequency.exponentialRampToValueAtTime(24, t + 1.2);
    boomGain.gain.setValueAtTime(0, t);
    boomGain.gain.linearRampToValueAtTime(0.28 * intensity, t + 0.02);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
    boom.connect(boomGain).connect(this.outputNode());
    boom.start(t);
    boom.stop(t + 2.2);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.55);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.055 * intensity, t + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    src.connect(filter).connect(gain).connect(this.outputNode());
    src.start(t, 0, 1.6);
    src.stop(t + 1.6);
  }

  playWhisper(position?: THREE.Vector3, panic = 0.6) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    for (let i = 0; i < 7; i++) {
      const at = t + i * (0.14 + Math.random() * 0.1);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f1 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f1.frequency.value = 480 + Math.random() * 900;
      f1.Q.value = 6;
      const f2 = ctx.createBiquadFilter();
      f2.type = "bandpass";
      f2.frequency.value = 1500 + Math.random() * 1200;
      f2.Q.value = 8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.012, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.1 + Math.random() * 0.12);
      src.connect(f1).connect(f2).connect(gain).connect(this.outputNode(position));
      src.start(at, Math.random() * 2, 0.3);
      src.stop(at + 0.25);
    }
    if (position) this.playStinger(0.22);
    this.setTension(panic);
  }

  playBroadcastChime() {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      const at = t + i * 0.14;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.04, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.5);
      osc.connect(gain).connect(this.outputNode());
      osc.start(at);
      osc.stop(at + 1.6);
    });
    // old PA static
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.018, t + 0.2);
    g.gain.setValueAtTime(0.018, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    src.connect(bp).connect(g).connect(this.outputNode());
    src.start(t, 0, 2.4);
    src.stop(t + 2.4);
  }

  speak(text: string, pitch = 0.72, rate = 0.82) {
    if (!("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (this.speechVoice) utterance.voice = this.speechVoice;
      utterance.lang = "zh-CN";
      utterance.pitch = pitch;
      utterance.rate = rate;
      utterance.volume = 0.5 * this.volume;
      speechSynthesis.speak(utterance);
    } catch {
      // captions carry the information if speech synthesis is unavailable
    }
  }

  playPhoneRing() {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 8; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = i % 2 ? 880 : 960;
        const at = t + ring * 1.3 + i * 0.055;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.012, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
        osc.connect(g).connect(this.outputNode());
        osc.start(at);
        osc.stop(at + 0.06);
      }
    }
  }

  playHeartbeat(intensity = 0.5) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    for (const dt of [0, 0.17]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(58, t + dt);
      osc.frequency.exponentialRampToValueAtTime(38, t + dt + 0.16);
      gain.gain.setValueAtTime(0, t + dt);
      gain.gain.linearRampToValueAtTime(0.12 * intensity, t + dt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.22);
      osc.connect(gain).connect(this.outputNode());
      osc.start(t + dt);
      osc.stop(t + dt + 0.25);
    }
  }

  startHeartbeat(active = true) {
    this.heartbeatActive = active;
    if (!active) {
      if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
      return;
    }
    if (!this.context) {
      this.heartbeatActive = true;
      return;
    }
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = window.setInterval(() => {
      if (this.heartbeatActive) this.playHeartbeat(0.55);
    }, 1100);
  }

  playStepRunSweat() {
    this.playHeartbeat(0.4);
  }

  playUiClick() {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = 380;
    g.gain.setValueAtTime(0.018, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playStatic(duration = 1.2) {
    if (!this.context) return;
    const ctx = this.context;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1200;
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.03);
    g.gain.setValueAtTime(0.035, t + duration * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(bp).connect(g).connect(this.outputNode());
    src.start(t, 0, duration + 0.1);
    src.stop(t + duration + 0.1);
  }

  stopAll() {
    if (!this.context) return;
    this.setTension(0);
    this.startHeartbeat(false);
  }
}
