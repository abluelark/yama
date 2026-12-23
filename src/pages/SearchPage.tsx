import { useEffect, useState } from 'react';
import { useSearch } from '../api/queries';
import { AlbumGrid } from '../components/AlbumGrid';
import { Icon } from '../components/Icon';
import { PageState } from '../components/PageState';
import { TrackList } from '../components/TrackList';
import { player } from '../player/controller';

export function SearchPage() {
  const [value, setValue] = useState('');
  const [query, setQuery] = useState('');
  const { data, isPending, isFetching, error } = useSearch(query);

  useEffect(() => {
    const timeout = window.setTimeout(() => setQuery(value.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [value]);

  const hasQuery = query.length >= 2;
  const waiting = value.trim() !== query || isFetching;
  const hasResults = Boolean(data && (data.artists.length || data.albums.length || data.songs.length));

  return (
    <section>
      <header className="mb-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Library</p>
        <h1 className="text-3xl font-semibold tracking-tight">Search</h1>
        <div className="relative mt-6 max-w-2xl">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Artists, albums, or songs"
            aria-label="Search your music library"
            autoComplete="off"
            autoFocus
            className="w-full rounded-full border border-white/10 bg-panel py-3.5 pr-12 pl-12 text-base text-ink md:text-sm placeholder:text-muted focus:border-accent/60 focus:outline-none"
          />
          {waiting && hasQuery && (
            <span className="absolute top-1/2 right-5 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-muted/30 border-t-accent" aria-label="Searching" />
          )}
        </div>
      </header>

      {!hasQuery ? (
        <div className="rounded-xl border border-white/6 bg-panel/40 px-6 py-12 text-center">
          <Icon name="search" className="mx-auto size-7 text-muted/60" />
          <p className="mt-4 text-sm text-muted">Enter at least two characters to search your library.</p>
        </div>
      ) : error ? <PageState error={error} /> : isPending ? <PageState /> : !hasResults && !waiting ? (
        <p className="py-16 text-center text-sm text-muted">No results for “{query}”.</p>
      ) : data ? (
        <div className="space-y-10" aria-busy={waiting}>
          {data.songs.length > 0 && (
            <section aria-label="Song results">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold">Songs <span className="ml-1 text-xs font-normal text-muted">{data.songs.length}</span></h2>
                <button
                  type="button"
                  onClick={() => player.playTracks(data.songs)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-medium transition hover:border-accent/50 hover:text-accent"
                >
                  <Icon name="play" className="size-3" /> Play all
                </button>
              </div>
              <TrackList tracks={data.songs} />
            </section>
          )}

          {data.albums.length > 0 && (
            <section aria-label="Album results">
              <h2 className="mb-4 text-lg font-semibold">Albums <span className="ml-1 text-xs font-normal text-muted">{data.albums.length}</span></h2>
              <AlbumGrid albums={data.albums} />
            </section>
          )}

          {data.artists.length > 0 && (
            <section aria-label="Artist results">
              <h2 className="mb-4 text-lg font-semibold">Artists <span className="ml-1 text-xs font-normal text-muted">{data.artists.length}</span></h2>
              <div className="flex flex-wrap gap-2">
                {data.artists.map((artist) => (
                  <a
                    key={artist.id}
                    href={`#/artist/${encodeURIComponent(artist.id)}`}
                    className="rounded-full border border-white/8 bg-panel px-4 py-2.5 text-sm transition hover:border-accent/40 hover:text-accent"
                  >
                    {artist.name}
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </section>
  );
}
