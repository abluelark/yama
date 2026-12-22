import { subsonicApi } from '../api/client';
import { queryClient } from '../api/queryClient';
import type { Song } from '../api/types';
import { playsAlbumInOrder } from '../loudness/gain';
import type { LoudnessMode } from '../loudness/gain';
import { leveler } from '../loudness/leveler';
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
import { clearPlayerSnapshot, savePlayerPosition, savePlayerSnapshot } from './persistence';
import { PlayTracker } from './playTracker';
import { followingIndex, insertNext, moveEntry, removeAt } from './queue';
import type { QueueState } from './queue';
import { RECEPTION_STORAGE_KEY, selectCurrentTrack, usePlayerStore } from './store';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

/** Buffer the next song once this little of the current one is left. */
const PRELOAD_SECONDS = 30;
/** Time the change to the next song once this little is left; timeupdate only fires about 4 times a second. */
const HANDOFF_WINDOW_SECONDS = 0.75;
/** Start the next song this early, about how long a buffered element takes to be heard. */
const HANDOFF_LEAD_SECONDS = 0.02;
const SAVE_POSITION_SECONDS = 5;

/**
 * All HTMLAudioElement ownership and events live here, not in React components.
 *
 * Two elements ("decks") take turns, so the next song is already buffered when the current one
 * ends. Radio always uses the first deck, because reception effects bind to one element for good.
 */
class PlayerEngine {
  private readonly decks: HTMLAudioElement[] = [];
  /** The deck being heard. Events from the other deck are ignored. */
  private audio?: HTMLAudioElement;
  private readonly gains = new Map<HTMLAudioElement, number>();
  private gainRamp?: number;
  private preloaded?: { audio: HTMLAudioElement; songId: string };
  private handoffTimer?: number;
  /** Set when the browser only allows sound from an element the listener started, as iOS does. */
  private singleDeck = false;
  /** Where to start once the song's metadata has loaded. */
  private resumeAt = 0;
  private savedPosition = 0;
  private readonly playTracker = new PlayTracker();
  private playAttempt = 0;
  private lastNonZeroVolume = 0.8;
  private readonly reception = new Reception(() => this.deck(0));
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
    window.addEventListener('pagehide', () => {
      this.persistQueue();
      this.persistPosition();
    });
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

  private persistPosition(): void {
    const state = usePlayerStore.getState();
    const track = selectCurrentTrack(state);
    if (!track || state.mode === 'radio') return;
    this.savedPosition = state.currentTime;
    savePlayerPosition(track.id, state.currentTime);
  }

  private deck(index: number): HTMLAudioElement {
    while (this.decks.length <= index) this.decks.push(this.createDeck());
    return this.decks[index];
  }

  private createDeck(): HTMLAudioElement {
    const audio = new Audio();
    audio.preload = 'metadata';
    const whenActive = (handler: () => void) => () => {
      if (audio === this.audio) handler();
    };
    audio.addEventListener('playing', whenActive(this.onPlaying));
    audio.addEventListener('pause', whenActive(this.onPause));
    audio.addEventListener('timeupdate', whenActive(this.onTimeUpdate));
    audio.addEventListener('durationchange', whenActive(this.onDurationChange));
    audio.addEventListener('loadedmetadata', whenActive(this.onDurationChange));
    audio.addEventListener('ended', whenActive(this.onEnded));
    audio.addEventListener('error', whenActive(this.onError));
    return audio;
  }

  private activeDeck(): HTMLAudioElement {
    this.audio ??= this.deck(0);
    return this.audio;
  }

  private unload(audio: HTMLAudioElement): void {
    audio.pause();
    if (!audio.src) return;
    audio.removeAttribute('src');
    audio.load();
  }

  private dropPreloaded(): void {
    window.clearTimeout(this.handoffTimer);
    this.handoffTimer = undefined;
    if (this.preloaded) this.unload(this.preloaded.audio);
    this.preloaded = undefined;
  }

  /** Buffers the next song near the end of this one, and times the change so there is no gap. */
  private prepareNext(): void {
    const audio = this.audio;
    if (!audio || this.singleDeck) return;
    const { queue, currentIndex, repeatMode } = usePlayerStore.getState();
    const index = repeatMode === 'one' ? undefined : followingIndex(queue.length, currentIndex, repeatMode);
    const next = index === undefined ? undefined : queue[index];
    // The queue, shuffle, or repeat mode may have changed since the next song was buffered.
    if (this.preloaded && this.preloaded.songId !== next?.id) this.dropPreloaded();
    const remaining = audio.duration - audio.currentTime;
    if (!next || !Number.isFinite(remaining)) return;

    if (!this.preloaded && remaining < PRELOAD_SECONDS) {
      const other = this.deck(audio === this.deck(0) ? 1 : 0);
      other.preload = 'auto';
      other.src = subsonicApi.stream(next.id);
      other.load();
      this.preloaded = { audio: other, songId: next.id };
    }
    if (this.preloaded && this.handoffTimer === undefined && !audio.paused && remaining < HANDOFF_WINDOW_SECONDS) {
      const delay = Math.max(0, remaining / audio.playbackRate - HANDOFF_LEAD_SECONDS);
      this.handoffTimer = window.setTimeout(this.handOff, delay * 1000);
    }
  }

  /** Starts the buffered song just before the current one ends; `onEnded` covers anything unusual. */
  private handOff = (): void => {
    this.handoffTimer = undefined;
    const audio = this.audio;
    const next = this.preloaded;
    if (!audio || !next || audio.paused || this.radio) return;
    // The listener may have sought back, or the next song may still be loading.
    if (audio.duration - audio.currentTime > 0.15 || next.audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
    const { queue, currentIndex, duration, repeatMode } = usePlayerStore.getState();
    const index = repeatMode === 'one' ? undefined : followingIndex(queue.length, currentIndex, repeatMode);
    if (index === undefined || queue[index].id !== next.songId) return;
    this.playTracker.progress(audio.duration, duration);
    this.loadAt(index, true, { finishing: true });
  };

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
    this.persistPosition();
    if (usePlayerStore.getState().status !== 'playing') return;
    usePlayerStore.setState({ status: 'paused' });
    updateMediaPlaybackState('paused');
  };

  private onTimeUpdate = (): void => {
    if (!this.audio) return;
    // Until the saved position is reached, the element still reports the start of the song.
    if (this.resumeAt > 0) return;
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
    if (Math.abs(currentTime - this.savedPosition) >= SAVE_POSITION_SECONDS) this.persistPosition();
    this.prepareNext();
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
    if (this.resumeAt > 0 && this.audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      this.audio.currentTime = this.resumeAt;
      this.resumeAt = 0;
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
      return;
    }
    const next = followingIndex(queue.length, currentIndex, repeatMode);
    if (next !== undefined) {
      this.loadAt(next, true);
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
    const { volume, muted } = usePlayerStore.getState();
    // Touch devices use hardware volume. A saved level would be stuck there without a slider.
    const listener = window.matchMedia('(pointer: coarse)').matches ? 1 : muted ? 0 : volume;
    for (const [index, audio] of this.decks.entries()) {
      const level = clamp(listener * (this.gains.get(audio) ?? 1), 0, 1);
      if (index === 0 && this.reception.routed) {
        // Routed through Web Audio, the radio noise must follow the volume too.
        audio.volume = 1;
        this.reception.setVolume(level);
      } else {
        audio.volume = level;
      }
    }
  }

  private levelFor(track: Song): number {
    const { queue, shuffleEnabled } = usePlayerStore.getState();
    return leveler.gain(track, playsAlbumInOrder(queue, shuffleEnabled));
  }

  /** Eases the current song to its level, for a measurement that arrives while it plays. */
  private easeGain(target: number): void {
    window.clearInterval(this.gainRamp);
    const audio = this.audio;
    if (!audio) return;
    this.gainRamp = window.setInterval(() => {
      const gain = this.gains.get(audio) ?? 1;
      const done = audio !== this.audio || Math.abs(target - gain) < 0.01;
      if (audio === this.audio) this.gains.set(audio, done ? target : gain + (target - gain) * 0.15);
      if (done) window.clearInterval(this.gainRamp);
      this.applyVolume();
    }, 50);
  }

  /** Measures this song and then the next, when their levels are not known yet. */
  private async measureAround(track: Song): Promise<void> {
    const isCurrent = () => !this.radio && selectCurrentTrack(usePlayerStore.getState())?.id === track.id;
    await leveler.prepare(track);
    if (!isCurrent()) return;
    this.easeGain(this.levelFor(track));
    const { queue, currentIndex, repeatMode } = usePlayerStore.getState();
    const next = followingIndex(queue.length, currentIndex, repeatMode);
    if (next !== undefined) await leveler.prepare(queue[next]);
  }

  setLoudnessMode(mode: LoudnessMode): void {
    leveler.setMode(mode);
    const track = selectCurrentTrack(usePlayerStore.getState());
    if (!track || this.radio) return;
    this.easeGain(this.levelFor(track));
    if (usePlayerStore.getState().status === 'playing') void this.measureAround(track);
  }

  private startPlayRequest(onBlocked?: () => void): void {
    const audio = this.activeDeck();
    const attempt = ++this.playAttempt;
    void audio.play().then(() => {
      if (attempt !== this.playAttempt || audio.paused || audio.ended || audio.error) return;
      usePlayerStore.setState({ status: 'playing', playbackError: undefined });
      updateMediaPlaybackState('playing');
    }).catch((error: unknown) => {
      if (attempt !== this.playAttempt || (error instanceof DOMException && error.name === 'AbortError')) return;
      const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
      if (blocked && onBlocked) {
        onBlocked();
        return;
      }
      const message = blocked
        ? 'Your browser blocked playback. Press play to try again.'
        : 'This track could not be played.';
      usePlayerStore.setState({ status: 'error', playbackError: message });
      updateMediaPlaybackState('none');
    });
  }

  /**
   * Makes the entry at `index` current. `position` resumes partway into a song. `finishing` lets
   * the previous song play out its last moments while the next, already buffered one starts.
   */
  private loadAt(
    index: number,
    autoplay: boolean,
    { position = 0, finishing = false }: { position?: number; finishing?: boolean } = {},
  ): void {
    const state = usePlayerStore.getState();
    const track = state.queue[index];
    if (!track) return;

    ++this.playAttempt;
    window.clearInterval(this.gainRamp);
    const radio = state.mode === 'radio';
    const previous = this.activeDeck();
    const buffered = !radio && position === 0 && this.preloaded?.songId === track.id && !this.preloaded.audio.error
      ? this.preloaded.audio
      : undefined;
    if (buffered) {
      window.clearTimeout(this.handoffTimer);
      this.handoffTimer = undefined;
      this.preloaded = undefined;
    } else {
      this.dropPreloaded();
    }
    const audio = radio ? this.deck(0) : buffered ?? previous;
    this.audio = audio;
    if (audio !== previous && !finishing) this.unload(previous);

    const instant = autoplay && buffered !== undefined && buffered.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    usePlayerStore.setState({
      currentIndex: index,
      status: instant ? 'playing' : autoplay ? 'loading' : 'paused',
      currentTime: position,
      duration: buffered && Number.isFinite(buffered.duration) ? buffered.duration : track.duration ?? 0,
      playbackError: undefined,
    });
    this.resumeAt = radio ? 0 : position;
    this.persistQueue();
    this.persistPosition();
    clearMediaPosition();
    if (radio) updateRadioMetadata(track, stationName(track), 'Live', stationName(track));
    else updateMediaMetadata(track);
    updateMediaPlaybackState(instant ? 'playing' : autoplay ? 'none' : 'paused');

    if (radio) {
      audio.pause();
      this.playTracker.reset();
      if (autoplay) this.reception.beginTune();
      this.pendingLive = true;
      this.gains.set(audio, 1);
      // The original file is served with byte ranges, so the live position is reachable at once.
      audio.src = subsonicApi.stream(track.id, { raw: true });
      audio.load();
      this.loadGuide(track);
    } else {
      this.pendingLive = false;
      this.playTracker.begin(track);
      this.playTracker.seek(position);
      this.gains.set(audio, this.levelFor(track));
      if (!buffered) {
        audio.pause();
        audio.src = subsonicApi.stream(track.id);
        audio.load();
      }
    }
    this.applyVolume();
    if (!autoplay) return;
    this.startPlayRequest(buffered && (() => {
      // This browser will not start a second element by itself, so go back to using one.
      this.singleDeck = true;
      this.audio = previous;
      this.unload(buffered);
      this.loadAt(index, true);
    }));
    if (!radio) void this.measureAround(track);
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

  private editQueue(edit: (state: QueueState) => QueueState): void {
    const { mode, queue, unshuffledQueue, currentIndex, shuffleEnabled } = usePlayerStore.getState();
    if (mode === 'radio') return;
    usePlayerStore.setState(edit({ queue, unshuffledQueue, currentIndex, shuffleEnabled }));
    this.persistQueue();
  }

  /** Queue tracks right after the current one. With nothing queued, or on the radio, just play them. */
  playNext(tracks: Song[]): void {
    if (tracks.length === 0) return;
    if (this.radio || !selectCurrentTrack(usePlayerStore.getState())) this.playTracks(tracks);
    else this.editQueue((state) => insertNext(state, tracks));
  }

  removeFromQueue(index: number): void {
    this.editQueue((state) => removeAt(state, index));
  }

  moveInQueue(from: number, to: number): void {
    this.editQueue((state) => moveEntry(state, from, to));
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
      // After a refresh or a lost connection, continue where the song was left.
      const position = state.currentTime < state.duration ? state.currentTime : 0;
      this.loadAt(state.currentIndex, true, { position });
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
    this.persistPosition();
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
    // A song restored after a refresh has nothing loaded yet; it starts here once played.
    if (this.resumeAt > 0) this.resumeAt = position;
    else if (audio.src) audio.currentTime = position;
    usePlayerStore.setState({ currentTime: position });
    this.persistPosition();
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
    window.clearInterval(this.gainRamp);
    this.dropPreloaded();
    this.resumeAt = 0;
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
    if (this.audio) this.unload(this.audio);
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
