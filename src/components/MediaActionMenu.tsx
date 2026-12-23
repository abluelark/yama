import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Album, Artist, Song } from '../api/types';
import { useTrackLoaders } from '../api/useTrackLoaders';
import { useFavoriteIds, useSetFavorite } from '../favorites/useFavorite';
import type { FavoriteItem } from '../favorites/useFavorite';
import { player } from '../player/controller';
import { ActionMenu } from './ActionMenu';
import type { ActionMenuItem } from './ActionMenu';
import { PlaylistPicker } from './PlaylistPicker';

interface MediaActionMenuProps {
  name: string;
  artistId?: string;
  /** Tracks added to the queue or a playlist. */
  loadTracks: () => Song[] | Promise<Song[]>;
  /** Play and Shuffle use this list when a track belongs to a larger collection. */
  playContext?: { tracks: Song[]; index: number };
  favorite: FavoriteItem;
  extraItems?: ActionMenuItem[];
}

/** The one menu used for tracks, albums, and artists, so their options stay identical. */
function MediaActionMenu({ name, artistId, loadTracks, playContext, favorite, extraItems = [] }: MediaActionMenuProps) {
  const [playlistTracks, setPlaylistTracks] = useState<Song[]>();
  const isFavorite = useFavoriteIds(favorite.kind).has(favorite.item.id);
  const setFavorite = useSetFavorite();
  const closePicker = useCallback(() => setPlaylistTracks(undefined), []);

  const load = async () => {
    const tracks = await loadTracks();
    if (tracks.length === 0) throw new Error('There are no tracks to use.');
    return tracks;
  };
  const items: ActionMenuItem[] = [
    {
      label: 'Play',
      icon: 'play',
      onSelect: async () => player.playTracks(playContext?.tracks ?? await load(), playContext?.index),
    },
    {
      label: 'Shuffle',
      icon: 'shuffle',
      onSelect: async () => player.shuffleTracks(playContext?.tracks ?? await load(), playContext?.index),
    },
    { label: 'Play next', icon: 'playNext', onSelect: async () => player.playNext(await load()) },
    { label: 'Add to queue', icon: 'queue', onSelect: async () => player.addToQueue(await load()) },
    { label: 'Add to playlist', icon: 'playlist', onSelect: async () => setPlaylistTracks(await load()) },
    {
      label: isFavorite ? 'Remove from favorites' : 'Add to favorites',
      icon: isFavorite ? 'heartFilled' : 'heart',
      onSelect: () => setFavorite(favorite, !isFavorite),
    },
    {
      label: 'Go to artist',
      icon: 'artists',
      disabled: !artistId,
      onSelect: () => {
        if (artistId) window.location.hash = `/artist/${encodeURIComponent(artistId)}`;
      },
    },
    ...extraItems,
  ];

  return (
    <>
      <ActionMenu label={`Actions for ${name}`} items={items} />
      {playlistTracks && createPortal(
        <PlaylistPicker tracks={playlistTracks} onClose={closePicker} />,
        document.body,
      )}
    </>
  );
}

export function AlbumActionMenu({ album }: { album: Album }) {
  const { loadAlbumTracks } = useTrackLoaders();
  return (
    <MediaActionMenu name={album.name} artistId={album.artistId} loadTracks={() => loadAlbumTracks(album.id)} favorite={{ kind: 'album', item: album }} />
  );
}

export function ArtistActionMenu({ artist }: { artist: Artist }) {
  const { loadArtistTracks } = useTrackLoaders();
  return (
    <MediaActionMenu name={artist.name} artistId={artist.id} loadTracks={() => loadArtistTracks(artist.id)} favorite={{ kind: 'artist', item: artist }} />
  );
}

interface TrackActionMenuProps {
  tracks: Song[];
  index: number;
  fallbackArtistId?: string;
  extraItems?: ActionMenuItem[];
}

export function TrackActionMenu({ tracks, index, fallbackArtistId, extraItems }: TrackActionMenuProps) {
  const track = tracks[index];
  return (
    <MediaActionMenu
      name={track.title}
      artistId={track.artistId ?? fallbackArtistId}
      loadTracks={() => [track]}
      playContext={{ tracks, index }}
      favorite={{ kind: 'song', item: track }}
      extraItems={extraItems}
    />
  );
}
