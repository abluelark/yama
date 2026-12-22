import type { Song } from '../api/types';

const STORAGE_KEY = 'yama-player-queue-v1';
const POSITION_KEY = 'yama-player-position-v1';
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
    replayGain: song.replayGain,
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

/** Kept apart from the queue, because it is saved every few seconds while playing. */
export function savePlayerPosition(songId: string, position: number): void {
  try {
    localStorage.setItem(POSITION_KEY, JSON.stringify({ songId, position }));
  } catch {
    // Playback simply restarts from the beginning of the song next time.
  }
}

/** Where `songId` was left, or 0 when it was not the last song playing. */
export function loadPlayerPosition(songId: string | undefined, duration = Infinity): number {
  if (!songId) return 0;
  try {
    const value = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null') as { songId?: unknown; position?: unknown } | null;
    if (value?.songId !== songId || typeof value.position !== 'number' || !Number.isFinite(value.position)) return 0;
    return value.position > 0 && value.position < duration ? value.position : 0;
  } catch {
    return 0;
  }
}

export function clearPlayerSnapshot(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(POSITION_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}
