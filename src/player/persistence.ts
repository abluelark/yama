import type { Song } from '../api/types';

const STORAGE_KEY = 'yama-player-queue-v1';
const LEGACY_STORAGE_KEY = 'subsonic-player-queue-v1';

export interface PlayerSnapshot {
  version: 1;
  queue: Song[];
  unshuffledQueue: Song[];
  currentIndex: number;
  shuffleEnabled: boolean;
  repeatMode: 'off' | 'all' | 'one';
  /** Absent for library playback (and in snapshots saved before radio mode existed). */
  mode?: 'radio';
}

export const EMPTY_SNAPSHOT: PlayerSnapshot = {
  version: 1,
  queue: [],
  unshuffledQueue: [],
  currentIndex: -1,
  shuffleEnabled: false,
  repeatMode: 'off',
};

function compactSong(song: Song): Song {
  return {
    id: song.id,
    title: song.title,
    album: song.album,
    albumId: song.albumId,
    artist: song.artist,
    artistId: song.artistId,
    displayArtist: song.displayArtist,
    track: song.track,
    discNumber: song.discNumber,
    coverArt: song.coverArt,
    duration: song.duration,
    suffix: song.suffix,
    contentType: song.contentType,
    bitRate: song.bitRate,
    bitDepth: song.bitDepth,
    samplingRate: song.samplingRate,
  };
}

function validSongs(value: unknown): Song[] {
  if (!Array.isArray(value)) return [];
  return value.filter((song): song is Song => (
    typeof song === 'object' && song !== null &&
    typeof (song as Song).id === 'string' && typeof (song as Song).title === 'string'
  )).map(compactSong);
}

export function loadPlayerSnapshot(): PlayerSnapshot {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!stored) return EMPTY_SNAPSHOT;
    const value = JSON.parse(stored) as Partial<PlayerSnapshot>;
    if (value.version !== 1) return EMPTY_SNAPSHOT;
    const queue = validSongs(value.queue);
    if (queue.length === 0) return EMPTY_SNAPSHOT;
    const unshuffledQueue = validSongs(value.unshuffledQueue);
    const currentIndex = typeof value.currentIndex === 'number'
      ? Math.min(queue.length - 1, Math.max(0, Math.floor(value.currentIndex)))
      : 0;
    return {
      version: 1,
      queue,
      unshuffledQueue,
      currentIndex,
      shuffleEnabled: value.shuffleEnabled === true,
      repeatMode: value.repeatMode === 'all' || value.repeatMode === 'one' ? value.repeatMode : 'off',
      ...(value.mode === 'radio' ? { mode: 'radio' as const } : {}),
    };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export function savePlayerSnapshot(snapshot: PlayerSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...snapshot,
      queue: snapshot.queue.map(compactSong),
      // The current queue is already the original order when shuffle is off.
      unshuffledQueue: snapshot.shuffleEnabled ? snapshot.unshuffledQueue.map(compactSong) : [],
    }));
  } catch {
    // Storage quotas/private modes must never interrupt playback.
  }
}

export function clearPlayerSnapshot(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}
