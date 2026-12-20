import { subsonicApi } from '../api/client';
import { queryClient } from '../api/queryClient';
import type { Song } from '../api/types';
import { describeItem, guideIndexAt } from '../radio/guide';
import { guideQuery, stationKey, stationName } from '../radio/library';
import { LIVE_TOLERANCE_SECONDS, livePosition } from '../radio/live';
import { Reception } from '../radio/reception';
import type { ReceptionMode } from '../radio/reception';
import { shuffled } from '../utils/shuffle';
import {
  clearMediaMetadata,
  clearMediaPosition,
  registerMediaActions,
  updateMediaMetadata,
  updateMediaPlaybackState,
  updateMediaPosition,
  updateRadioMetadata,
} from './mediaSession';
import { clearPlayerSnapshot, savePlayerSnapshot } from './persistence';
import { PlayTracker } from './playTracker';
import { RECEPTION_STORAGE_KEY, selectCurrentTrack, usePlayerStore } from './store';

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
  private readonly reception = new Reception(() => this.activeDeck());
  /** Set when a station loads: it jumps to its live position once its duration is known. */
  private pendingLive = false;
  private guideIndex = -1;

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
    const restored = selectCurrentTrack(usePlayerStore.getState());
    if (usePlayerStore.getState().mode === 'radio' && restored) this.loadGuide(restored);
  }

  private get radio(): boolean {
    return usePlayerStore.getState().mode === 'radio';
  }

  /** The server's duration first, so the player and the station list agree on what is on air. */
  private stationDuration(): number {
    const reported = selectCurrentTrack(usePlayerStore.getState())?.duration;
    if (reported && reported > 0) return reported;
    const audio = this.audio;
    return audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  }

  /** Jump to what the station is broadcasting right now, unless already there. */
  private syncToLive(): void {
    const audio = this.audio;
    const station = selectCurrentTrack(usePlayerStore.getState());
    const duration = this.stationDuration();
    if (!audio || !station || !(duration > 0)) return;
    const live = livePosition(stationKey(station), duration);
    if (Math.abs(audio.currentTime - live) > LIVE_TOLERANCE_SECONDS) audio.currentTime = live;
  }

  /** Keep the OS media controls showing the item on air. */
  private updateRadioNow(force = false): void {
    const state = usePlayerStore.getState();
    const station = selectCurrentTrack(state);
    if (state.mode !== 'radio' || !station) return;
    const index = guideIndexAt(state.radioGuide, state.currentTime);
    if (!force && index === this.guideIndex) return;
    this.guideIndex = index;
    const name = stationName(station);
    const { title, subtitle } = describeItem(state.radioGuide[index], name);
    updateRadioMetadata(station, title, subtitle, name);
  }

  private loadGuide(station: Song): void {
    usePlayerStore.setState({ radioGuide: [] });
    this.guideIndex = -1;
    void queryClient.fetchQuery(guideQuery(station.id)).then((guide) => {
      if (selectCurrentTrack(usePlayerStore.getState())?.id !== station.id) return;
      usePlayerStore.setState({ radioGuide: guide });
      this.updateRadioNow(true);
    }).catch(() => {
      // A station without a running order still plays; it just shows its name.
    });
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
      ...(state.mode === 'radio' ? { mode: 'radio' as const } : {}),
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
    this.reception.setPlaying(true);
    this.reception.endTune();
    usePlayerStore.setState({ status: 'playing', playbackError: undefined });
    updateMediaPlaybackState('playing');
  };

  private onPause = (): void => {
    if (!this.audio?.paused || this.audio.ended || this.audio.error) return;
    this.reception.setPlaying(false);
    if (usePlayerStore.getState().status !== 'playing') return;
    usePlayerStore.setState({ status: 'paused' });
    updateMediaPlaybackState('paused');
  };

  private onTimeUpdate = (): void => {
    if (!this.audio) return;
    const currentTime = this.audio.currentTime;
    if (this.radio) {
      // Live: nothing is scrobbled and there is no position to report.
      usePlayerStore.setState({ currentTime });
      this.updateRadioNow();
      return;
    }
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
    if (this.radio) {
      if (this.pendingLive && duration > 0) {
        this.pendingLive = false;
        this.syncToLive();
      }
      return;
    }
    updateMediaPosition(this.audio.currentTime, duration);
  };

  private onEnded = (): void => {
    if (!this.audio?.ended || this.audio.error) return;
    if (this.radio) {
      // The station's broadcast loops: its end runs straight into its start.
      this.audio.currentTime = 0;
      this.startPlayRequest();
      return;
    }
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
    const { volume, muted } = usePlayerStore.getState();
    // Touch devices use hardware volume. A saved level would be stuck there without a slider.
    const level = window.matchMedia('(pointer: coarse)').matches
      ? clamp(this.trackGain, 0, 1)
      : clamp(muted ? 0 : volume * this.trackGain, 0, 1);
    if (this.reception.routed) {
      // Routed through Web Audio, the radio noise must follow the volume too.
      this.audio.volume = 1;
      this.reception.setVolume(level);
    } else {
      this.audio.volume = level;
    }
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
    const radio = state.mode === 'radio';
    if (radio) updateRadioMetadata(track, stationName(track), 'Live', stationName(track));
    else updateMediaMetadata(track);
    updateMediaPlaybackState(autoplay ? 'none' : 'paused');

    const audio = this.activeDeck();
    audio.pause();
    if (radio) {
      this.playTracker.reset();
      if (autoplay) this.reception.beginTune();
      this.pendingLive = true;
      // The original file is served with byte ranges, so the live position is reachable at once.
      audio.src = subsonicApi.stream(track.id, { raw: true });
      this.loadGuide(track);
    } else {
      this.pendingLive = false;
      this.playTracker.begin(track);
      audio.src = subsonicApi.stream(track.id);
    }
    audio.load();
    this.applyVolume();
    if (autoplay) this.startPlayRequest();
  }

  playTracks(tracks: Song[], startIndex = 0): void {
    if (tracks.length === 0) return;
    this.leaveRadio();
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

  /** Library playback is always Hi-Fi. */
  private leaveRadio(): void {
    if (!this.radio) return;
    usePlayerStore.setState({ mode: 'library', radioGuide: [] });
    this.pendingLive = false;
    this.reception.configure(usePlayerStore.getState().reception, false);
  }

  /** Tune to a station: the queue becomes the station list, and next/previous change station. */
  playStation(stations: Song[], index: number): void {
    const station = stations[index];
    if (!station) return;
    const state = usePlayerStore.getState();
    const same = state.mode === 'radio' && selectCurrentTrack(state)?.id === station.id;
    usePlayerStore.setState({ mode: 'radio', queue: [...stations], unshuffledQueue: [], currentIndex: index, playbackError: undefined });
    this.reception.configure(state.reception, true);
    this.applyVolume();
    if (same && this.audio?.src) {
      this.persistQueue();
      this.play();
      return;
    }
    this.loadAt(index, true);
  }

  setReception(mode: ReceptionMode): void {
    usePlayerStore.setState({ reception: mode });
    try {
      localStorage.setItem(RECEPTION_STORAGE_KEY, mode);
    } catch {
      // The choice still applies to this session when storage is unavailable.
    }
    this.reception.configure(mode, this.radio);
    this.applyVolume();
  }

  shuffleTracks(tracks: Song[], startIndex = 0): void {
    usePlayerStore.setState({ shuffleEnabled: true });
    this.playTracks(tracks, startIndex);
  }

  toggleShuffle(): void {
    if (this.radio) return;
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
    if (this.radio) return;
    usePlayerStore.setState((state) => ({
      repeatMode: state.repeatMode === 'off' ? 'all' : state.repeatMode === 'all' ? 'one' : 'off',
    }));
    this.persistQueue();
  }

  addToQueue(tracks: Song[]): void {
    if (tracks.length === 0) return;
    if (this.radio) {
      // Adding music ends the radio session: the tracks become a new, paused library queue.
      ++this.playAttempt;
      this.audio?.pause();
      if (this.audio) {
        this.audio.removeAttribute('src');
        this.audio.load();
      }
      this.leaveRadio();
      usePlayerStore.setState({ queue: [], unshuffledQueue: [], currentIndex: -1 });
    }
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
    if (state.mode === 'radio') {
      // A station keeps broadcasting while paused, so playback resumes live, not where it stopped.
      this.reception.configure(state.reception, true);
      this.applyVolume();
      if (state.status === 'error' || !this.audio?.src) {
        this.loadAt(state.currentIndex, true);
        return;
      }
      this.syncToLive();
      usePlayerStore.setState({ status: 'loading', playbackError: undefined });
      this.startPlayRequest();
      return;
    }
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
    const { currentIndex, queue, repeatMode, mode } = usePlayerStore.getState();
    if (mode === 'radio') {
      if (queue.length > 1) this.loadAt((currentIndex + 1) % queue.length, true);
      return;
    }
    if (currentIndex < queue.length - 1) this.loadAt(currentIndex + 1, true);
    else if (repeatMode === 'all' && queue.length > 0) this.loadAt(0, true);
  }

  previous(): void {
    const { currentIndex, currentTime, mode, queue } = usePlayerStore.getState();
    if (mode === 'radio') {
      if (queue.length > 1) this.loadAt((currentIndex - 1 + queue.length) % queue.length, true);
      return;
    }
    if (currentTime > 3 || currentIndex === 0) this.seekTo(0);
    else this.loadAt(currentIndex - 1, true);
  }

  seekTo(time: number): void {
    if (this.radio || !selectCurrentTrack(usePlayerStore.getState())) return;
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
    this.leaveRadio();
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
