import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { albumQuery, artistQuery } from './queries';
import type { Song } from './types';

/** Load playable tracks on demand, reusing any album or artist already in the query cache. */
export function useTrackLoaders() {
  const queryClient = useQueryClient();

  const loadAlbumTracks = useCallback(async (id: string): Promise<Song[]> => {
    const album = await queryClient.fetchQuery(albumQuery(id));
    return album.discs.flatMap((disc) => disc.tracks);
  }, [queryClient]);

  const loadArtistTracks = useCallback(async (id: string): Promise<Song[]> => {
    const artist = await queryClient.fetchQuery(artistQuery(id));
    const albums = await Promise.all((artist.albums ?? []).map((album) => loadAlbumTracks(album.id)));
    return albums.flat();
  }, [queryClient, loadAlbumTracks]);

  return { loadAlbumTracks, loadArtistTracks };
}
