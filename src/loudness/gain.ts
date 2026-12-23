import type { Song } from '../api/types';
import type { LoudnessMeasurement } from './meter';

/** How loudness is leveled across songs; the same choices as the iOS app. */
export type LoudnessMode = 'off' | 'track' | 'album' | 'automatic';

export const LOUDNESS_MODES: ReadonlyArray<{ id: LoudnessMode; label: string; description: string }> = [
  { id: 'off', label: 'Off', description: 'Songs play at their original level.' },
  { id: 'track', label: 'Track', description: 'Every song plays at the same loudness.' },
  { id: 'album', label: 'Album', description: 'Keeps the differences within an album.' },
  { id: 'automatic', label: 'Automatic', description: 'Album when one plays in order, track otherwise.' },
];

export function isLoudnessMode(value: unknown): value is LoudnessMode {
  return LOUDNESS_MODES.some((mode) => mode.id === value);
}

/** ReplayGain 2's reference level. */
export const REFERENCE_LOUDNESS = -18;

/** Converts a gain to linear, never louder than the peak allows without clipping. */
export function linearGain(decibels: number, peak: number): number {
  let gain = 10 ** (decibels / 20);
  if (peak > 0) gain = Math.min(gain, 1 / peak);
  return Math.min(Math.max(gain, 0.05), 8);
}

/** Linear gain from the song's tags or its measurement, or undefined when neither is known. */
export function knownGain(
  song: Song,
  mode: LoudnessMode,
  inAlbum: boolean,
  measurement?: LoudnessMeasurement,
): number | undefined {
  if (mode === 'off') return 1;
  const tags = song.replayGain;
  const useAlbum = mode === 'album' || (mode === 'automatic' && inAlbum);
  // gonic reports a missing album gain as 0 with a 0 peak.
  if (useAlbum && tags?.albumGain !== undefined && tags.albumPeak !== undefined && tags.albumPeak > 0) {
    return linearGain(tags.albumGain, tags.albumPeak);
  }
  if (tags?.trackGain !== undefined) return linearGain(tags.trackGain, tags.trackPeak ?? 0);
  if (measurement) return linearGain(REFERENCE_LOUDNESS - measurement.loudness, measurement.peak);
  return undefined;
}

/** Whether one album is playing in order, for automatic leveling. */
export function playsAlbumInOrder(queue: readonly Song[], shuffleEnabled: boolean): boolean {
  const albumId = queue[0]?.albumId;
  return !shuffleEnabled && queue.length > 1 && albumId !== undefined && queue.every((song) => song.albumId === albumId);
}
