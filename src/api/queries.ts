import { queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLibraryStore } from '../library/store';
import { isRadioFolder, useRadioExclusion, useRadioFolder } from '../radio/library';
import { subsonicApi } from './client';
import type { Album, Artist, SearchResults, Song } from './types';

const PAGE_SIZE = 60;

export type AlbumSort = 'newest' | 'byYear' | 'alphabeticalByName';

export const queryKeys = {
  ping: ['ping'] as const,
  musicFolders: ['music-folders'] as const,
  artists: (libraryId?: string) => ['artists', libraryId] as const,
  artist: (id: string) => ['artist', id] as const,
  albums: (sort: AlbumSort, libraryId?: string) => ['albums', sort, libraryId] as const,
  album: (id: string) => ['album', id] as const,
  recentAlbums: ['album-collection', 'recent'] as const,
  albumCollection: (type: 'recent' | 'newest', libraryId?: string) => ['album-collection', type, libraryId] as const,
  search: (query: string, libraryId?: string) => ['search', query, libraryId] as const,
  playlists: ['playlists'] as const,
  playlist: (id: string) => ['playlists', id] as const,
  starred: ['starred'] as const,
};

export function albumQuery(id: string) {
  return queryOptions({ queryKey: queryKeys.album(id), queryFn: () => subsonicApi.getAlbum(id) });
}

export function artistQuery(id: string) {
  return queryOptions({ queryKey: queryKeys.artist(id), queryFn: () => subsonicApi.getArtist(id) });
}

export function usePing() {
  return useQuery({ queryKey: queryKeys.ping, queryFn: () => subsonicApi.ping(), retry: 2 });
}

export function useMusicFolders() {
  return useQuery({ queryKey: queryKeys.musicFolders, queryFn: subsonicApi.getMusicFolders });
}

/** Music libraries only: a radio library has its own view and is never a library choice. */
export function useLibraryFolders() {
  const query = useMusicFolders();
  return { ...query, data: query.data?.filter((folder) => !isRadioFolder(folder)) };
}

/** A removed library falls back to all; gonic returns no results for an unknown folder ID. */
export function useActiveLibraryId(): string | undefined {
  const selectedId = useLibraryStore((state) => state.selectedId);
  const { data: folders } = useLibraryFolders();
  if (folders && (folders.length < 2 || !folders.some((folder) => folder.id === selectedId))) return undefined;
  return selectedId;
}

/** With all libraries selected, the radio library's stations are removed from music results. */
function useMusicOnly() {
  const libraryId = useActiveLibraryId();
  const exclusion = useRadioExclusion();
  const active = libraryId === undefined && exclusion.albumIds.size > 0;
  return {
    libraryId,
    exclusion,
    albums: (albums: Album[]) => (active ? albums.filter((album) => !exclusion.albumIds.has(album.id)) : albums),
    artists: (artists: Artist[]) => (active ? artists.filter((artist) => !exclusion.artistIds.has(artist.id)) : artists),
    search: (results: SearchResults): SearchResults => (active ? {
      artists: results.artists.filter((artist) => !exclusion.artistIds.has(artist.id)),
      albums: results.albums.filter((album) => !exclusion.albumIds.has(album.id)),
      songs: results.songs.filter((song) => !exclusion.songIds.has(song.id)),
    } : results),
  };
}

export function useArtists() {
  const { libraryId, artists } = useMusicOnly();
  return useQuery({
    queryKey: queryKeys.artists(libraryId),
    queryFn: () => subsonicApi.getArtists(libraryId),
    select: artists,
  });
}

export function useArtist(id: string) {
  return useQuery(artistQuery(id));
}

export function useAlbums(sort: AlbumSort) {
  const { libraryId, albums } = useMusicOnly();
  return useInfiniteQuery({
    queryKey: queryKeys.albums(sort, libraryId),
    queryFn: ({ pageParam }) => subsonicApi.getAlbumList(sort, PAGE_SIZE, pageParam, libraryId),
    // Filter after paging, so a page shortened by the filter does not end pagination early.
    select: (data) => ({ ...data, pages: data.pages.map(albums) }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length * PAGE_SIZE,
  });
}

export function useAlbum(id: string) {
  return useQuery(albumQuery(id));
}

const COLLECTION_SIZE = 20;

export function useAlbumCollection(type: 'recent' | 'newest') {
  const libraryId = useActiveLibraryId();
  const { data: musicFolders } = useLibraryFolders();
  const hasRadio = useRadioFolder() !== undefined;
  // With all libraries and a radio library, the newest albums could all be stations and filter to
  // nothing. Ask each music library instead and merge by date, so stations never take the places.
  const perFolder = libraryId === undefined && hasRadio && musicFolders !== undefined;
  const folderIds = perFolder ? musicFolders.map((folder) => folder.id) : [];
  return useQuery({
    queryKey: [...queryKeys.albumCollection(type, libraryId), ...folderIds],
    queryFn: async () => {
      if (!perFolder) return subsonicApi.getAlbumList(type, COLLECTION_SIZE, 0, libraryId);
      const lists = await Promise.all(folderIds.map((id) => subsonicApi.getAlbumList(type, COLLECTION_SIZE, 0, id)));
      const date = (album: Album) => Date.parse((type === 'recent' ? album.played : album.created) ?? '') || 0;
      return lists.flat().sort((left, right) => date(right) - date(left)).slice(0, COLLECTION_SIZE);
    },
  });
}

export function useSearch(query: string) {
  const { libraryId, search } = useMusicOnly();
  const normalized = query.trim();
  return useQuery({
    queryKey: queryKeys.search(normalized, libraryId),
    queryFn: () => subsonicApi.search(normalized, libraryId),
    select: search,
    enabled: normalized.length >= 2,
    // Keep results visible while typing, but never show another library's results.
    placeholderData: (previous, previousQuery) => (
      previousQuery?.queryKey[2] === libraryId ? previous : undefined
    ),
  });
}

export function usePlaylists() {
  return useQuery({ queryKey: queryKeys.playlists, queryFn: subsonicApi.getPlaylists });
}

export function playlistQuery(id: string) {
  return queryOptions({ queryKey: queryKeys.playlist(id), queryFn: () => subsonicApi.getPlaylist(id) });
}

export function usePlaylist(id: string) {
  return useQuery(playlistQuery(id));
}

/** Favorites from every library; a favorite station belongs to the Radio page, not here. */
export function useFavorites() {
  const exclusion = useRadioExclusion();
  return useQuery({
    queryKey: queryKeys.starred,
    queryFn: subsonicApi.getStarred,
    select: (starred) => ({
      artists: starred.artists.filter((artist) => !exclusion.artistIds.has(artist.id)),
      albums: starred.albums.filter((album) => !exclusion.albumIds.has(album.id)),
      songs: starred.songs.filter((song) => !exclusion.songIds.has(song.id)),
    }),
  });
}

/** For callers outside the hooks above (Library Radio's random songs). */
export function useRadioSongFilter() {
  const { libraryId, exclusion } = useMusicOnly();
  return (songs: Song[]) => (
    libraryId === undefined ? songs.filter((song) => !exclusion.songIds.has(song.id)) : songs
  );
}
