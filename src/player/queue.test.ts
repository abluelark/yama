import { describe, expect, it } from 'vitest';
import type { Song } from '../api/types';
import { followingIndex, insertNext, moveEntry, removeAt } from './queue';
import type { QueueState } from './queue';

const songs = (ids: string): Song[] => [...ids].map((id) => ({ id, title: id }));
const ids = (list: Song[]) => list.map(({ id }) => id).join('');
const state = (queue: string, currentIndex: number, unshuffled?: string): QueueState => ({
  queue: songs(queue),
  unshuffledQueue: songs(unshuffled ?? queue),
  currentIndex,
  shuffleEnabled: unshuffled !== undefined,
});
const summary = (value: QueueState) => [ids(value.queue), ids(value.unshuffledQueue), value.currentIndex];

describe('queue edits', () => {
  it('inserts after the current track in both orders', () => {
    expect(summary(insertNext(state('abc', 1), songs('xy')))).toEqual(['abxyc', 'abxyc', 1]);
    expect(summary(insertNext(state('cab', 0, 'abc'), songs('x')))).toEqual(['cxab', 'abcx', 0]);
  });

  it('removes a track and keeps the current one playing', () => {
    expect(summary(removeAt(state('abc', 2), 0))).toEqual(['bc', 'bc', 1]);
    expect(summary(removeAt(state('abc', 0), 2))).toEqual(['ab', 'ab', 0]);
    expect(summary(removeAt(state('cab', 0, 'abc'), 1))).toEqual(['cb', 'bc', 0]);
  });

  it('never removes the current track, or one that does not exist', () => {
    const before = state('abc', 1);
    expect(removeAt(before, 1)).toBe(before);
    expect(removeAt(before, 9)).toBe(before);
  });

  it('follows the current track by place when it is queued twice', () => {
    expect(summary(moveEntry(state('aba', 2), 0, 1))).toEqual(['baa', 'baa', 2]);
    expect(summary(moveEntry(state('aba', 2), 2, 0))).toEqual(['aab', 'aab', 0]);
    expect(summary(removeAt(state('aba', 2), 0))).toEqual(['ba', 'ba', 1]);
  });

  it('keeps the original order when a shuffled queue is reordered', () => {
    expect(summary(moveEntry(state('cab', 0, 'abc'), 2, 1))).toEqual(['cba', 'abc', 0]);
  });
});

describe('followingIndex', () => {
  it.each([
    [3, 0, 'off', 1],
    [3, 2, 'off', undefined],
    [3, 2, 'all', 0],
    [3, 1, 'one', 1],
    [0, -1, 'all', undefined],
  ] as const)('of %i tracks at %i with repeat %s is %s', (length, current, repeat, expected) => {
    expect(followingIndex(length, current, repeat)).toBe(expected);
  });
});
