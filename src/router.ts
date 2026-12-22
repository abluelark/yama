import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'albums' }
  | { name: 'artists' }
  | { name: 'artist'; id: string }
  | { name: 'album'; id: string }
  | { name: 'playlists' }
  | { name: 'playlist'; id: string }
  | { name: 'favorites' }
  | { name: 'search' }
  | { name: 'radio' };

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'search') return { name: 'search' };
  if (parts[0] === 'radio') return { name: 'radio' };
  if (parts[0] === 'playlists') return { name: 'playlists' };
  if (parts[0] === 'favorites') return { name: 'favorites' };
  if (parts[0] === 'playlist' && parts[1]) return { name: 'playlist', id: decode(parts[1]) };
  if (parts[0] === 'albums') return { name: 'albums' };
  if (parts[0] === 'artists') return { name: 'artists' };
  if (parts[0] === 'artist' && parts[1]) return { name: 'artist', id: decode(parts[1]) };
  if (parts[0] === 'album' && parts[1]) return { name: 'album', id: decode(parts[1]) };
  return { name: 'home' };
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}
