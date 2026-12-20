import type { StructuredLyrics } from '../api/types';

/** What a station broadcasts over one stretch of its file. */
export type GuideKind = 'song' | 'ad' | 'news' | 'talk' | 'jingle' | 'other';

export interface GuideItem {
  /** Seconds from the start of the station's file. */
  start: number;
  kind: GuideKind;
  artist?: string;
  title?: string;
}

const KINDS: readonly GuideKind[] = ['song', 'ad', 'news', 'talk', 'jingle'];
const LINE = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)\t([^\t]*)(?:\t([^\t]*))?(?:\t([^\t]*))?$/;

/**
 * A station's running order, embedded in its lyrics tag as one line per item:
 * `H:MM:SS.s <TAB> kind <TAB> artist <TAB> title`. The server trims each line, so trailing empty
 * fields may be missing. Lines in any other format are ignored, so ordinary lyrics yield no guide.
 */
export function parseGuide(lyrics: StructuredLyrics[]): GuideItem[] {
  for (const entry of lyrics) {
    if (entry.synced) continue;
    const items: GuideItem[] = [];
    for (const { value } of entry.line ?? []) {
      const match = LINE.exec(value.trim());
      if (!match) continue;
      const [, hours, minutes, seconds, kind, artist, title] = match;
      items.push({
        start: Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds),
        kind: (KINDS as readonly string[]).includes(kind) ? (kind as GuideKind) : 'other',
        artist: artist?.trim() || undefined,
        title: title?.trim() || undefined,
      });
    }
    if (items.length > 0) return items.sort((left, right) => left.start - right.start);
  }
  return [];
}

/** Index of the item on air at `position` seconds, or -1 before the first item. */
export function guideIndexAt(guide: readonly GuideItem[], position: number): number {
  let low = 0;
  let high = guide.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (guide[middle].start <= position) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

/** The next song after `index` (breaks are skipped), wrapping around the end of the file. */
export function nextSong(guide: readonly GuideItem[], index: number): GuideItem | undefined {
  for (let step = 1; step <= guide.length; step += 1) {
    const item = guide[(index + step) % guide.length];
    if (item.kind === 'song' && item.title) return item;
  }
  return undefined;
}

const KIND_LABELS: Record<GuideKind, string> = {
  song: 'Music',
  ad: 'Commercial break',
  news: 'News',
  talk: 'On the air',
  jingle: 'Station ID',
  other: 'On the air',
};

/** What to show for an item: its own title, or a label for breaks that have none. */
export function describeItem(item: GuideItem | undefined, stationName: string): { title: string; subtitle: string } {
  if (!item) return { title: stationName, subtitle: 'Live' };
  if (item.title) return { title: item.title, subtitle: item.artist ?? stationName };
  return { title: KIND_LABELS[item.kind], subtitle: stationName };
}
