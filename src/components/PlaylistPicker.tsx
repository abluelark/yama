import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { subsonicApi } from '../api/client';
import { queryKeys } from '../api/queries';
import type { Song } from '../api/types';
import { Icon } from './Icon';

interface PlaylistPickerProps {
  tracks: Song[];
  onClose: () => void;
}

export function PlaylistPicker({ tracks, onClose }: PlaylistPickerProps) {
  const queryClient = useQueryClient();
  const { data: playlists, isPending, error: loadError } = useQuery({
    queryKey: queryKeys.playlists,
    queryFn: subsonicApi.getPlaylists,
  });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [busy, onClose]);

  const save = async (playlistId?: string) => {
    setBusy(true);
    setActionError(undefined);
    try {
      let id = playlistId;
      if (!id) id = (await subsonicApi.createPlaylist(name.trim())).id;
      await subsonicApi.addToPlaylist(id, tracks.map((track) => track.id));
      await queryClient.invalidateQueries({ queryKey: queryKeys.playlists });
      onClose();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The playlist could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/65 p-4" role="dialog" aria-modal="true" aria-label="Add to playlist">
      <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/10 bg-panel/95 shadow-2xl shadow-black/60 backdrop-blur-xl">
        <header className="flex items-center justify-between divider-bottom px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">Add to playlist</h2>
            <p className="mt-1 text-xs text-muted">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-full p-2 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Close playlist picker">
            <Icon name="close" className="size-4" />
          </button>
        </header>

        <div className="overflow-y-auto p-3">
          {loadError ? (
            <p className="p-3 text-xs text-red-300" role="alert">{loadError.message}</p>
          ) : isPending ? (
            <div className="space-y-2 p-1" aria-label="Loading playlists">
              {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-14 animate-pulse rounded-lg bg-raised" />)}
            </div>
          ) : playlists?.length ? (
            <div className="space-y-1">
              {playlists.map((playlist) => (
                <button
                  key={playlist.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void save(playlist.id)}
                  className="flex w-full items-center justify-between gap-4 rounded-lg px-3 py-3 text-left transition hover:bg-raised disabled:opacity-40"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{playlist.name}</span>
                    <span className="mt-1 block text-xs text-muted">{playlist.songCount} tracks</span>
                  </span>
                  <Icon name="playlist" className="size-4 shrink-0 text-muted" />
                </button>
              ))}
            </div>
          ) : <p className="px-3 py-6 text-center text-xs text-muted">No playlists yet. Create one below.</p>}
        </div>

        <div className="divider-top p-4">
          <label htmlFor="new-playlist-name" className="mb-2 block text-xs font-medium text-muted">New playlist</label>
          <div className="flex gap-2">
            <input
              id="new-playlist-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Playlist name"
              autoFocus
              maxLength={200}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-canvas/60 px-3 py-2.5 text-base md:text-sm placeholder:text-muted focus:border-accent/60 focus:outline-none"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && name.trim() && !busy) void save();
              }}
            />
            <button
              type="button"
              disabled={!name.trim() || busy || tracks.length === 0}
              onClick={() => void save()}
              className="rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-canvas transition hover:bg-ink disabled:opacity-40"
            >
              {busy ? 'Saving…' : 'Create'}
            </button>
          </div>
          {actionError && <p className="mt-3 text-xs text-red-300" role="alert">{actionError}</p>}
        </div>
      </div>
    </div>
  );
}
