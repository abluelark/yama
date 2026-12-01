import { useAlbum } from '../api/queries';
import { CoverArt } from '../components/CoverArt';
import { Icon } from '../components/Icon';
import { AlbumActionMenu, TrackActionMenu } from '../components/MediaActionMenu';
import { PageState } from '../components/PageState';
import { player } from '../player/controller';
import { selectCurrentTrack, usePlayerStore } from '../player/store';
import { formatDuration, formatTime } from '../utils/format';

interface AlbumPageProps {
  id: string;
}

export function AlbumPage({ id }: AlbumPageProps) {
  const { data: album, isPending, error } = useAlbum(id);
  const currentTrackId = usePlayerStore((state) => selectCurrentTrack(state)?.id);

  if (isPending || error) return <PageState error={error} />;
  if (!album) return <PageState empty="Album not found." />;

  const tracks = album.discs.flatMap((disc) => disc.tracks);
  const queueIndexes = new Map(tracks.map((track, index) => [track.id, index]));
  const artistName = album.displayArtist ?? album.artist ?? 'Unknown artist';
  return (
    <article>
      <a
        href={album.artistId ? `#/artist/${encodeURIComponent(album.artistId)}` : '#/albums'}
        className="mb-7 inline-flex items-center gap-2 text-xs text-muted transition hover:text-ink"
      >
        <Icon name="back" className="size-4" /> {artistName}
      </a>

      <header className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-end">
        <CoverArt
          id={album.coverArt}
          size={300}
          eager
          alt={`${album.name} cover`}
          className="aspect-square w-40 shrink-0 rounded-xl object-cover shadow-2xl shadow-black/40 sm:w-48"
        />
        <div className="min-w-0 pb-1">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Album</p>
          <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{album.name}</h1>
          <p className="mt-3 text-sm text-muted">
            {album.artistId ? (
              <a href={`#/artist/${encodeURIComponent(album.artistId)}`} className="transition hover:text-accent">
                {artistName}
              </a>
            ) : artistName}
            {album.year ? ` · ${album.year}` : ''}
          </p>
          <p className="mt-1 text-xs text-muted">{album.songCount} tracks · {formatDuration(album.duration)}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => player.playTracks(tracks)}
              disabled={tracks.length === 0}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 sm:px-5 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40"
            >
              <Icon name="play" className="size-4" /> Play album
            </button>
            <button
              type="button"
              onClick={() => player.shuffleTracks(tracks)}
              disabled={tracks.length < 2}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-panel/40 px-4 py-2.5 sm:px-5 text-xs font-semibold transition hover:border-accent/50 hover:text-accent disabled:opacity-40"
            >
              <Icon name="shuffle" className="size-4" /> Shuffle
            </button>
            <AlbumActionMenu album={album} />
          </div>
        </div>
      </header>

      <div className="space-y-9">
        {album.discs.map((disc) => (
          <section key={disc.number} aria-label={disc.title ? `Disc ${disc.number}: ${disc.title}` : `Disc ${disc.number}`}>
            {album.discs.length > 1 && (
              <div className="mb-3 flex items-center justify-between gap-3 divider-bottom pb-2">
                <h2 className="min-w-0 truncate text-xs font-semibold tracking-wide text-accent" title={disc.title}>
                  Disc {disc.number}{disc.title ? `: ${disc.title}` : ''}
                </h2>
                <button
                  type="button"
                  onClick={() => player.shuffleTracks(disc.tracks)}
                  disabled={disc.tracks.length < 2}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.68rem] font-medium text-muted transition hover:bg-panel/70 hover:text-accent disabled:opacity-40"
                >
                  <Icon name="shuffle" className="size-3.5" /> Shuffle disc
                </button>
              </div>
            )}
            <ol>
              {disc.tracks.map((track) => {
                const current = track.id === currentTrackId;
                const trackIndex = queueIndexes.get(track.id) ?? 0;
                return (
                  <li key={track.id} className={`flex items-center rounded-lg transition hover:bg-panel ${current ? 'bg-panel' : ''}`}>
                    <button
                      type="button"
                      onClick={() => player.playTracks(tracks, trackIndex)}
                      className="grid min-w-0 flex-1 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2.5 text-left sm:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,0.65fr)_auto]"
                      aria-label={`Play ${track.title}`}
                      aria-current={current ? 'true' : undefined}
                    >
                      <span className={`text-right font-mono text-xs tabular-nums ${current ? 'text-accent' : 'text-muted'}`}>{track.track ?? '–'}</span>
                      <span className="min-w-0">
                        <span className={`block truncate text-sm font-medium ${current ? 'text-accent' : ''}`}>{track.title}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted sm:hidden">{track.displayArtist ?? track.artist}</span>
                      </span>
                      <span className="hidden truncate text-xs text-muted sm:block">{track.displayArtist ?? track.artist}</span>
                      <span className="pl-2 font-mono text-xs text-muted tabular-nums">{formatTime(track.duration)}</span>
                    </button>
                    <TrackActionMenu tracks={tracks} index={trackIndex} fallbackArtistId={album.artistId} />
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </article>
  );
}
