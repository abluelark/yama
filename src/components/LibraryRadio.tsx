import { useState } from 'react';
import { subsonicApi } from '../api/client';
import { useActiveLibraryId, useRadioSongFilter } from '../api/queries';
import { player } from '../player/controller';
import { RAIL_ITEM_WIDTH } from './AlbumRail';
import { Icon } from './Icon';

/** A tile that matches the album artwork in the rails above it. */
export function LibraryRadio() {
  const libraryId = useActiveLibraryId();
  const musicOnly = useRadioSongFilter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const start = async () => {
    setPending(true);
    setError(undefined);
    try {
      const songs = musicOnly(await subsonicApi.getRandomSongs(100, libraryId));
      if (songs.length === 0) throw new Error('No songs were returned for Library Radio.');
      player.shuffleTracks(songs);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Library Radio could not be started.');
    } finally {
      setPending(false);
    }
  };

  return (
    <section aria-labelledby="library-radio-heading">
      <h2 id="library-radio-heading" className="mb-4 text-lg font-semibold tracking-tight">Library Radio</h2>
      <button
        type="button"
        onClick={() => void start()}
        disabled={pending}
        aria-label="Play Library Radio: 100 random songs"
        className={`${RAIL_ITEM_WIDTH} flex aspect-square flex-col justify-between rounded-lg bg-accent p-4 text-left text-canvas shadow-lg shadow-black/20 transition hover:brightness-110 disabled:opacity-60`}
      >
        {pending
          ? <span className="size-9 animate-spin rounded-full border-2 border-canvas/30 border-t-canvas" />
          : <Icon name="shuffle" className="size-9" />}
        <span>
          <span className="block text-sm font-semibold">{pending ? 'Starting…' : 'Play radio'}</span>
          <span className="mt-1 block text-xs font-medium">100 random songs</span>
        </span>
      </button>
      {error && <p className="mt-3 text-xs text-red-300" role="alert">{error}</p>}
    </section>
  );
}
