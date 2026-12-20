import md5 from 'js-md5';
import { getSubsonicCredentials } from '../config';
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
  PlaylistResponse,
  PlaylistsResponse,
  RandomSongsResponse,
  SearchResponse,
  SearchResults,
  Song,
  StructuredLyrics,
  SubsonicResponse,
} from './types';

const API_VERSION = '1.16.1';
const CLIENT_NAME = 'yama';
const API_ROOT = '/rest';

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

function requireCredential(value: string | undefined, name: string): string {
  if (!value) throw new SubsonicApiError(`Missing ${name}. Check the runtime configuration or .env.local file.`);
  return value;
}

function randomSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Relative URLs keep development traffic on Vite's origin so its /rest proxy handles CORS. */
export function apiUrl(endpoint: string, parameters: QueryParameters = {}): string {
  const credentials = getSubsonicCredentials();
  const user = requireCredential(credentials.user, 'VITE_SUBSONIC_USER');
  const password = requireCredential(credentials.password, 'VITE_SUBSONIC_PASS');
  const salt = randomSalt();
  const query = new URLSearchParams({
    u: user,
    t: md5(password + salt),
    s: salt,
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
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(endpoint, parameters));
  } catch (error) {
    throw new SubsonicApiError(error instanceof Error ? error.message : 'Could not reach the server.');
  }

  if (!response.ok) throw new SubsonicApiError(`Server returned HTTP ${response.status}.`);

  const body = (await response.json()) as { 'subsonic-response': T };
  const result = body['subsonic-response'];
  if (!result) throw new SubsonicApiError('The server returned an invalid Subsonic response.');
  if (result.status === 'failed') {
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
  async ping(): Promise<PingResponse> {
    return request<PingResponse>('ping');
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

  async getPlaylists() {
    const response = await request<PlaylistsResponse>('getPlaylists');
    return response.playlists?.playlist ?? [];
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
