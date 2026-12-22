import { subsonicApi } from '../api/client';
import type { Song } from '../api/types';
import { create } from 'zustand';
import { isLoudnessMode, knownGain } from './gain';
import type { LoudnessMode } from './gain';
import type { LoudnessMeasurement } from './meter';
import type { MeterRequest } from './meter.worker';

const MODE_KEY = 'yama-loudness-mode';
const MEASUREMENTS_KEY = 'yama-loudness-v1';
/** Decoded audio takes about 20 MB a minute, so longer songs are not measured. */
const MAX_SECONDS = 15 * 60;
/** Used for a song nothing is known about yet: typical for modern masters at the -18 LUFS reference. */
const TYPICAL_GAIN = 10 ** (-7 / 20);

function savedMode(): LoudnessMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return isLoudnessMode(stored) ? stored : 'automatic';
  } catch {
    return 'automatic';
  }
}

export const useLoudnessStore = create<{ mode: LoudnessMode }>(() => ({ mode: savedMode() }));

/** Knows each song's level, from its ReplayGain tags or by measuring it once in this browser. */
class LoudnessLeveler {
  private readonly measurements = this.load();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly unmeasurable = new Set<string>();
  private worker?: Worker;
  private requests = 0;

  get mode(): LoudnessMode {
    return useLoudnessStore.getState().mode;
  }

  setMode(mode: LoudnessMode): void {
    useLoudnessStore.setState({ mode });
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // The choice still applies to this session when storage is unavailable.
    }
  }

  gain(song: Song, inAlbum: boolean): number {
    return knownGain(song, this.mode, inAlbum, this.measurements.get(song.id)) ?? TYPICAL_GAIN;
  }

  /** Resolves once the song's level is known, or cannot be. Each song is only ever measured once. */
  prepare(song: Song): Promise<void> {
    if (!this.needsMeasurement(song)) return Promise.resolve();
    const running = this.pending.get(song.id);
    if (running) return running;
    const task = this.measure(song)
      .then((measurement) => {
        if (measurement) {
          this.measurements.set(song.id, measurement);
          this.save();
        } else {
          this.unmeasurable.add(song.id);
        }
      })
      .catch((error: unknown) => {
        this.unmeasurable.add(song.id);
        console.warn(`The loudness of ${song.title} could not be measured.`, error);
      })
      .finally(() => this.pending.delete(song.id));
    this.pending.set(song.id, task);
    return task;
  }

  private needsMeasurement(song: Song): boolean {
    return this.mode !== 'off'
      && song.replayGain?.trackGain === undefined
      && !this.measurements.has(song.id)
      && !this.unmeasurable.has(song.id)
      && (song.duration ?? Infinity) <= MAX_SECONDS
      // Phones have hardware volume, little memory, and often a metered connection.
      && !window.matchMedia('(pointer: coarse)').matches;
  }

  private async measure(song: Song): Promise<LoudnessMeasurement | undefined> {
    const response = await fetch(subsonicApi.stream(song.id, { raw: true }));
    if (!response.ok) throw new Error(`Server returned HTTP ${response.status}.`);
    const context = new OfflineAudioContext(2, 1, 44100);
    const audio = await context.decodeAudioData(await response.arrayBuffer());
    const channels = Array.from({ length: Math.min(audio.numberOfChannels, 2) }, (_, index) => {
      const samples = new Float32Array(audio.length);
      audio.copyFromChannel(samples, index);
      return samples;
    });
    return this.runWorker({ id: ++this.requests, channels, sampleRate: audio.sampleRate });
  }

  private runWorker(request: MeterRequest): Promise<LoudnessMeasurement | undefined> {
    const worker = this.worker ??= new Worker(new URL('./meter.worker.ts', import.meta.url), { type: 'module' });
    return new Promise((resolve, reject) => {
      const finish = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };
      const onMessage = ({ data }: MessageEvent<{ id: number; measurement?: LoudnessMeasurement }>) => {
        if (data.id !== request.id) return;
        finish();
        resolve(data.measurement);
      };
      const onError = (event: ErrorEvent) => {
        finish();
        reject(new Error(event.message || 'The loudness meter failed.'));
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage(request, request.channels.map((channel) => channel.buffer));
    });
  }

  private load(): Map<string, LoudnessMeasurement> {
    try {
      const stored = JSON.parse(localStorage.getItem(MEASUREMENTS_KEY) ?? '{}') as Record<string, [number, number]>;
      return new Map(Object.entries(stored)
        .filter(([, value]) => Array.isArray(value) && value.every(Number.isFinite))
        .map(([id, [loudness, peak]]) => [id, { loudness, peak }]));
    } catch {
      return new Map();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(MEASUREMENTS_KEY, JSON.stringify(Object.fromEntries(
        [...this.measurements].map(([id, { loudness, peak }]) => [id, [Number(loudness.toFixed(2)), Number(peak.toFixed(4))]]),
      )));
    } catch {
      // Storage may be full or unavailable; the song is measured again next time.
    }
  }
}

export const leveler = new LoudnessLeveler();
