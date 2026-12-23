import { useFavorites, usePlaylists } from '../api/queries';
import type { IconName } from '../components/Icon';
import { Icon } from '../components/Icon';
import { PageState } from '../components/PageState';
import { formatCount, formatDuration } from '../utils/format';

function Row({ href, icon, name, detail }: { href: string; icon: IconName; name: string; detail: string }) {
  return (
    <a href={href} className="group flex min-w-0 items-center gap-4 rounded-xl p-3 transition hover:bg-panel">
      <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-raised text-muted transition group-hover:text-accent">
        <Icon name={icon} className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="mt-1 block truncate text-xs text-muted">{detail}</span>
      </span>
    </a>
  );
}

export function PlaylistsPage() {
  const { data: playlists, isPending, error } = usePlaylists();
  const { data: favorites } = useFavorites();
  const favoriteCount = favorites && favorites.songs.length + favorites.albums.length + favorites.artists.length;

  return (
    <section>
      <header className="mb-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Library</p>
        <h1 className="text-3xl font-semibold tracking-tight">Playlists</h1>
      </header>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Row
          href="#/favorites"
          icon="heartFilled"
          name="Favorites"
          detail={favoriteCount === undefined ? 'Songs, albums, and artists' : formatCount(favoriteCount, 'favorite')}
        />
        {playlists?.map((playlist) => (
          <Row
            key={playlist.id}
            href={`#/playlist/${encodeURIComponent(playlist.id)}`}
            icon="music"
            name={playlist.name}
            detail={[
              formatCount(playlist.songCount, 'track'),
              // gonic only adds up a playlist's length when the playlist itself is opened.
              playlist.duration > 0 ? formatDuration(playlist.duration) : undefined,
            ].filter(Boolean).join(' · ')}
          />
        ))}
      </div>
      {isPending || error
        ? <div className="mt-6"><PageState error={error} /></div>
        : playlists.length === 0 && <PageState empty="No playlists yet. Choose Add to playlist on any song or album to start one." />}
    </section>
  );
}
