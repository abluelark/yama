import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { subsonicApi } from '../api/client';
import { useMusicFolders } from '../api/queries';
import type { MusicFolder, Song } from '../api/types';
import { parseGuide } from './guide';
import type { GuideItem } from './guide';

/**
 * A server library whose name contains the word "radio" holds live stations: one album per
 * station, with a single long track and the station's running order in its lyrics tag.
 */
export function isRadioFolder(folder: MusicFolder): boolean {
  return /\bradio\b/i.test(folder.name);
}

export function useRadioFolder(): MusicFolder | undefined {
  const { data: folders } = useMusicFolders();
  return folders?.find(isRadioFolder);
}

/** A station is identified by its album (station) name, so its live offset survives a rescan. */
export function stationKey(station: Song): string {
  return station.album ?? station.title;
}

export function stationName(station: Song): string {
  return station.album ?? station.title;
}

const MAX_STATIONS = 500;

export function stationsQuery(folderId: string) {
  return queryOptions({
    queryKey: ['radio-stations', folderId] as const,
    // One request returns every station track; Subsonic has no "all songs of a folder" call.
    queryFn: async () => {
      const songs = await subsonicApi.getRandomSongs(MAX_STATIONS, folderId);
      return songs.sort((left, right) => stationName(left).localeCompare(stationName(right), undefined, { sensitivity: 'base' }));
    },
    staleTime: 30 * 60 * 1000,
  });
}

export function useStations() {
  const folder = useRadioFolder();
  return useQuery({ ...stationsQuery(folder?.id ?? ''), enabled: folder !== undefined });
}

export function guideQuery(songId: string) {
  return queryOptions({
    queryKey: ['radio-guide', songId] as const,
    queryFn: async (): Promise<GuideItem[]> => parseGuide(await subsonicApi.getLyricsBySongId(songId)),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export function useGuides(stations: Song[] | undefined) {
  return useQueries({
    queries: (stations ?? []).map((station) => guideQuery(station.id)),
  });
}

export interface RadioExclusion {
  albumIds: ReadonlySet<string>;
  artistIds: ReadonlySet<string>;
  songIds: ReadonlySet<string>;
}

const EMPTY_EXCLUSION: RadioExclusion = { albumIds: new Set(), artistIds: new Set(), songIds: new Set() };

/**
 * Stations do not belong in the music views. Subsonic can filter by one library only, so with
 * "All libraries" selected the radio library's albums, artists and tracks are removed client-side.
 */
export function useRadioExclusion(): RadioExclusion {
  const { data: stations } = useStations();
  return useMemo(() => {
    if (!stations) return EMPTY_EXCLUSION;
    return {
      albumIds: new Set(stations.flatMap((station) => (station.albumId ? [station.albumId] : []))),
      // Both the track artist (the station) and the album artist of the whole radio library.
      artistIds: new Set(stations.flatMap((station) => [
        ...(station.artistId ? [station.artistId] : []),
        ...(station.albumArtists?.map((artist) => artist.id) ?? []),
      ])),
      songIds: new Set(stations.map((station) => station.id)),
    };
  }, [stations]);
}
