import { clearSession, useAuthStore } from '../auth/session';
import type { Session } from '../auth/session';
import type {
  Album,
  AlbumListResponse,
  AlbumListType,
  AlbumResponse,
  ApiAlbum,
  ApiArtist,
  Artist,
  ArtistResponse,
  ArtistsResponse,
  Disc,
  LyricsListResponse,
  MusicFolder,
  MusicFoldersResponse,
  PingResponse,
  Playlist,
  PlaylistDetails,
  PlaylistResponse,
  PlaylistsResponse,
  RandomSongsResponse,
  SearchResponse,
  SearchResults,
  Song,
  Starred,
  StarredResponse,
  StarTarget,
  StructuredLyrics,
  SubsonicResponse,
} from './types';

const API_VERSION = '1.16.1';
const CLIENT_NAME = 'yama';
const API_ROOT = '/rest';
const WRONG_CREDENTIALS = 40;

type QueryValue = string | number | readonly (string | number)[];
type QueryParameters = Record<string, QueryValue>;

export class SubsonicApiError extends Error {
  constructor(
    message: string,
    public readonly code?: number,
  ) {
    super(message);
    this.name = 'SubsonicApiError';
  }
}

/** Relative URLs keep development traffic on Vite's origin so its /rest proxy handles CORS. */
export function apiUrl(endpoint: string, parameters: QueryParameters = {}, session?: Session): string {
  const auth = session ?? useAuthStore.getState().session;
  if (!auth) throw new SubsonicApiError('You are signed out.');
  const query = new URLSearchParams({
    u: auth.user,
    t: auth.token,
    s: auth.salt,
    v: API_VERSION,
    c: CLIENT_NAME,
    f: 'json',
  });

  for (const [key, value] of Object.entries(parameters)) {
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, String(item));
    } else {
      query.set(key, String(value));
    }
  }
  return `${API_ROOT}/${endpoint}?${query.toString()}`;
}

async function request<T extends SubsonicResponse>(
  endpoint: string,
  parameters: QueryParameters = {},
  session?: Session,
): Promise<T> {
  const url = apiUrl(endpoint, parameters, session);
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new SubsonicApiError(error instanceof Error ? error.message : 'Could not reach the server.');
  }

  if (!response.ok) throw new SubsonicApiError(`Server returned HTTP ${response.status}.`);

  const body = (await response.json()) as { 'subsonic-response': T };
  const result = body['subsonic-response'];
  if (!result) throw new SubsonicApiError('The server returned an invalid Subsonic response.');
  if (result.status === 'failed') {
    // A saved session stops working when the password changes. Sign-in attempts report their own errors.
    if (result.error?.code === WRONG_CREDENTIALS && !session) clearSession('Your session is no longer valid. Sign in again.');
    throw new SubsonicApiError(result.error?.message ?? 'The Subsonic request failed.', result.error?.code);
  }
  return result;
}

/** Omit the filter for all libraries. Compare with undefined because "0" is a valid folder ID. */
function libraryFilter(musicFolderId?: string): QueryParameters {
  return musicFolderId === undefined ? {} : { musicFolderId };
}

function toAlbumSummary(album: ApiAlbum): Album {
  const { song: _song, ...summary } = album;
  return { ...summary, discs: [] };
}

function toArtist(artist: ApiArtist): Artist {
  const { album, ...details } = artist;
  return { ...details, albums: album?.map(toAlbumSummary) };
}

/**
 * Keep source disc numbers (which need not start at 1) and order tracks within each disc.
 * Missing disc metadata defaults to disc 1; discTitles are matched without renumbering.
 */
export function modelDiscs(songs: Song[], discTitles: Album['discTitles'] = []): Disc[] {
  const titles = new Map(discTitles?.map(({ disc, title }) => [disc, title]));
  const groups = new Map<number, Song[]>();

  for (const song of songs) {
    const number = song.discNumber ?? 1;
    const tracks = groups.get(number) ?? [];
    tracks.push(song);
    groups.set(number, tracks);
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left - right)
    .map(([number, tracks]) => ({
      number,
      title: titles.get(number),
      tracks: tracks.sort((left, right) => (left.track ?? 0) - (right.track ?? 0)),
    }));
}

export const subsonicApi = {
  /** Pass a session to check it before it is saved. */
  async ping(session?: Session): Promise<PingResponse> {
    return request<PingResponse>('ping', {}, session);
  },

  async getMusicFolders(): Promise<MusicFolder[]> {
    const response = await request<MusicFoldersResponse>('getMusicFolders');
    return response.musicFolders?.musicFolder?.map(({ id, name }) => ({
      id: String(id),
      name: name || `Library ${id}`,
    })) ?? [];
  },

  /** `startedAt` is the time listening began, in milliseconds since the Unix epoch. */
  async scrobble(id: string, startedAt: number): Promise<void> {
    await request<PingResponse>('scrobble', { id, time: startedAt, submission: 'true' });
  },

  async getArtists(musicFolderId?: string): Promise<Artist[]> {
    const response = await request<ArtistsResponse>('getArtists', libraryFilter(musicFolderId));
    return response.artists?.index?.flatMap((index) => index.artist?.map(toArtist) ?? []) ?? [];
  },

  async getArtist(id: string): Promise<Artist> {
    const response = await request<ArtistResponse>('getArtist', { id });
    if (!response.artist) throw new SubsonicApiError('The artist was not found.');
    return toArtist(response.artist);
  },

  async getAlbumList(
    type: AlbumListType = 'alphabeticalByArtist',
    size = 60,
    offset = 0,
    musicFolderId?: string,
  ): Promise<Album[]> {
    const parameters: QueryParameters = { type, size, offset, ...libraryFilter(musicFolderId) };
    // A reversed range is Subsonic's convention for newest release year first.
    if (type === 'byYear') Object.assign(parameters, { fromYear: 3000, toYear: 1000 });
    const response = await request<AlbumListResponse>('getAlbumList2', parameters);
    return response.albumList2?.album?.map(toAlbumSummary) ?? [];
  },

  async getRandomSongs(size = 100, musicFolderId?: string): Promise<Song[]> {
    const response = await request<RandomSongsResponse>('getRandomSongs', {
      size,
      ...libraryFilter(musicFolderId),
    });
    return response.randomSongs?.song ?? response.randomTracks?.song ?? [];
  },

  async getAlbum(id: string): Promise<Album> {
    const response = await request<AlbumResponse>('getAlbum', { id });
    if (!response.album) throw new SubsonicApiError('The album was not found.');
    const { song = [], ...details } = response.album;
    return { ...details, discs: modelDiscs(song, details.discTitles) };
  },

  async getPlaylists(): Promise<Playlist[]> {
    const response = await request<PlaylistsResponse>('getPlaylists');
    return response.playlists?.playlist ?? [];
  },

  async getPlaylist(id: string): Promise<PlaylistDetails> {
    const response = await request<PlaylistResponse>('getPlaylist', { id });
    if (!response.playlist) throw new SubsonicApiError('The playlist was not found.');
    const { entry = [], ...details } = response.playlist;
    return { ...details, tracks: entry };
  },

  async renamePlaylist(playlistId: string, name: string): Promise<void> {
    await request<PingResponse>('updatePlaylist', { playlistId, name });
  },

  async deletePlaylist(id: string): Promise<void> {
    await request<PingResponse>('deletePlaylist', { id });
  },

  /**
   * Remove one track by its place in the playlist. The server counts places in its stored list,
   * which includes files that are missing from the library, but leaves those out of what it
   * returns. So check first that both lists agree, or another track could be removed instead.
   */
  async removeFromPlaylist(playlistId: string, index: number, songId: string): Promise<void> {
    const [stored, current] = await Promise.all([subsonicApi.getPlaylists(), subsonicApi.getPlaylist(playlistId)]);
    const storedCount = stored.find((playlist) => playlist.id === playlistId)?.songCount;
    if (current.tracks[index]?.id !== songId) {
      throw new SubsonicApiError('The playlist changed on another device. Reload it and try again.');
    }
    if (storedCount !== current.tracks.length) {
      throw new SubsonicApiError('This playlist lists files that are missing from your library, so tracks cannot be removed safely.');
    }
    await request<PingResponse>('updatePlaylist', { playlistId, songIndexToRemove: index });
  },

  async createPlaylist(name: string) {
    const response = await request<PlaylistResponse>('createPlaylist', { name });
    if (!response.playlist) throw new SubsonicApiError('The playlist could not be created.');
    return response.playlist;
  },

  async addToPlaylist(playlistId: string, songIds: string[]): Promise<void> {
    // Repeated Subsonic parameters stay within practical URL limits for large artist selections.
    for (let offset = 0; offset < songIds.length; offset += 100) {
      await request<PingResponse>('updatePlaylist', {
        playlistId,
        songIdToAdd: songIds.slice(offset, offset + 100),
      });
    }
  },

  async search(query: string, musicFolderId?: string): Promise<SearchResults> {
    const response = await request<SearchResponse>('search3', {
      query,
      artistCount: 20,
      albumCount: 24,
      songCount: 50,
      ...libraryFilter(musicFolderId),
    });
    const result = response.searchResult3;
    return {
      artists: result?.artist?.map(toArtist) ?? [],
      albums: result?.album?.map(toAlbumSummary) ?? [],
      songs: result?.song ?? [],
    };
  },

  async getStarred(): Promise<Starred> {
    const { starred2 } = await request<StarredResponse>('getStarred2');
    return {
      artists: starred2?.artist?.map(toArtist) ?? [],
      albums: starred2?.album?.map(toAlbumSummary) ?? [],
      songs: starred2?.song ?? [],
    };
  },

  async setStarred({ kind, id }: StarTarget, starred: boolean): Promise<void> {
    const parameter = kind === 'song' ? 'id' : kind === 'album' ? 'albumId' : 'artistId';
    await request<PingResponse>(starred ? 'star' : 'unstar', { [parameter]: id });
  },

  coverArt(id: string, size: 300 | 600): string {
    return apiUrl('getCoverArt', { id, size });
  },

  /** OpenSubsonic songLyrics; an empty list when the server has none for the song. */
  async getLyricsBySongId(id: string): Promise<StructuredLyrics[]> {
    const response = await request<LyricsListResponse>('getLyricsBySongId', { id });
    return response.lyricsList?.structuredLyrics ?? [];
  },

  /** `raw` asks for the original file, which the server serves with byte ranges (seekable). */
  stream(id: string, { raw = false }: { raw?: boolean } = {}): string {
    return apiUrl('stream', raw ? { id, format: 'raw' } : { id });
  },
};
