import { create } from 'zustand';
import type { Song } from '../api/types';
import { loadPlayerSnapshot } from './persistence';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';
export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerState {
  queue: Song[];
  unshuffledQueue: Song[];
  currentIndex: number;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  status: PlaybackStatus;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  queueOpen: boolean;
  playbackError?: string;
}

function savedVolume(): number {
  try {
    const stored = localStorage.getItem('yama-player-volume') ?? localStorage.getItem('subsonic-player-volume');
    if (stored === null) return 0.8;
    const value = Number(stored);
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0.8;
  } catch {
    return 0.8;
  }
}

const persisted = loadPlayerSnapshot();

export const usePlayerStore = create<PlayerState>(() => ({
  queue: persisted.queue,
  unshuffledQueue: persisted.unshuffledQueue,
  currentIndex: persisted.currentIndex,
  shuffleEnabled: persisted.shuffleEnabled,
  repeatMode: persisted.repeatMode,
  status: persisted.queue.length > 0 ? 'paused' : 'idle',
  currentTime: 0,
  duration: persisted.queue[persisted.currentIndex]?.duration ?? 0,
  volume: savedVolume(),
  muted: false,
  queueOpen: false,
}));

export function selectCurrentTrack(state: PlayerState): Song | undefined {
  return state.currentIndex >= 0 ? state.queue[state.currentIndex] : undefined;
}
