import { useState } from 'react';
import { useArtist } from '../api/queries';
import { useTrackLoaders } from '../api/useTrackLoaders';
import { AlbumGrid } from '../components/AlbumGrid';
import { Icon } from '../components/Icon';
import { ArtistActionMenu } from '../components/MediaActionMenu';
import { PageState } from '../components/PageState';
import { player } from '../player/controller';

interface ArtistPageProps {
  id: string;
}

export function ArtistPage({ id }: ArtistPageProps) {
  const { loadArtistTracks } = useTrackLoaders();
  const { data: artist, isPending, error } = useArtist(id);
  const [busy, setBusy] = useState<'play' | 'shuffle'>();
  const [actionError, setActionError] = useState<string>();

  const playArtist = async (shuffle: boolean) => {
    setBusy(shuffle ? 'shuffle' : 'play');
    setActionError(undefined);
    try {
      const tracks = await loadArtistTracks(id);
      if (shuffle) player.shuffleTracks(tracks);
      else player.playTracks(tracks);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The artist could not be loaded.');
    } finally {
      setBusy(undefined);
    }
  };

  if (isPending || error) return <PageState error={error} />;
  if (!artist) return <PageState empty="Artist not found." />;

  return (
    <section>
      <a href="#/artists" className="mb-7 inline-flex items-center gap-2 text-xs text-muted transition hover:text-ink">
        <Icon name="back" className="size-4" /> All artists
      </a>
      <header className="mb-9">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Artist</p>
        <h1 className="text-4xl font-semibold tracking-tight">{artist.name}</h1>
        <p className="mt-3 text-sm text-muted">{artist.albums?.length ?? 0} albums</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!artist.albums?.length || busy !== undefined}
            onClick={() => void playArtist(false)}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 sm:px-5 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40"
          >
            {busy === 'play'
              ? <span className="size-4 animate-spin rounded-full border-2 border-canvas/30 border-t-canvas" />
              : <Icon name="play" className="size-4" />}
            {busy === 'play' ? 'Loading…' : 'Play'}
          </button>
          <button
            type="button"
            disabled={!artist.albums?.length || busy !== undefined}
            onClick={() => void playArtist(true)}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-panel/40 px-4 py-2.5 sm:px-5 text-xs font-semibold transition hover:border-accent/50 hover:text-accent disabled:opacity-40"
          >
            {busy === 'shuffle'
              ? <span className="size-4 animate-spin rounded-full border-2 border-muted/30 border-t-accent" />
              : <Icon name="shuffle" className="size-4" />}
            {busy === 'shuffle' ? 'Loading…' : 'Shuffle'}
          </button>
          <ArtistActionMenu artist={artist} />
        </div>
        {actionError && <p className="mt-3 text-xs text-red-300" role="alert">{actionError}</p>}
      </header>
      {artist.albums?.length ? <AlbumGrid albums={artist.albums} /> : <PageState empty="No albums found for this artist." />}
    </section>
  );
}
