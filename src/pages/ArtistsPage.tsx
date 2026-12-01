import { useArtists } from '../api/queries';
import { ArtistActionMenu } from '../components/MediaActionMenu';
import { PageState } from '../components/PageState';

export function ArtistsPage() {
  const { data: artists, isPending, error } = useArtists();

  return (
    <section>
      <header className="mb-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Library</p>
        <h1 className="text-3xl font-semibold tracking-tight">Artists</h1>
      </header>
      {isPending || error ? <PageState error={error} /> : !artists?.length ? <PageState empty="No artists found." /> : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {artists.map((artist) => (
            <div key={artist.id} className="flex min-w-0 items-center rounded-xl pr-1 transition hover:bg-panel">
              <a
                href={`#/artist/${encodeURIComponent(artist.id)}`}
                className="group flex min-w-0 flex-1 items-center gap-4 rounded-xl p-3"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-raised text-lg font-medium text-muted transition group-hover:text-accent">
                  {artist.name.charAt(0).toLocaleUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{artist.name}</span>
                  <span className="mt-1 block text-xs text-muted">{artist.albumCount ?? 0} albums</span>
                </span>
              </a>
              <ArtistActionMenu artist={artist} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
