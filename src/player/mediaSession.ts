import { subsonicApi } from '../api/client';
import type { Song } from '../api/types';
import type { PlaybackStatus } from './store';

interface MediaActionHandlers {
  play: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seekTo: (time: number) => void;
}

const supported = 'mediaSession' in navigator;

export function registerMediaActions(handlers: MediaActionHandlers): void {
  if (!supported) return;
  const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
    ['play', handlers.play],
    ['pause', handlers.pause],
    ['nexttrack', handlers.next],
    ['previoustrack', handlers.previous],
    ['seekto', (details) => {
      if (details.seekTime !== undefined) handlers.seekTo(details.seekTime);
    }],
  ];

  for (const [action, handler] of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Some browsers expose Media Session but do not support every action.
    }
  }
}

export function updateMediaMetadata(track: Song): void {
  if (!supported) return;
  const artwork = track.coverArt
    ? [{ src: new URL(subsonicApi.coverArt(track.coverArt, 600), window.location.origin).href, sizes: '600x600' }]
    : [];
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.displayArtist ?? track.artist ?? 'Unknown artist',
    album: track.album ?? '',
    artwork,
  });
}

/** A live station: the item on air as the title, the station as the album, the station logo as artwork. */
export function updateRadioMetadata(station: Song, title: string, artist: string, stationName: string): void {
  if (!supported) return;
  const artwork = station.coverArt
    ? [{ src: new URL(subsonicApi.coverArt(station.coverArt, 600), window.location.origin).href, sizes: '600x600' }]
    : [];
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: stationName, artwork });
}

export function updateMediaPlaybackState(status: PlaybackStatus | 'none'): void {
  if (!supported) return;
  navigator.mediaSession.playbackState = status === 'playing' ? 'playing' : status === 'paused' ? 'paused' : 'none';
}

export function clearMediaMetadata(): void {
  if (!supported) return;
  navigator.mediaSession.metadata = null;
}

export function clearMediaPosition(): void {
  if (!supported) return;
  try {
    navigator.mediaSession.setPositionState();
  } catch {
    // Ignore browsers without position-state support.
  }
}

export function updateMediaPosition(currentTime: number, duration: number): void {
  if (!supported || !Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: 1,
      position: Math.min(Math.max(0, currentTime), duration),
    });
  } catch {
    // Position state can briefly be invalid while a new stream's metadata is loading.
  }
}
