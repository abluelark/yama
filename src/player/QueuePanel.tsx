import { useEffect } from 'react';
import { Icon } from '../components/Icon';
import { formatTime } from '../utils/format';
import { player } from './controller';
import { usePlayerStore } from './store';

export function QueuePanel() {
  const open = usePlayerStore((state) => state.queueOpen);
  const queue = usePlayerStore((state) => state.queue);
  const currentIndex = usePlayerStore((state) => state.currentIndex);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') player.closeQueue();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <aside
      className="fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[80] flex max-h-[75dvh] w-[min(30rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-white/10 bg-panel/90 shadow-2xl shadow-black/60 backdrop-blur-xl lg:bottom-28 lg:max-h-[65vh]"
      role="dialog"
      aria-label="Play queue"
    >
      <header className="flex items-center justify-between divider-bottom px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Play queue</h2>
          <p className="mt-0.5 text-xs text-muted">{queue.length} tracks</p>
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
        <ol className="overflow-y-auto p-2">
          {queue.map((track, index) => (
            <li
              key={`${track.id}-${index}`}
              className={`flex items-center rounded-lg transition hover:bg-raised ${index === currentIndex ? 'bg-raised/70' : ''}`}
            >
              <button
                type="button"
                onClick={() => player.playAt(index)}
                className="grid min-w-0 flex-1 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-2.5 text-left"
                aria-label={`Play ${track.title}`}
                aria-current={index === currentIndex ? 'true' : undefined}
              >
                <span className={`text-right font-mono text-xs ${index === currentIndex ? 'text-accent' : 'text-muted'}`}>
                  {index === currentIndex ? <Icon name="play" className="ml-auto size-3" /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-xs font-medium ${index === currentIndex ? 'text-accent' : 'text-ink'}`}>{track.title}</span>
                  <span className="mt-1 block truncate text-[0.68rem] text-muted">{track.displayArtist ?? track.artist}</span>
                </span>
                <span className="font-mono text-[0.68rem] text-muted">{formatTime(track.duration)}</span>
              </button>
              <div className="flex shrink-0 items-center pr-2 text-muted">
                {track.artistId && (
                  <a
                    href={`#/artist/${encodeURIComponent(track.artistId)}`}
                    onClick={player.closeQueue}
                    className="rounded-full p-2 hover:text-accent"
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
                    className="rounded-full p-2 hover:text-accent"
                    aria-label={`Show album: ${track.album ?? track.title}`}
                    title="Show album"
                  >
                    <Icon name="album" className="size-3.5" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
