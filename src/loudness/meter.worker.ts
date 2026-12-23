import { measureLoudness } from './meter';

export interface MeterRequest {
  id: number;
  channels: Float32Array<ArrayBuffer>[];
  sampleRate: number;
}

/** Measuring a song takes a few hundred milliseconds, so it stays off the page's thread. */
self.onmessage = ({ data }: MessageEvent<MeterRequest>) => {
  self.postMessage({ id: data.id, measurement: measureLoudness(data.channels, data.sampleRate) });
};
