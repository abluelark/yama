import type { Song } from '../api/types';
import { player } from '../player/controller';
import { Icon } from './Icon';

/** The main Play and Shuffle actions of a page. */
export function PlayButtons({ tracks, label }: { tracks: Song[]; label: string }) {
  return (
    <>
      <button
        type="button"
        onClick={() => player.playTracks(tracks)}
        disabled={tracks.length === 0}
        className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40 sm:px-5"
      >
        <Icon name="play" className="size-4" /> {label}
      </button>
      <button
        type="button"
        onClick={() => player.shuffleTracks(tracks, Math.floor(Math.random() * tracks.length))}
        disabled={tracks.length < 2}
        className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-panel/40 px-4 py-2.5 text-xs font-semibold transition hover:border-accent/50 hover:text-accent disabled:opacity-40 sm:px-5"
      >
        <Icon name="shuffle" className="size-4" /> Shuffle
      </button>
    </>
  );
}
