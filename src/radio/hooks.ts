import { useEffect, useMemo, useState } from 'react';
import type { Song } from '../api/types';
import { selectCurrentTrack, usePlayerStore } from '../player/store';
import { describeItem, guideIndexAt, nextSong } from './guide';
import type { GuideItem } from './guide';
import { stationName } from './library';

/** The clock, re-read every `intervalMs` while mounted. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export interface OnAir {
  item?: GuideItem;
  title: string;
  subtitle: string;
  /** Seconds into the current item, and its length (until the next item starts). */
  elapsed: number;
  length: number;
  upNext?: GuideItem;
}

export function onAirAt(guide: readonly GuideItem[], position: number, duration: number, name: string): OnAir {
  const index = guideIndexAt(guide, position);
  const item = guide[index];
  const end = guide[index + 1]?.start ?? duration;
  return {
    item,
    ...describeItem(item, name),
    elapsed: item ? Math.max(0, position - item.start) : 0,
    length: item ? Math.max(0, end - item.start) : 0,
    upNext: index >= 0 ? nextSong(guide, index) : undefined,
  };
}

/** What the tuned station is playing, for the player bar and Now Playing. */
export function useTunedStation(): { station?: Song; onAir?: OnAir } {
  const mode = usePlayerStore((state) => state.mode);
  const station = usePlayerStore(selectCurrentTrack);
  const guide = usePlayerStore((state) => state.radioGuide);
  const currentTime = usePlayerStore((state) => state.currentTime);
  const duration = usePlayerStore((state) => state.duration);
  return useMemo(() => {
    if (mode !== 'radio' || !station) return {};
    return { station, onAir: onAirAt(guide, currentTime, duration || station.duration || 0, stationName(station)) };
  }, [mode, station, guide, currentTime, duration]);
}
