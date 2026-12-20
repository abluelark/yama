/**
 * Simulated radio reception, built with the Web Audio API around the player's audio element.
 *
 * Hi-Fi leaves the audio untouched. FM, AM and Shortwave band-limit the signal the way those
 * broadcasts are band-limited, add the loud, compressed sound of broadcast processing, and mix in
 * the noise each band is known for: faint hiss on FM, hiss and crackle on AM, and on shortwave,
 * heavy noise, slow fading in and out, and a drifting heterodyne whistle. Changing station plays a
 * short burst of tuning static in the analog modes.
 *
 * The graph is only created the first time an analog mode is used, because once an audio element
 * is routed through Web Audio it cannot be detached. Until then Hi-Fi plays the element directly,
 * which keeps background playback on mobile as reliable as for the rest of the player.
 */

export type ReceptionMode = 'hifi' | 'fm' | 'am' | 'shortwave';

export const RECEPTION_MODES: ReadonlyArray<{ id: ReceptionMode; label: string; description: string }> = [
  { id: 'hifi', label: 'Hi-Fi', description: 'The original sound, no processing.' },
  { id: 'fm', label: 'FM', description: 'Broadcast compression, 15 kHz bandwidth, faint hiss.' },
  { id: 'am', label: 'AM', description: 'Mono, narrow and warm, with hiss and crackle.' },
  { id: 'shortwave', label: 'Shortwave', description: 'Distant and noisy, fading in and out.' },
];

export function isReceptionMode(value: unknown): value is ReceptionMode {
  return RECEPTION_MODES.some((mode) => mode.id === value);
}

interface Profile {
  mono: boolean;
  highpass: number;
  lowpass: number;
  /** Cascaded low-pass filters; more is a steeper cutoff. */
  lowpassStages: number;
  presence?: { frequency: number; gain: number };
  /** Soft saturation, 0 (clean) to 1. */
  drive: number;
  compressor: { threshold: number; ratio: number; knee: number; attack: number; release: number; makeup: number };
  /** Stereo width: 1 is the original, 0 is mono. Ignored for mono profiles. */
  width: number;
  hiss: number;
  hissBand: [number, number];
  crackle: number;
  /** How far the signal fades (0 to 1) and how fast (Hz). */
  fadeDepth: number;
  fadeRate: number;
  whistle: number;
  burst: number;
}

const PROFILES: Record<Exclude<ReceptionMode, 'hifi'>, Profile> = {
  fm: {
    mono: false, highpass: 30, lowpass: 15000, lowpassStages: 1, drive: 0,
    compressor: { threshold: -22, ratio: 3.5, knee: 8, attack: 0.005, release: 0.2, makeup: 1.5 },
    width: 0.8, hiss: 0.0025, hissBand: [2500, 15000], crackle: 0, fadeDepth: 0, fadeRate: 0, whistle: 0, burst: 0.3,
  },
  am: {
    mono: true, highpass: 150, lowpass: 4500, lowpassStages: 2, presence: { frequency: 1800, gain: 3 }, drive: 0.25,
    compressor: { threshold: -28, ratio: 6, knee: 6, attack: 0.003, release: 0.3, makeup: 2.1 },
    width: 0, hiss: 0.012, hissBand: [250, 4500], crackle: 0.22, fadeDepth: 0.12, fadeRate: 0.07, whistle: 0, burst: 0.45,
  },
  shortwave: {
    mono: true, highpass: 350, lowpass: 2700, lowpassStages: 2, presence: { frequency: 1400, gain: 4 }, drive: 0.45,
    compressor: { threshold: -30, ratio: 8, knee: 6, attack: 0.003, release: 0.35, makeup: 2.3 },
    width: 0, hiss: 0.035, hissBand: [300, 3200], crackle: 0.4, fadeDepth: 0.55, fadeRate: 0.09, whistle: 0.006, burst: 0.55,
  },
};

const RAMP = 0.08;
const TUNE_OUT = 0.06;
const TUNE_IN = 0.35;

function noiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  return buffer;
}

/** Sparse clicks and pops of random size: the crackle of atmospheric noise. */
function crackleBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.floor(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  let at = 0;
  while (at < data.length) {
    at += Math.floor(rate * (0.02 + Math.random() * 0.35));
    const amplitude = Math.random() ** 3 * (Math.random() < 0.5 ? -1 : 1);
    const length = Math.floor(rate * (0.0005 + Math.random() * 0.004));
    for (let index = 0; index < length && at + index < data.length; index += 1) {
      data[at + index] += amplitude * Math.exp(-index / (length / 4)) * (Math.random() * 2 - 1);
    }
  }
  return buffer;
}

function saturationCurve(drive: number): Float32Array<ArrayBuffer> {
  const k = 1 + drive * 8;
  const curve = new Float32Array(2048);
  for (let index = 0; index < curve.length; index += 1) {
    const x = (index / (curve.length - 1)) * 2 - 1;
    curve[index] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

class ReceptionGraph {
  readonly context: AudioContext;
  private readonly source: MediaElementAudioSourceNode;
  private readonly master: GainNode;
  /** Mutes the station while tuning, and follows play/pause for the noise beds. */
  private readonly musicGate: GainNode;
  private readonly hissGain: GainNode;
  /** Follows the fading: the noise rises as the signal fades. Multiplies hissGain, so a silent bed stays silent. */
  private readonly hissFade: GainNode;
  private readonly hissHighpass: BiquadFilterNode;
  private readonly hissLowpass: BiquadFilterNode;
  private readonly crackleGain: GainNode;
  private readonly whistleGain: GainNode;
  private readonly whistle: OscillatorNode;
  private readonly burstGain: GainNode;
  private readonly burstFilter: BiquadFilterNode;
  private readonly fadeLfo: OscillatorNode;
  private readonly fadeLfo2: OscillatorNode;
  private readonly fadeToMusic: GainNode;
  private readonly fadeToHiss: GainNode;
  private chain: AudioNode[] = [];
  private musicFade?: GainNode;
  private profile?: Profile;
  private playing = false;

  constructor(audio: HTMLAudioElement) {
    const context = new AudioContext({ latencyHint: 'playback' });
    this.context = context;
    this.source = context.createMediaElementSource(audio);
    this.master = context.createGain();
    this.master.connect(context.destination);
    this.musicGate = context.createGain();
    this.musicGate.connect(this.master);

    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer(context, 4);
    noise.loop = true;

    this.hissHighpass = context.createBiquadFilter();
    this.hissHighpass.type = 'highpass';
    this.hissLowpass = context.createBiquadFilter();
    this.hissLowpass.type = 'lowpass';
    this.hissGain = context.createGain();
    this.hissGain.gain.value = 0;
    this.hissFade = context.createGain();
    noise.connect(this.hissHighpass).connect(this.hissLowpass).connect(this.hissGain).connect(this.hissFade).connect(this.master);

    this.burstFilter = context.createBiquadFilter();
    this.burstFilter.type = 'bandpass';
    this.burstFilter.Q.value = 0.5;
    this.burstGain = context.createGain();
    this.burstGain.gain.value = 0;
    noise.connect(this.burstFilter).connect(this.burstGain).connect(this.master);
    noise.start();

    const crackle = context.createBufferSource();
    crackle.buffer = crackleBuffer(context, 9.7);
    crackle.loop = true;
    const crackleFilter = context.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.value = 1800;
    crackleFilter.Q.value = 0.4;
    this.crackleGain = context.createGain();
    this.crackleGain.gain.value = 0;
    crackle.connect(crackleFilter).connect(this.crackleGain).connect(this.master);
    crackle.start();

    // A heterodyne whistle drifting slowly around 1.1 kHz.
    this.whistle = context.createOscillator();
    this.whistle.frequency.value = 1100;
    const drift = context.createOscillator();
    drift.frequency.value = 0.031;
    const driftDepth = context.createGain();
    driftDepth.gain.value = 260;
    drift.connect(driftDepth).connect(this.whistle.frequency);
    this.whistleGain = context.createGain();
    this.whistleGain.gain.value = 0;
    this.whistle.connect(this.whistleGain).connect(this.master);
    this.whistle.start();
    drift.start();

    // Two slow oscillators at unrelated rates make the fading irregular. As the signal fades,
    // the noise rises, as it does when a real receiver's gain control chases a weak signal.
    this.fadeLfo = context.createOscillator();
    this.fadeLfo2 = context.createOscillator();
    this.fadeToMusic = context.createGain();
    this.fadeToHiss = context.createGain();
    this.fadeToMusic.gain.value = 0;
    this.fadeToHiss.gain.value = 0;
    this.fadeLfo.connect(this.fadeToMusic);
    this.fadeLfo2.connect(this.fadeToMusic);
    this.fadeLfo.connect(this.fadeToHiss);
    this.fadeLfo2.connect(this.fadeToHiss);
    this.fadeToHiss.connect(this.hissFade.gain);
    this.fadeLfo.start();
    this.fadeLfo2.start();

    this.source.connect(this.musicGate);
  }

  private ramp(param: AudioParam, value: number, seconds = RAMP): void {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  }

  setVolume(volume: number): void {
    this.ramp(this.master.gain, volume, 0.03);
  }

  setProfile(profile: Profile | undefined): void {
    const context = this.context;
    this.source.disconnect();
    for (const node of this.chain) node.disconnect();
    this.chain = [];
    if (this.musicFade) this.fadeToMusic.disconnect(this.musicFade.gain);
    this.musicFade = undefined;
    this.profile = profile;

    if (!profile) {
      this.source.connect(this.musicGate);
      this.applyNoise();
      return;
    }

    const nodes: AudioNode[] = [];
    if (profile.mono) {
      const mono = context.createGain();
      mono.channelCount = 1;
      mono.channelCountMode = 'explicit';
      mono.channelInterpretation = 'speakers';
      nodes.push(mono);
    }
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = profile.highpass;
    nodes.push(highpass);
    for (let stage = 0; stage < profile.lowpassStages; stage += 1) {
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = profile.lowpass;
      lowpass.Q.value = 0.707;
      nodes.push(lowpass);
    }
    if (profile.presence) {
      const presence = context.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = profile.presence.frequency;
      presence.gain.value = profile.presence.gain;
      presence.Q.value = 0.9;
      nodes.push(presence);
    }
    if (profile.drive > 0) {
      const shaper = context.createWaveShaper();
      shaper.curve = saturationCurve(profile.drive);
      shaper.oversample = '2x';
      nodes.push(shaper);
    }
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = profile.compressor.threshold;
    compressor.ratio.value = profile.compressor.ratio;
    compressor.knee.value = profile.compressor.knee;
    compressor.attack.value = profile.compressor.attack;
    compressor.release.value = profile.compressor.release;
    const makeup = context.createGain();
    makeup.gain.value = profile.compressor.makeup;
    nodes.push(compressor, makeup);

    // The fade sits before the limiter, so a faded signal is not pumped back up.
    const fade = context.createGain();
    fade.gain.value = 1 - profile.fadeDepth / 2;
    this.fadeToMusic.connect(fade.gain);
    this.musicFade = fade;
    nodes.push(fade);

    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    nodes.push(limiter);

    let previous: AudioNode = this.source;
    for (const node of nodes) {
      previous.connect(node);
      previous = node;
    }
    if (!profile.mono && profile.width < 1) {
      previous = this.narrow(previous, profile.width);
    }
    previous.connect(this.musicGate);
    this.chain = nodes;

    this.hissHighpass.frequency.value = profile.hissBand[0];
    this.hissLowpass.frequency.value = profile.hissBand[1];
    this.burstFilter.frequency.value = Math.sqrt(profile.hissBand[0] * profile.hissBand[1]);
    this.fadeLfo.frequency.value = profile.fadeRate || 0.05;
    this.fadeLfo2.frequency.value = (profile.fadeRate || 0.05) * 0.43;
    // Each oscillator swings ±1, so two together swing ±2: the music dips to 1 - depth at worst,
    // and the noise rises to 1 + depth times its level at the same moment.
    this.fadeToMusic.gain.value = profile.fadeDepth / 4;
    this.fadeToHiss.gain.value = -profile.fadeDepth / 2;
    this.applyNoise();
  }

  /** Mid/side style narrowing: each side keeps (1 + width) / 2 of itself and takes the rest of the other. */
  private narrow(input: AudioNode, width: number): AudioNode {
    const context = this.context;
    const split = context.createChannelSplitter(2);
    const merge = context.createChannelMerger(2);
    const keep = (1 + width) / 2;
    const cross = (1 - width) / 2;
    const gains = [keep, cross, cross, keep].map((value) => {
      const gain = context.createGain();
      gain.gain.value = value;
      return gain;
    });
    input.connect(split);
    split.connect(gains[0], 0).connect(merge, 0, 0);
    split.connect(gains[1], 1).connect(merge, 0, 0);
    split.connect(gains[2], 0).connect(merge, 0, 1);
    split.connect(gains[3], 1).connect(merge, 0, 1);
    this.chain.push(split, merge, ...gains);
    return merge;
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.applyNoise();
  }

  private applyNoise(): void {
    const profile = this.playing ? this.profile : undefined;
    this.ramp(this.hissGain.gain, profile?.hiss ?? 0);
    this.ramp(this.crackleGain.gain, profile?.crackle ?? 0);
    this.ramp(this.whistleGain.gain, profile?.whistle ?? 0);
  }

  beginTune(): void {
    this.ramp(this.musicGate.gain, 0, TUNE_OUT);
    if (this.profile) this.ramp(this.burstGain.gain, this.profile.burst, TUNE_OUT);
  }

  endTune(): void {
    this.ramp(this.burstGain.gain, 0, TUNE_IN);
    this.ramp(this.musicGate.gain, 1, TUNE_IN);
  }
}

/** The player's reception: owns the Web Audio graph once an analog mode has been used. */
export class Reception {
  private graph?: ReceptionGraph;
  private mode: ReceptionMode = 'hifi';
  private active = false;
  private volume = 1;
  private playing = false;
  private tuneStartedAt = 0;
  private tuneTimer?: number;

  constructor(private readonly element: () => HTMLAudioElement) {}

  /** Whether output volume is applied here (true) or by the audio element (false). */
  get routed(): boolean {
    return this.graph !== undefined;
  }

  /**
   * `active` is true while a radio station plays; library playback is always Hi-Fi.
   * Call from a user gesture when switching to an analog mode, so the audio context may start.
   */
  configure(mode: ReceptionMode, active: boolean): void {
    this.mode = mode;
    this.active = active;
    const profile = active && mode !== 'hifi' ? PROFILES[mode] : undefined;
    if (profile && !this.graph) {
      try {
        this.graph = new ReceptionGraph(this.element());
        this.graph.setVolume(this.volume);
        this.graph.setPlaying(this.playing);
      } catch (error) {
        console.warn('Radio reception effects are unavailable in this browser.', error);
        return;
      }
    }
    this.resume();
    this.graph?.setProfile(profile);
  }

  /** Browsers start audio contexts suspended until a user gesture. */
  resume(): void {
    if (this.graph?.context.state === 'suspended') void this.graph.context.resume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.graph?.setVolume(volume);
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.graph?.setPlaying(playing);
  }

  /** Mute the old station and play tuning static until `endTune`. */
  beginTune(): void {
    if (!this.graph || !this.active) return;
    window.clearTimeout(this.tuneTimer);
    this.tuneStartedAt = performance.now();
    this.resume();
    this.graph.beginTune();
  }

  /** Bring the new station in, keeping the static audible for at least a moment. */
  endTune(): void {
    if (!this.graph) return;
    const graph = this.graph;
    window.clearTimeout(this.tuneTimer);
    const wait = Math.max(0, 450 - (performance.now() - this.tuneStartedAt));
    this.tuneTimer = window.setTimeout(() => graph.endTune(), wait);
  }

  get currentMode(): ReceptionMode {
    return this.mode;
  }
}
