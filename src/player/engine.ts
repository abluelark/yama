import { subsonicApi } from '../api/client';
import type { Song } from '../api/types';
import { shuffled } from '../utils/shuffle';
import {
  clearMediaMetadata,
  clearMediaPosition,
  registerMediaActions,
  updateMediaMetadata,
  updateMediaPlaybackState,
  updateMediaPosition,
} from './mediaSession';
import { clearPlayerSnapshot, savePlayerSnapshot } from './persistence';
import { PlayTracker } from './playTracker';
import { selectCurrentTrack, usePlayerStore } from './store';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

/** All HTMLAudioElement ownership and events live here, not in React components. */
class PlayerEngine {
  private audio?: HTMLAudioElement;
  private readonly playTracker = new PlayTracker();
  private playAttempt = 0;
  private lastNonZeroVolume = 0.8;
  // A single gain seam keeps ReplayGain out of milestone 1 without painting it into the UI later.
  private trackGain = 1;

  constructor() {
    const volume = usePlayerStore.getState().volume;
    if (volume > 0) this.lastNonZeroVolume = volume;
    registerMediaActions({
      play: () => this.play(),
      pause: () => this.pause(),
      next: () => this.next(),
      previous: () => this.previous(),
      seekTo: (time) => this.seekTo(time),
    });
    window.addEventListener('pagehide', () => this.persistQueue());
  }

  private persistQueue(): void {
    const state = usePlayerStore.getState();
    savePlayerSnapshot({
      version: 1,
      queue: state.queue,
      unshuffledQueue: state.unshuffledQueue,
      currentIndex: state.currentIndex,
      shuffleEnabled: state.shuffleEnabled,
      repeatMode: state.repeatMode,
    });
  }

  /** A deck factory/load boundary allows a second preloaded deck to be added for gapless playback. */
  private activeDeck(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.addEventListener('playing', this.onPlaying);
    audio.addEventListener('pause', this.onPause);
    audio.addEventListener('timeupdate', this.onTimeUpdate);
    audio.addEventListener('durationchange', this.onDurationChange);
    audio.addEventListener('loadedmetadata', this.onDurationChange);
    audio.addEventListener('ended', this.onEnded);
    audio.addEventListener('error', this.onError);
    this.audio = audio;
    this.applyVolume();
    return audio;
  }

  private onPlaying = (): void => {
    if (!this.audio || this.audio.paused || this.audio.ended || this.audio.error) return;
    usePlayerStore.setState({ status: 'playing', playbackError: undefined });
    updateMediaPlaybackState('playing');
  };

  private onPause = (): void => {
    if (!this.audio?.paused || this.audio.ended || this.audio.error) return;
    if (usePlayerStore.getState().status !== 'playing') return;
    usePlayerStore.setState({ status: 'paused' });
    updateMediaPlaybackState('paused');
  };

  private onTimeUpdate = (): void => {
    if (!this.audio) return;
    const currentTime = this.audio.currentTime;
    const duration = usePlayerStore.getState().duration;
    usePlayerStore.setState({ currentTime });
    this.playTracker.progress(currentTime, duration);
    updateMediaPosition(currentTime, duration);
  };

  private onDurationChange = (): void => {
    if (!this.audio) return;
    const track = selectCurrentTrack(usePlayerStore.getState());
    const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : track?.duration ?? 0;
    usePlayerStore.setState({ duration });
    updateMediaPosition(this.audio.currentTime, duration);
  };

  private onEnded = (): void => {
    if (!this.audio?.ended || this.audio.error) return;
    const { currentIndex, queue, duration, repeatMode } = usePlayerStore.getState();
    this.playTracker.progress(this.audio.currentTime, duration);
    if (repeatMode === 'one') {
      this.playTracker.begin(queue[currentIndex]);
      this.audio.currentTime = 0;
      usePlayerStore.setState({ status: 'loading', currentTime: 0 });
      this.startPlayRequest();
    } else if (currentIndex < queue.length - 1) {
      this.loadAt(currentIndex + 1, true);
    } else if (repeatMode === 'all' && queue.length > 0) {
      this.loadAt(0, true);
    } else {
      usePlayerStore.setState({ status: 'paused', currentTime: duration });
      updateMediaPlaybackState('paused');
    }
  };

  private onError = (): void => {
    if (!this.audio?.error || !selectCurrentTrack(usePlayerStore.getState())) return;
    usePlayerStore.setState({ status: 'error', playbackError: 'This track could not be played.' });
    updateMediaPlaybackState('none');
  };

  private applyVolume(): void {
    if (!this.audio) return;
    // Touch devices use hardware volume. A saved level would be stuck there without a slider.
    if (window.matchMedia('(pointer: coarse)').matches) {
      this.audio.volume = clamp(this.trackGain, 0, 1);
      return;
    }
    const { volume, muted } = usePlayerStore.getState();
    this.audio.volume = clamp(muted ? 0 : volume * this.trackGain, 0, 1);
  }

  private startPlayRequest(): void {
    const audio = this.activeDeck();
    const attempt = ++this.playAttempt;
    void audio.play().then(() => {
      if (attempt !== this.playAttempt || audio.paused || audio.ended || audio.error) return;
      usePlayerStore.setState({ status: 'playing', playbackError: undefined });
      updateMediaPlaybackState('playing');
    }).catch((error: unknown) => {
      if (attempt !== this.playAttempt || (error instanceof DOMException && error.name === 'AbortError')) return;
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Your browser blocked playback. Press play to try again.'
        : 'This track could not be played.';
      usePlayerStore.setState({ status: 'error', playbackError: message });
      updateMediaPlaybackState('none');
    });
  }

  private loadAt(index: number, autoplay: boolean): void {
    const state = usePlayerStore.getState();
    const track = state.queue[index];
    if (!track) return;

    ++this.playAttempt;
    usePlayerStore.setState({
      currentIndex: index,
      status: autoplay ? 'loading' : 'paused',
      currentTime: 0,
      duration: track.duration ?? 0,
      playbackError: undefined,
    });
    this.persistQueue();
    clearMediaPosition();
    updateMediaMetadata(track);
    updateMediaPlaybackState(autoplay ? 'none' : 'paused');

    const audio = this.activeDeck();
    audio.pause();
    this.playTracker.begin(track);
    audio.src = subsonicApi.stream(track.id);
    audio.load();
    this.applyVolume();
    if (autoplay) this.startPlayRequest();
  }

  playTracks(tracks: Song[], startIndex = 0): void {
    if (tracks.length === 0) return;
    const originalIndex = clamp(startIndex, 0, tracks.length - 1);
    const originalQueue = [...tracks];
    let queue = originalQueue;
    let currentIndex = originalIndex;

    if (usePlayerStore.getState().shuffleEnabled) {
      const current = originalQueue[originalIndex];
      queue = [current, ...shuffled(originalQueue.filter((_, index) => index !== originalIndex))];
      currentIndex = 0;
    }

    usePlayerStore.setState({
      queue,
      unshuffledQueue: originalQueue,
      currentIndex,
      shuffleEnabled: usePlayerStore.getState().shuffleEnabled,
      playbackError: undefined,
    });
    this.loadAt(currentIndex, true);
  }

  shuffleTracks(tracks: Song[], startIndex = 0): void {
    usePlayerStore.setState({ shuffleEnabled: true });
    this.playTracks(tracks, startIndex);
  }

  toggleShuffle(): void {
    const state = usePlayerStore.getState();
    const current = selectCurrentTrack(state);
    if (!current) return;

    if (state.shuffleEnabled) {
      const queue = state.unshuffledQueue.length > 0 ? state.unshuffledQueue : state.queue;
      const currentIndex = queue.findIndex((track) => track.id === current.id);
      usePlayerStore.setState({
        queue,
        currentIndex: currentIndex >= 0 ? currentIndex : state.currentIndex,
        shuffleEnabled: false,
      });
      this.persistQueue();
      return;
    }

    const queue = [current, ...shuffled(state.queue.filter((_, index) => index !== state.currentIndex))];
    usePlayerStore.setState({
      queue,
      unshuffledQueue: [...state.queue],
      currentIndex: 0,
      shuffleEnabled: true,
    });
    this.persistQueue();
  }

  toggleRepeat(): void {
    usePlayerStore.setState((state) => ({
      repeatMode: state.repeatMode === 'off' ? 'all' : state.repeatMode === 'all' ? 'one' : 'off',
    }));
    this.persistQueue();
  }

  addToQueue(tracks: Song[]): void {
    if (tracks.length === 0) return;
    const state = usePlayerStore.getState();
    if (state.queue.length === 0 || !selectCurrentTrack(state)) {
      const queue = state.shuffleEnabled ? shuffled(tracks) : [...tracks];
      const first = queue[0];
      usePlayerStore.setState({
        queue,
        unshuffledQueue: [...tracks],
        currentIndex: 0,
        status: 'paused',
        currentTime: 0,
        duration: first.duration ?? 0,
        playbackError: undefined,
      });
      this.persistQueue();
      clearMediaPosition();
      updateMediaMetadata(first);
      updateMediaPlaybackState('paused');
      return;
    }

    const originalQueue = state.unshuffledQueue.length > 0 ? state.unshuffledQueue : state.queue;
    usePlayerStore.setState({
      queue: [...state.queue, ...tracks],
      unshuffledQueue: [...originalQueue, ...tracks],
    });
    this.persistQueue();
  }

  playAt(index: number): void {
    const { queue, currentIndex } = usePlayerStore.getState();
    if (!queue[index]) return;
    if (index === currentIndex) {
      this.play();
      return;
    }
    this.loadAt(index, true);
  }

  play(): void {
    const state = usePlayerStore.getState();
    const track = selectCurrentTrack(state);
    if (!track) return;
    if (state.status === 'playing' && this.audio && !this.audio.paused && !this.audio.ended && !this.audio.error) return;
    if (state.status === 'error' || !this.audio?.src) {
      this.loadAt(state.currentIndex, true);
      return;
    }
    // Playing an ended track restarts it, so that is a new listen.
    if (this.audio.ended) this.playTracker.begin(track);
    usePlayerStore.setState({ status: 'loading', playbackError: undefined });
    this.startPlayRequest();
  }

  pause(): void {
    ++this.playAttempt;
    this.audio?.pause();
    if (usePlayerStore.getState().status !== 'idle') {
      usePlayerStore.setState({ status: 'paused' });
      updateMediaPlaybackState('paused');
    }
  }

  toggle(): void {
    const { status } = usePlayerStore.getState();
    if (status === 'playing' || status === 'loading') this.pause();
    else this.play();
  }

  next(): void {
    const { currentIndex, queue, repeatMode } = usePlayerStore.getState();
    if (currentIndex < queue.length - 1) this.loadAt(currentIndex + 1, true);
    else if (repeatMode === 'all' && queue.length > 0) this.loadAt(0, true);
  }

  previous(): void {
    const { currentIndex, currentTime } = usePlayerStore.getState();
    if (currentTime > 3 || currentIndex === 0) this.seekTo(0);
    else this.loadAt(currentIndex - 1, true);
  }

  seekTo(time: number): void {
    if (!selectCurrentTrack(usePlayerStore.getState())) return;
    const audio = this.activeDeck();
    const { duration } = usePlayerStore.getState();
    const position = clamp(time, 0, duration > 0 ? duration : Number.MAX_SAFE_INTEGER);
    this.playTracker.seek(position);
    audio.currentTime = position;
    usePlayerStore.setState({ currentTime: position });
    updateMediaPosition(position, duration);
  }

  setVolume(volume: number): void {
    const normalized = clamp(volume, 0, 1);
    if (normalized > 0) this.lastNonZeroVolume = normalized;
    usePlayerStore.setState({ volume: normalized, muted: false });
    this.applyVolume();
    try {
      localStorage.setItem('yama-player-volume', String(normalized));
    } catch {
      // Playback still works when storage is unavailable.
    }
  }

  toggleMute(): void {
    if (usePlayerStore.getState().volume === 0) {
      this.setVolume(this.lastNonZeroVolume);
      return;
    }
    usePlayerStore.setState((state) => ({ muted: !state.muted }));
    this.applyVolume();
  }

  clearQueue(): void {
    ++this.playAttempt;
    this.audio?.pause();
    this.playTracker.reset();
    usePlayerStore.setState({
      queue: [],
      unshuffledQueue: [],
      currentIndex: -1,
      shuffleEnabled: false,
      repeatMode: 'off',
      status: 'idle',
      currentTime: 0,
      duration: 0,
      playbackError: undefined,
    });
    if (this.audio) {
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    clearPlayerSnapshot();
    clearMediaPosition();
    clearMediaMetadata();
    updateMediaPlaybackState('none');
  }

  toggleQueue(): void {
    usePlayerStore.setState((state) => ({ queueOpen: !state.queueOpen }));
  }

  closeQueue(): void {
    usePlayerStore.setState({ queueOpen: false });
  }
}

export const playerEngine = new PlayerEngine();
