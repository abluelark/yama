import { describe, expect, it } from 'vitest';
import type { StructuredLyrics } from '../api/types';
import { describeItem, guideIndexAt, nextSong, parseGuide } from './guide';
import { livePosition } from './live';

// The iOS app must agree with both: ios/YamaTests/RadioTests.swift uses the same values.

describe('livePosition', () => {
  it.each([
    ['KYMA 98.7 FM', 14400, 1_766_361_600_123, 1912.123],
    ['Café Radio', 7262.9, 1_766_361_600_999, 1945.999],
    ['日本ラジオ', 3600, 1_700_000_000_500, 1589.5],
  ])('puts %s at the same moment as the iOS app', (key, duration, now, position) => {
    expect(livePosition(key, duration, now)).toBeCloseTo(position, 9);
  });

  it('stays at the start without a duration', () => {
    expect(livePosition('Any', 0, 123_456)).toBe(0);
  });

  it('advances with the clock and wraps at the end of the file', () => {
    const start = livePosition('KYMA', 60, 1_000_000);
    expect(livePosition('KYMA', 60, 1_010_000)).toBeCloseTo((start + 10) % 60, 9);
    expect(livePosition('KYMA', 60, 1_060_000)).toBeCloseTo(start, 9);
  });
});

describe('running order', () => {
  const lyrics: StructuredLyrics[] = [
    { synced: true, line: [{ start: 0, value: '0:00:00.0\tsong\tIgnored\tSynced' }] },
    {
      synced: false,
      line: [
        { value: '0:03:30.5\tad' },
        { value: '0:00:00.0\tsong\tThe Band\tFirst Song' },
        { value: 'not a guide line' },
        { value: '0:04:00.0\tjingle\t\t' },
        { value: '1:00:00.0\tweather\tNobody\tForecast' },
        { value: '0:05:00.0\tsong\tSolo\tSecond Song' },
      ],
    },
  ];
  const guide = parseGuide(lyrics);

  it('parses the unsynced lines in order', () => {
    expect(guide.map(({ start }) => start)).toEqual([0, 210.5, 240, 300, 3600]);
    expect(guide.map(({ kind }) => kind)).toEqual(['song', 'ad', 'jingle', 'song', 'other']);
    expect(guide[0]).toMatchObject({ artist: 'The Band', title: 'First Song' });
    expect(guide[2].artist).toBeUndefined();
  });

  it('finds no guide in ordinary lyrics', () => {
    expect(parseGuide([{ synced: false, line: [{ value: 'Hello darkness, my old friend' }] }])).toEqual([]);
  });

  it('finds what is on air and what is next', () => {
    expect(guideIndexAt(guide, 220)).toBe(1);
    expect(describeItem(guide[1], 'KYMA')).toEqual({ title: 'Commercial break', subtitle: 'KYMA' });
    expect(nextSong(guide, 1)?.title).toBe('Second Song');
    expect(nextSong(guide, 4)?.title).toBe('First Song');
    expect(describeItem(undefined, 'KYMA')).toEqual({ title: 'KYMA', subtitle: 'Live' });
  });
});
