export interface ArtistRef {
  id: string;
  name: string;
}

export interface Genre {
  name: string;
}

export interface DiscTitle {
  disc: number;
  title: string;
}

export interface ItemDate {
  year?: number;
  month?: number;
  day?: number;
}

export interface ReplayGain {
  trackGain?: number;
  albumGain?: number;
  trackPeak?: number;
  albumPeak?: number;
  baseGain?: number;
  fallbackGain?: number;
}

export interface Contributor {
  role: string;
  artist: ArtistRef;
}

export interface RecordLabel {
  name: string;
}

export interface Artist {
  id: string;
  name: string;
  coverArt?: string;
  artistImageUrl?: string;
  albumCount?: number;
  starred?: string;
  userRating?: number;
  averageRating?: number;
  /** OpenSubsonic extensions */
  sortName?: string;
  musicBrainzId?: string;
  roles?: string[];
  albums?: Album[];
}

export interface Album {
  id: string;
  name: string;
  artist?: string;
  artistId?: string;
  coverArt?: string;
  songCount: number;
  duration: number;
  created?: string;
  year?: number;
  genre?: string;
  played?: string;
  playCount?: number;
  starred?: string;
  userRating?: number;
  averageRating?: number;
  /** Ordered disc models are populated by getAlbum; summaries start empty. */
  discs: Disc[];
  /** OpenSubsonic extensions */
  artists?: ArtistRef[];
  displayArtist?: string;
  albumArtists?: ArtistRef[];
  displayAlbumArtist?: string;
  contributors?: Contributor[];
  displayComposer?: string;
  genres?: Genre[];
  moods?: string[];
  sortName?: string;
  releaseTypes?: string[];
  recordLabels?: RecordLabel[];
  originalReleaseDate?: ItemDate;
  releaseDate?: ItemDate;
  isCompilation?: boolean;
  explicitStatus?: string;
  musicBrainzId?: string;
  version?: string;
  replayGain?: ReplayGain | null;
  discTitles?: DiscTitle[];
}

export interface Song {
  id: string;
  parent?: string;
  title: string;
  album?: string;
  albumId?: string;
  artist?: string;
  artistId?: string;
  track?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  coverArt?: string;
  size?: number;
  contentType?: string;
  suffix?: string;
  duration?: number;
  bitRate?: number;
  path?: string;
  playCount?: number;
  played?: string;
  created?: string;
  starred?: string;
  type?: string;
  isDir?: boolean;
  isVideo?: boolean;
  userRating?: number;
  averageRating?: number;
  /** OpenSubsonic extensions */
  artists?: ArtistRef[];
  displayArtist?: string;
  albumArtists?: ArtistRef[];
  displayAlbumArtist?: string;
  contributors?: Contributor[];
  displayComposer?: string;
  genres?: Genre[];
  moods?: string[];
  musicBrainzId?: string;
  isrc?: string[];
  mediaType?: string;
  channelCount?: number;
  samplingRate?: number;
  bitDepth?: number;
  bpm?: number;
  comment?: string;
  explicitStatus?: string;
  replayGain?: ReplayGain | null;
  transcodedContentType?: string;
  transcodedSuffix?: string;
}

export interface Disc {
  number: number;
  title?: string;
  tracks: Song[];
}

export interface Playlist {
  id: string;
  name: string;
  comment?: string;
  owner?: string;
  public?: boolean;
  songCount: number;
  duration: number;
  created?: string;
  changed?: string;
  coverArt?: string;
}

/** A playlist with its tracks in order; the same track may appear more than once. */
export interface PlaylistDetails extends Playlist {
  tracks: Song[];
}

/** Favorites, called starred items by Subsonic. */
export interface Starred {
  artists: Artist[];
  albums: Album[];
  songs: Song[];
}

export interface StarTarget {
  kind: 'artist' | 'album' | 'song';
  id: string;
}

export interface MusicFolder {
  id: string;
  name: string;
}

export interface SubsonicError {
  code: number;
  message?: string;
}

export interface BaseResponse {
  status: 'ok' | 'failed';
  version: string;
  type?: string;
  serverVersion?: string;
  openSubsonic?: boolean;
  error?: SubsonicError;
}

export type ApiAlbum = Omit<Album, 'discs'> & { song?: Song[] };
export type ApiArtist = Omit<Artist, 'albums'> & { album?: ApiAlbum[] };

export interface PingResponse extends BaseResponse {}
export interface MusicFoldersResponse extends BaseResponse {
  musicFolders?: { musicFolder?: Array<{ id: string | number; name?: string }> };
}
export interface ArtistsResponse extends BaseResponse {
  artists?: { index?: Array<{ name: string; artist?: ApiArtist[] }> };
}
export interface ArtistResponse extends BaseResponse {
  artist?: ApiArtist;
}
export interface AlbumListResponse extends BaseResponse {
  albumList2?: { album?: ApiAlbum[] };
}
export interface AlbumResponse extends BaseResponse {
  album?: ApiAlbum;
}

export interface RandomSongsResponse extends BaseResponse {
  randomSongs?: { song?: Song[] };
  randomTracks?: { song?: Song[] };
}

export interface PlaylistsResponse extends BaseResponse {
  playlists?: { playlist?: Playlist[] };
}

export interface PlaylistResponse extends BaseResponse {
  playlist?: Playlist & { entry?: Song[] };
}

export interface StarredResponse extends BaseResponse {
  starred2?: { artist?: ApiArtist[]; album?: ApiAlbum[]; song?: Song[] };
}

export interface SearchResponse extends BaseResponse {
  searchResult3?: {
    artist?: ApiArtist[];
    album?: ApiAlbum[];
    song?: Song[];
  };
}

/** OpenSubsonic songLyrics extension: one entry per lyrics source. */
export interface StructuredLyrics {
  lang?: string;
  synced: boolean;
  line?: Array<{ start?: number; value: string }>;
  displayArtist?: string;
  displayTitle?: string;
}
export interface LyricsListResponse extends BaseResponse {
  lyricsList?: { structuredLyrics?: StructuredLyrics[] };
}

export interface SearchResults {
  artists: Artist[];
  albums: Album[];
  songs: Song[];
}

export type SubsonicResponse =
  | PingResponse
  | MusicFoldersResponse
  | ArtistsResponse
  | ArtistResponse
  | AlbumListResponse
  | AlbumResponse
  | RandomSongsResponse
  | PlaylistsResponse
  | PlaylistResponse
  | StarredResponse
  | SearchResponse
  | LyricsListResponse;

export type AlbumListType =
  | 'random'
  | 'newest'
  | 'highest'
  | 'frequent'
  | 'recent'
  | 'starred'
  | 'alphabeticalByName'
  | 'alphabeticalByArtist'
  | 'byYear'
  | 'byGenre';
