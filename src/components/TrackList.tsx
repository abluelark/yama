import type { Song } from '../api/types';
import { useFavoriteIds } from '../favorites/useFavorite';
import { player } from '../player/controller';
import { selectCurrentTrack, usePlayerStore } from '../player/store';
import { formatTime } from '../utils/format';
import type { ActionMenuItem } from './ActionMenu';
import { CoverArt } from './CoverArt';
import { Icon } from './Icon';
import { TrackActionMenu } from './MediaActionMenu';

interface TrackListProps {
  tracks: Song[];
  /** Further menu options for a track, such as removing it from a playlist. */
  extraItems?: (track: Song, index: number) => ActionMenuItem[];
}

/** Songs from different albums, with artwork; playing one queues the whole list. */
export function TrackList({ tracks, extraItems }: TrackListProps) {
  const currentTrackId = usePlayerStore((state) => selectCurrentTrack(state)?.id);
  const favorites = useFavoriteIds('song');
  return (
    <ol>
      {tracks.map((track, index) => {
        const current = track.id === currentTrackId;
        const artist = track.displayArtist ?? track.artist ?? 'Unknown artist';
        return (
          <li key={`${track.id}-${index}`} className={`flex items-center gap-1 rounded-lg transition hover:bg-panel ${current ? 'bg-panel' : ''}`}>
            <button
              type="button"
              onClick={() => player.playTracks(tracks, index)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left"
              aria-label={`Play ${track.title}`}
              aria-current={current ? 'true' : undefined}
            >
              <CoverArt id={track.coverArt} size={300} className="size-11 shrink-0 rounded-md object-cover" />
              <span className="min-w-0">
                <span className={`block truncate text-sm font-medium ${current ? 'text-accent' : ''}`}>{track.title}</span>
                <span className="mt-1 block truncate text-xs text-muted md:hidden">{artist}</span>
              </span>
            </button>
            <div className="hidden min-w-0 flex-1 items-center gap-2 text-xs md:flex">
              {track.artistId ? (
                <a href={`#/artist/${encodeURIComponent(track.artistId)}`} className="min-w-0 truncate text-muted hover:text-accent" title={`Show artist: ${artist}`}>
                  {artist}
                </a>
              ) : <span className="truncate text-muted">{artist}</span>}
              {track.albumId && track.album && (
                <>
                  <span className="shrink-0 text-muted/50">·</span>
                  <a href={`#/album/${encodeURIComponent(track.albumId)}`} className="min-w-0 truncate text-muted hover:text-accent" title={`Show album: ${track.album}`}>
                    {track.album}
                  </a>
                </>
              )}
            </div>
            {favorites.has(track.id) && <Icon name="heartFilled" className="size-3.5 shrink-0 text-accent" />}
            <span className="pr-1 pl-2 font-mono text-xs text-muted tabular-nums">{formatTime(track.duration)}</span>
            <TrackActionMenu tracks={tracks} index={index} extraItems={extraItems?.(track, index)} />
          </li>
        );
      })}
    </ol>
  );
}
