import { create } from 'zustand';
import type { Song } from '../api/types';
import type { GuideItem } from '../radio/guide';
import { isReceptionMode } from '../radio/reception';
import type { ReceptionMode } from '../radio/reception';
import { loadPlayerPosition, loadPlayerSnapshot } from './persistence';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';
export type RepeatMode = 'off' | 'all' | 'one';
/** In radio mode the queue holds the stations, and the current one plays live. */
export type PlayerMode = 'library' | 'radio';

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
  mode: PlayerMode;
  reception: ReceptionMode;
  /** The current station's running order (empty until loaded, or for a station without one). */
  radioGuide: GuideItem[];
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

export const RECEPTION_STORAGE_KEY = 'yama-radio-reception';

function savedReception(): ReceptionMode {
  try {
    const stored = localStorage.getItem(RECEPTION_STORAGE_KEY);
    return isReceptionMode(stored) ? stored : 'fm';
  } catch {
    return 'fm';
  }
}

const persisted = loadPlayerSnapshot();
const persistedTrack = persisted.queue[persisted.currentIndex];

export const usePlayerStore = create<PlayerState>(() => ({
  queue: persisted.queue,
  unshuffledQueue: persisted.unshuffledQueue,
  currentIndex: persisted.currentIndex,
  shuffleEnabled: persisted.shuffleEnabled,
  repeatMode: persisted.repeatMode,
  status: persisted.queue.length > 0 ? 'paused' : 'idle',
  // A station rejoins its broadcast live, so only songs resume where they were left.
  currentTime: persisted.mode === 'radio' ? 0 : loadPlayerPosition(persistedTrack?.id, persistedTrack?.duration),
  duration: persistedTrack?.duration ?? 0,
  volume: savedVolume(),
  muted: false,
  queueOpen: false,
  mode: persisted.mode === 'radio' ? 'radio' : 'library',
  reception: savedReception(),
  radioGuide: [],
}));

export function selectCurrentTrack(state: PlayerState): Song | undefined {
  return state.currentIndex >= 0 ? state.queue[state.currentIndex] : undefined;
}
