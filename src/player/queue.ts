import type { Song } from '../api/types';

/** The parts of the player state that queue edits change together. */
export interface QueueState {
  queue: Song[];
  /** The order to return to when shuffle is turned off; only meaningful while shuffle is on. */
  unshuffledQueue: Song[];
  currentIndex: number;
  shuffleEnabled: boolean;
}

function original(state: QueueState): Song[] {
  return state.shuffleEnabled && state.unshuffledQueue.length > 0 ? state.unshuffledQueue : state.queue;
}

/** Insert tracks right after the current one, in both the shuffled and the original order. */
export function insertNext(state: QueueState, tracks: Song[]): QueueState {
  const { queue, currentIndex } = state;
  const currentId = queue[currentIndex]?.id;
  const order = original(state);
  const place = order.findIndex((track) => track.id === currentId);
  const originalIndex = !state.shuffleEnabled ? currentIndex + 1 : place >= 0 ? place + 1 : order.length;
  return {
    ...state,
    queue: [...queue.slice(0, currentIndex + 1), ...tracks, ...queue.slice(currentIndex + 1)],
    unshuffledQueue: [...order.slice(0, originalIndex), ...tracks, ...order.slice(originalIndex)],
  };
}

/** Remove one entry. The current track stays, since removing it would have to stop or skip playback. */
export function removeAt(state: QueueState, index: number): QueueState {
  const { queue, currentIndex } = state;
  const removed = queue[index];
  if (!removed || index === currentIndex) return state;
  const next = queue.filter((_, position) => position !== index);
  const order = [...original(state)];
  const place = order.findIndex((track) => track.id === removed.id);
  if (place >= 0) order.splice(place, 1);
  return {
    ...state,
    queue: next,
    unshuffledQueue: state.shuffleEnabled ? order : [...next],
    currentIndex: index < currentIndex ? currentIndex - 1 : currentIndex,
  };
}

/** Move an item, so that it ends up at `to`. */
export function moveItem<Item>(items: readonly Item[], from: number, to: number): Item[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Move one entry. The current track is followed by place, since a track may be queued twice. */
export function moveEntry(state: QueueState, from: number, to: number): QueueState {
  const { queue, currentIndex } = state;
  if (from === to || !queue[from] || !queue[to]) return state;
  const next = moveItem(queue, from, to);
  const places = moveItem(queue.map((_, index) => index), from, to);
  return {
    ...state,
    queue: next,
    unshuffledQueue: state.shuffleEnabled ? state.unshuffledQueue : [...next],
    currentIndex: places.indexOf(currentIndex),
  };
}

/** The entry that plays when the current one ends by itself, or undefined when playback stops there. */
export function followingIndex(queueLength: number, currentIndex: number, repeatMode: 'off' | 'all' | 'one'): number | undefined {
  if (queueLength === 0 || currentIndex < 0) return undefined;
  if (repeatMode === 'one') return currentIndex;
  if (currentIndex + 1 < queueLength) return currentIndex + 1;
  return repeatMode === 'all' ? 0 : undefined;
}
