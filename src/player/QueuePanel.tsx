import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Song } from '../api/types';
import { Icon } from '../components/Icon';
import { formatCount, formatTime } from '../utils/format';
import { player } from './controller';
import { moveItem } from './queue';
import { usePlayerStore } from './store';

const SCROLL_EDGE = 40;

interface Drag {
  from: number;
  to: number;
}

/** Reorders by dragging a handle, with a mouse or a finger; the list previews the new order. */
function useReorder(list: React.RefObject<HTMLOListElement | null>) {
  const [drag, setDrag] = useState<Drag>();
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const start = (event: ReactPointerEvent, from: number) => {
    if (event.button !== 0) return;
    event.preventDefault();
    let current: Drag = { from, to: from };
    setDrag(current);
    // Listen on the window: the dragged row moves in the document, which would end a pointer capture.
    const onMove = ({ clientY }: PointerEvent) => {
      const container = list.current;
      if (!container) return;
      const { top, bottom } = container.getBoundingClientRect();
      if (clientY < top + SCROLL_EDGE) container.scrollTop -= 10;
      if (clientY > bottom - SCROLL_EDGE) container.scrollTop += 10;
      const rows = [...container.children].map((row) => row.getBoundingClientRect());
      const over = rows.findIndex((row) => clientY < row.bottom);
      const to = over < 0 ? rows.length - 1 : over;
      if (to === current.to) return;
      current = { from, to };
      setDrag(current);
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', finish);
      stop.current = undefined;
      setDrag(undefined);
    };
    const onUp = () => {
      finish();
      player.moveInQueue(current.from, current.to);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', finish);
    stop.current = finish;
  };

  return { drag, start };
}

export function QueuePanel() {
  const open = usePlayerStore((state) => state.queueOpen);
  const queue = usePlayerStore((state) => state.queue);
  const currentIndex = usePlayerStore((state) => state.currentIndex);
  const listRef = useRef<HTMLOListElement>(null);
  const { drag, start } = useReorder(listRef);
  /** The handle to focus again after a keyboard move put its row somewhere else. */
  const focusHandle = useRef<number>(undefined);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') player.closeQueue();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Open on the current track rather than at the top of a long queue.
  useLayoutEffect(() => {
    if (open) listRef.current?.querySelector('[data-current="true"]')?.scrollIntoView({ block: 'center' });
  }, [open]);

  useLayoutEffect(() => {
    if (focusHandle.current === undefined) return;
    listRef.current?.querySelector<HTMLButtonElement>(`[data-handle="${focusHandle.current}"]`)?.focus();
    focusHandle.current = undefined;
  }, [queue]);

  if (!open) return null;

  const entries: Array<{ track: Song; index: number }> = queue.map((track, index) => ({ track, index }));
  const shown = drag ? moveItem(entries, drag.from, drag.to) : entries;

  const moveWithKeyboard = (event: React.KeyboardEvent, index: number) => {
    const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : index;
    if (to === index || to < 0 || to >= queue.length) return;
    event.preventDefault();
    focusHandle.current = to;
    player.moveInQueue(index, to);
  };

  return (
    <aside
      className="fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[80] flex max-h-[75dvh] w-[min(30rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-white/10 bg-panel/90 shadow-2xl shadow-black/60 backdrop-blur-xl lg:bottom-28 lg:max-h-[65vh]"
      role="dialog"
      aria-label="Play queue"
    >
      <header className="flex items-center justify-between divider-bottom px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Play queue</h2>
          <p className="mt-0.5 text-xs text-muted">{formatCount(queue.length, 'track')}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={player.clearQueue}
            disabled={queue.length === 0}
            className="rounded-full px-3 py-2 text-xs text-muted transition hover:bg-raised hover:text-red-300 disabled:opacity-30"
          >
            Clear
          </button>
          <button type="button" onClick={player.closeQueue} className="rounded-full p-2 text-muted hover:bg-raised hover:text-ink" aria-label="Close queue">
            <Icon name="close" className="size-4" />
          </button>
        </div>
      </header>
      {queue.length === 0 ? <p className="p-6 text-sm text-muted">Play an album to build a queue.</p> : (
        <ol ref={listRef} className={`overflow-y-auto p-2 ${drag ? 'select-none' : ''}`}>
          {shown.map(({ track, index }) => {
            const current = index === currentIndex;
            return (
              <li
                key={`${track.id}-${index}`}
                data-current={current}
                className={`group flex items-center rounded-lg transition-colors hover:bg-raised ${current || drag?.from === index ? 'bg-raised/70' : ''}`}
              >
                <button
                  type="button"
                  data-handle={index}
                  onPointerDown={(event) => start(event, index)}
                  onKeyDown={(event) => moveWithKeyboard(event, index)}
                  className="shrink-0 cursor-grab touch-none rounded-full p-2 text-muted/60 hover:text-ink active:cursor-grabbing"
                  aria-label={`Reorder ${track.title}. Use the up and down arrow keys.`}
                  title="Drag to reorder"
                >
                  <Icon name="grip" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => player.playAt(index)}
                  className="grid min-w-0 flex-1 grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg py-2.5 pr-2 text-left"
                  aria-label={`Play ${track.title}`}
                  aria-current={current ? 'true' : undefined}
                >
                  <span className={`text-right font-mono text-xs ${current ? 'text-accent' : 'text-muted'}`}>
                    {current ? <Icon name="play" className="ml-auto size-3" /> : index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block truncate text-xs font-medium ${current ? 'text-accent' : 'text-ink'}`}>{track.title}</span>
                    <span className="mt-1 block truncate text-[0.68rem] text-muted">{track.displayArtist ?? track.artist}</span>
                  </span>
                  <span className="font-mono text-[0.68rem] text-muted">{formatTime(track.duration)}</span>
                </button>
                <div className="flex shrink-0 items-center pr-1 text-muted">
                  {track.artistId && (
                    <a
                      href={`#/artist/${encodeURIComponent(track.artistId)}`}
                      onClick={player.closeQueue}
                      className="rounded-full p-1.5 hover:text-accent"
                      aria-label={`Show artist: ${track.displayArtist ?? track.artist}`}
                      title="Show artist"
                    >
                      <Icon name="artists" className="size-3.5" />
                    </a>
                  )}
                  {track.albumId && (
                    <a
                      href={`#/album/${encodeURIComponent(track.albumId)}`}
                      onClick={player.closeQueue}
                      className="rounded-full p-1.5 hover:text-accent"
                      aria-label={`Show album: ${track.album ?? track.title}`}
                      title="Show album"
                    >
                      <Icon name="album" className="size-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => player.removeFromQueue(index)}
                    disabled={current}
                    className="rounded-full p-1.5 hover:text-red-300 disabled:invisible"
                    aria-label={`Remove ${track.title} from the queue`}
                    title="Remove from queue"
                  >
                    <Icon name="close" className="size-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
