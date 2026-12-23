import { describe, expect, it } from 'vitest';
import type { Song } from '../api/types';
import { knownGain, linearGain, playsAlbumInOrder } from './gain';
import { measureLoudness } from './meter';

function sine(amplitude: number, seconds: number, rate: number, frequency = 1000): Float32Array {
  return Float32Array.from({ length: seconds * rate }, (_, index) => amplitude * Math.sin((2 * Math.PI * frequency * index) / rate));
}

describe('measureLoudness', () => {
  // EBU Tech 3341, case 1: a stereo 1 kHz sine at -23 dBFS measures -23 LUFS.
  it.each([44100, 48000])('measures the EBU reference tone at %i Hz', (rate) => {
    const tone = sine(10 ** (-23 / 20), 20, rate);
    const result = measureLoudness([tone, tone], rate);
    expect(result?.loudness).toBeCloseTo(-23, 1);
    expect(result?.peak).toBeCloseTo(10 ** (-23 / 20), 3);
  });

  // EBU Tech 3341, case 3: quiet passages fall below the relative gate.
  it('ignores quiet passages', () => {
    const rate = 48000;
    const loud = sine(10 ** (-23 / 20), 60, rate);
    const quiet = sine(10 ** (-36 / 20), 10, rate);
    const signal = new Float32Array(quiet.length * 2 + loud.length);
    signal.set(quiet, 0);
    signal.set(loud, quiet.length);
    signal.set(quiet, quiet.length + loud.length);
    expect(measureLoudness([signal, signal], rate)?.loudness).toBeCloseTo(-23, 1);
  });

  it('has no level for silence or a very short sound', () => {
    expect(measureLoudness([new Float32Array(48000)], 48000)).toBeUndefined();
    expect(measureLoudness([sine(0.5, 0.2, 48000)], 48000)).toBeUndefined();
  });
});

describe('gain', () => {
  const tagged: Song = { id: 'a', title: 'A', replayGain: { trackGain: -6, trackPeak: 1, albumGain: -3, albumPeak: 0.9 } };
  const untagged: Song = { id: 'b', title: 'B' };

  it('uses the album gain only while an album plays in order', () => {
    expect(knownGain(tagged, 'automatic', true)).toBeCloseTo(10 ** (-3 / 20));
    expect(knownGain(tagged, 'automatic', false)).toBeCloseTo(10 ** (-6 / 20));
    expect(knownGain(tagged, 'off', true)).toBe(1);
  });

  it('ignores the zeros gonic reports for a missing album gain', () => {
    const song: Song = { ...tagged, replayGain: { trackGain: -6, trackPeak: 1, albumGain: 0, albumPeak: 0 } };
    expect(knownGain(song, 'album', true)).toBeCloseTo(10 ** (-6 / 20));
  });

  it('falls back to a measurement, and is unknown without one', () => {
    expect(knownGain(untagged, 'track', false, { loudness: -10, peak: 1 })).toBeCloseTo(10 ** (-8 / 20));
    expect(knownGain(untagged, 'track', false)).toBeUndefined();
  });

  it('never boosts past the peak', () => {
    expect(linearGain(12, 0.5)).toBe(2);
  });

  it('recognizes an album playing in order', () => {
    const album = ['1', '2'].map((id) => ({ id, title: id, albumId: 'x' }));
    expect(playsAlbumInOrder(album, false)).toBe(true);
    expect(playsAlbumInOrder(album, true)).toBe(false);
    expect(playsAlbumInOrder([...album, untagged], false)).toBe(false);
  });
});
