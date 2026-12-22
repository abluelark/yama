import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { subsonicApi } from '../api/client';
import { queryKeys } from '../api/queries';
import type { Album, Artist, Song, Starred } from '../api/types';

export type FavoriteItem =
  | { kind: 'artist'; item: Artist }
  | { kind: 'album'; item: Album }
  | { kind: 'song'; item: Song };

const LISTS = { artist: 'artists', album: 'albums', song: 'songs' } as const;

/** Adds the item first, as the server orders favorites, or removes it. */
export function withFavorite(starred: Starred, { kind, item }: FavoriteItem, favorite: boolean): Starred {
  const list = LISTS[kind];
  const others = (starred[list] as { id: string }[]).filter(({ id }) => id !== item.id);
  return { ...starred, [list]: favorite ? [item, ...others] : others };
}

/** The server's list of favorites is the one source of truth, so every view agrees. */
export function useFavoriteIds(kind: FavoriteItem['kind']): ReadonlySet<string> {
  const { data } = useQuery({ queryKey: queryKeys.starred, queryFn: subsonicApi.getStarred });
  const list = data?.[LISTS[kind]];
  return useMemo(() => new Set(list?.map(({ id }) => id)), [list]);
}

/** Shows the change at once, and takes it back if the server refuses it. */
export function useSetFavorite() {
  const queryClient = useQueryClient();
  return async (target: FavoriteItem, favorite: boolean): Promise<void> => {
    await queryClient.cancelQueries({ queryKey: queryKeys.starred });
    const update = (value: boolean) => queryClient.setQueryData<Starred>(
      queryKeys.starred,
      (starred) => starred && withFavorite(starred, target, value),
    );
    update(favorite);
    try {
      await subsonicApi.setStarred({ kind: target.kind, id: target.item.id }, favorite);
    } catch (error) {
      update(!favorite);
      throw error;
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.starred });
    }
  };
}
