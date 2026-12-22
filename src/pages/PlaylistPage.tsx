import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { subsonicApi } from '../api/client';
import { queryKeys, usePlaylist } from '../api/queries';
import type { PlaylistDetails } from '../api/types';
import { useAuthStore } from '../auth/session';
import { ActionMenu } from '../components/ActionMenu';
import { Icon } from '../components/Icon';
import { PageState } from '../components/PageState';
import { PlayButtons } from '../components/PlayButtons';
import { TrackList } from '../components/TrackList';
import { player } from '../player/controller';
import { formatCount, formatDuration } from '../utils/format';

function Title({ playlist, editing, onDone }: { playlist: PlaylistDetails; editing: boolean; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(playlist.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!editing) return <h1 className="text-3xl leading-tight font-semibold tracking-tight break-words sm:text-4xl">{playlist.name}</h1>;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await subsonicApi.renamePlaylist(playlist.id, name.trim());
      await queryClient.invalidateQueries({ queryKey: queryKeys.playlists });
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The playlist could not be renamed.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void save(event)} className="max-w-xl">
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') onDone(); }}
          aria-label="Playlist name"
          maxLength={200}
          autoFocus
          className="min-w-0 flex-1 basis-52 rounded-lg border border-white/10 bg-panel px-3 py-2.5 text-base focus:border-accent/60 focus:outline-none"
        />
        <button type="submit" disabled={busy || !name.trim()} className="rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40">
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onDone} disabled={busy} className="rounded-lg px-4 py-2.5 text-xs font-semibold text-muted transition hover:bg-raised hover:text-ink">Cancel</button>
      </div>
      {error && <p className="mt-3 text-xs text-red-300" role="alert">{error}</p>}
    </form>
  );
}

export function PlaylistPage({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const { data: playlist, isPending, error } = usePlaylist(id);
  const user = useAuthStore((state) => state.session?.user);
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();

  if (isPending || error) return <PageState error={error} />;

  const { tracks } = playlist;
  // The server silently ignores changes to someone else's shared playlist.
  const editable = playlist.owner === undefined || playlist.owner === user;
  const remove = async () => {
    setDeleteError(undefined);
    try {
      await subsonicApi.deletePlaylist(playlist.id);
      window.location.hash = '/playlists';
      queryClient.removeQueries({ queryKey: queryKeys.playlist(playlist.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.playlists });
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : 'The playlist could not be deleted.');
    }
  };

  return (
    <article>
      <a href="#/playlists" className="mb-7 inline-flex items-center gap-2 text-xs text-muted transition hover:text-ink">
        <Icon name="back" className="size-4" /> Playlists
      </a>
      <header className="mb-8">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Playlist</p>
        <Title key={playlist.name} playlist={playlist} editing={renaming} onDone={() => setRenaming(false)} />
        {playlist.comment && <p className="mt-3 text-sm text-muted">{playlist.comment}</p>}
        <p className="mt-3 text-xs text-muted">
          {formatCount(tracks.length, 'track')} · {formatDuration(playlist.duration)}{editable ? '' : ` · by ${playlist.owner}`}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <PlayButtons tracks={tracks} label="Play" />
          <ActionMenu
            label={`Actions for ${playlist.name}`}
            items={[
              { label: 'Play next', icon: 'playNext', disabled: tracks.length === 0, onSelect: () => player.playNext(tracks) },
              { label: 'Add to queue', icon: 'queue', disabled: tracks.length === 0, onSelect: () => player.addToQueue(tracks) },
              ...(editable ? [
                { label: 'Rename', icon: 'edit' as const, onSelect: () => setRenaming(true) },
                { label: 'Delete playlist', icon: 'trash' as const, onSelect: () => setConfirming(true) },
              ] : []),
            ]}
          />
        </div>
        {confirming && (
          <div className="mt-5 flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-red-400/20 bg-red-400/5 p-4" role="alertdialog" aria-label="Delete playlist">
            <p className="mr-auto text-sm">Delete “{playlist.name}”? The songs stay in your library.</p>
            <button type="button" autoFocus onClick={() => setConfirming(false)} className="rounded-full px-4 py-2 text-xs font-semibold text-muted transition hover:bg-raised hover:text-ink">Cancel</button>
            <button type="button" onClick={() => void remove()} className="rounded-full bg-red-300 px-4 py-2 text-xs font-semibold text-canvas transition hover:bg-red-200">Delete</button>
            {deleteError && <p className="w-full text-xs text-red-300" role="alert">{deleteError}</p>}
          </div>
        )}
      </header>
      {tracks.length === 0 ? <PageState empty="This playlist is empty." /> : (
        <TrackList
          tracks={tracks}
          extraItems={editable ? (track, index) => [{
            label: 'Remove from playlist',
            icon: 'trash',
            onSelect: async () => {
              await subsonicApi.removeFromPlaylist(playlist.id, index, track.id);
              await queryClient.invalidateQueries({ queryKey: queryKeys.playlists });
            },
          }] : undefined}
        />
      )}
    </article>
  );
}
