import type { Song } from '../api/types';
import type { LoudnessMode } from '../loudness/gain';
import type { ReceptionMode } from '../radio/reception';
import { playerEngine } from './engine';

/** Stable public playback API consumed by views and keyboard shortcuts. */
export const player = {
  playTracks: (tracks: Song[], startIndex = 0) => playerEngine.playTracks(tracks, startIndex),
  shuffleTracks: (tracks: Song[], startIndex = 0) => playerEngine.shuffleTracks(tracks, startIndex),
  playStation: (stations: Song[], index: number) => playerEngine.playStation(stations, index),
  setReception: (mode: ReceptionMode) => playerEngine.setReception(mode),
  addToQueue: (tracks: Song[]) => playerEngine.addToQueue(tracks),
  playNext: (tracks: Song[]) => playerEngine.playNext(tracks),
  removeFromQueue: (index: number) => playerEngine.removeFromQueue(index),
  moveInQueue: (from: number, to: number) => playerEngine.moveInQueue(from, to),
  setLoudnessMode: (mode: LoudnessMode) => playerEngine.setLoudnessMode(mode),
  toggleShuffle: () => playerEngine.toggleShuffle(),
  toggleRepeat: () => playerEngine.toggleRepeat(),
  playAt: (index: number) => playerEngine.playAt(index),
  toggle: () => playerEngine.toggle(),
  next: () => playerEngine.next(),
  previous: () => playerEngine.previous(),
  seekTo: (time: number) => playerEngine.seekTo(time),
  setVolume: (volume: number) => playerEngine.setVolume(volume),
  toggleMute: () => playerEngine.toggleMute(),
  toggleQueue: () => playerEngine.toggleQueue(),
  clearQueue: () => playerEngine.clearQueue(),
  closeQueue: () => playerEngine.closeQueue(),
};
