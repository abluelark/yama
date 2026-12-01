import { queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLibraryStore } from '../library/store';
import { subsonicApi } from './client';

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
};

export function albumQuery(id: string) {
  return queryOptions({ queryKey: queryKeys.album(id), queryFn: () => subsonicApi.getAlbum(id) });
}

export function artistQuery(id: string) {
  return queryOptions({ queryKey: queryKeys.artist(id), queryFn: () => subsonicApi.getArtist(id) });
}

export function usePing() {
  return useQuery({ queryKey: queryKeys.ping, queryFn: subsonicApi.ping, retry: 2 });
}

export function useMusicFolders() {
  return useQuery({ queryKey: queryKeys.musicFolders, queryFn: subsonicApi.getMusicFolders });
}

/** A removed library falls back to all; gonic returns no results for an unknown folder ID. */
export function useActiveLibraryId(): string | undefined {
  const selectedId = useLibraryStore((state) => state.selectedId);
  const { data: folders } = useMusicFolders();
  if (folders && (folders.length < 2 || !folders.some((folder) => folder.id === selectedId))) return undefined;
  return selectedId;
}

export function useArtists() {
  const libraryId = useActiveLibraryId();
  return useQuery({
    queryKey: queryKeys.artists(libraryId),
    queryFn: () => subsonicApi.getArtists(libraryId),
  });
}

export function useArtist(id: string) {
  return useQuery(artistQuery(id));
}

export function useAlbums(sort: AlbumSort) {
  const libraryId = useActiveLibraryId();
  return useInfiniteQuery({
    queryKey: queryKeys.albums(sort, libraryId),
    queryFn: ({ pageParam }) => subsonicApi.getAlbumList(sort, PAGE_SIZE, pageParam, libraryId),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length * PAGE_SIZE,
  });
}

export function useAlbum(id: string) {
  return useQuery(albumQuery(id));
}

export function useAlbumCollection(type: 'recent' | 'newest') {
  const libraryId = useActiveLibraryId();
  return useQuery({
    queryKey: queryKeys.albumCollection(type, libraryId),
    queryFn: () => subsonicApi.getAlbumList(type, 20, 0, libraryId),
  });
}

export function useSearch(query: string) {
  const libraryId = useActiveLibraryId();
  const normalized = query.trim();
  return useQuery({
    queryKey: queryKeys.search(normalized, libraryId),
    queryFn: () => subsonicApi.search(normalized, libraryId),
    enabled: normalized.length >= 2,
    // Keep results visible while typing, but never show another library's results.
    placeholderData: (previous, previousQuery) => (
      previousQuery?.queryKey[2] === libraryId ? previous : undefined
    ),
  });
}
