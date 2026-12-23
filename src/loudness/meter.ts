/**
 * Integrated loudness per ITU-R BS.1770 / EBU R128: K-weighting, 400 ms blocks with 75% overlap,
 * an absolute gate at -70 LUFS, and a relative gate 10 LU below the ungated level. The same
 * measurement as the iOS app's LoudnessMeter, so a song gets the same level in both.
 */

export interface LoudnessMeasurement {
  /** Integrated loudness in LUFS. */
  loudness: number;
  /** Highest sample, linear. */
  peak: number;
}

interface Coefficients { b0: number; b1: number; b2: number; a1: number; a2: number }

/** The two K-weighting stages, designed for any sample rate (as in libebur128). */
function kWeighting(sampleRate: number): [Coefficients, Coefficients] {
  let q = 0.7071752369554196;
  let k = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  let a0 = 1 + k / q + k * k;
  const shelf = {
    b0: (vh + (vb * k) / q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0,
  };
  q = 0.5003270373238773;
  k = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
  a0 = 1 + k / q + k * k;
  const highpass = { b0: 1, b1: -2, b2: 1, a1: (2 * (k * k - 1)) / a0, a2: (1 - k / q + k * k) / a0 };
  return [shelf, highpass];
}

/** Adds the channel's K-weighted energy to each 100 ms step, and returns its sample peak. */
function addEnergy(samples: Float32Array, sampleRate: number, steps: Float64Array, stepFrames: number): number {
  const [s, h] = kWeighting(sampleRate);
  // Transposed direct form II state for the shelf, then the high-pass filter.
  let s1 = 0;
  let s2 = 0;
  let h1 = 0;
  let h2 = 0;
  let peak = 0;
  for (let step = 0; step < steps.length; step += 1) {
    let energy = 0;
    const end = (step + 1) * stepFrames;
    for (let index = step * stepFrames; index < end; index += 1) {
      const x = samples[index];
      const shelved = s.b0 * x + s1;
      s1 = s.b1 * x - s.a1 * shelved + s2;
      s2 = s.b2 * x - s.a2 * shelved;
      const weighted = h.b0 * shelved + h1;
      h1 = h.b1 * shelved - h.a1 * weighted + h2;
      h2 = h.b2 * shelved - h.a2 * weighted;
      energy += weighted * weighted;
    }
    steps[step] += energy / stepFrames;
  }
  for (let index = 0; index < samples.length; index += 1) {
    const level = Math.abs(samples[index]);
    if (level > peak) peak = level;
  }
  return peak;
}

const toLoudness = (meanSquare: number) => -0.691 + 10 * Math.log10(meanSquare);
const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;

/** Undefined when nothing above the absolute gate was heard, or the audio is shorter than a block. */
export function measureLoudness(channels: Float32Array[], sampleRate: number): LoudnessMeasurement | undefined {
  const frames = channels[0]?.length ?? 0;
  const stepFrames = Math.max(1, Math.round(sampleRate / 10));
  const steps = new Float64Array(Math.floor(frames / stepFrames));
  let peak = 0;
  for (const channel of channels.slice(0, 2)) peak = Math.max(peak, addEnergy(channel, sampleRate, steps, stepFrames));

  const audible: number[] = [];
  for (let start = 0; start + 4 <= steps.length; start += 1) {
    const block = (steps[start] + steps[start + 1] + steps[start + 2] + steps[start + 3]) / 4;
    if (block > 0 && toLoudness(block) > -70) audible.push(block);
  }
  if (audible.length === 0) return undefined;
  const gate = toLoudness(mean(audible)) - 10;
  const gated = audible.filter((block) => toLoudness(block) > gate);
  return gated.length > 0 ? { loudness: toLoudness(mean(gated)), peak } : undefined;
}
