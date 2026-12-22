import { useFavorites } from '../api/queries';
import { AlbumGrid } from '../components/AlbumGrid';
import { Icon } from '../components/Icon';
import { PageState } from '../components/PageState';
import { PlayButtons } from '../components/PlayButtons';
import { TrackList } from '../components/TrackList';

export function FavoritesPage() {
  const { data, isPending, error } = useFavorites();
  const empty = data && data.songs.length + data.albums.length + data.artists.length === 0;

  return (
    <article>
      <a href="#/playlists" className="mb-7 inline-flex items-center gap-2 text-xs text-muted transition hover:text-ink">
        <Icon name="back" className="size-4" /> Playlists
      </a>
      <header className="mb-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Library</p>
        <h1 className="text-3xl font-semibold tracking-tight">Favorites</h1>
        {data && data.songs.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2"><PlayButtons tracks={data.songs} label="Play songs" /></div>
        )}
      </header>
      {isPending || error ? <PageState error={error} /> : empty ? (
        <PageState empty="No favorites yet. Use the heart on a song or album, or Add to favorites in any menu." />
      ) : (
        <div className="space-y-10">
          {data.songs.length > 0 && (
            <section aria-label="Favorite songs">
              <h2 className="mb-4 text-lg font-semibold">Songs <span className="ml-1 text-xs font-normal text-muted">{data.songs.length}</span></h2>
              <TrackList tracks={data.songs} />
            </section>
          )}
          {data.albums.length > 0 && (
            <section aria-label="Favorite albums">
              <h2 className="mb-4 text-lg font-semibold">Albums <span className="ml-1 text-xs font-normal text-muted">{data.albums.length}</span></h2>
              <AlbumGrid albums={data.albums} />
            </section>
          )}
          {data.artists.length > 0 && (
            <section aria-label="Favorite artists">
              <h2 className="mb-4 text-lg font-semibold">Artists <span className="ml-1 text-xs font-normal text-muted">{data.artists.length}</span></h2>
              <div className="flex flex-wrap gap-2">
                {data.artists.map((artist) => (
                  <a key={artist.id} href={`#/artist/${encodeURIComponent(artist.id)}`} className="rounded-full border border-white/8 bg-panel px-4 py-2.5 text-sm transition hover:border-accent/40 hover:text-accent">
                    {artist.name}
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </article>
  );
}
