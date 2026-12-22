import { useCallback, useEffect, useState } from 'react';
import { SignInPage } from './auth/SignInPage';
import { SignOutButton } from './auth/SignOutButton';
import { useAuthStore } from './auth/session';
import { AmbientBackground } from './components/AmbientBackground';
import { ConnectionStatus } from './components/ConnectionStatus';
import { Icon } from './components/Icon';
import { LibrarySelect } from './components/LibrarySelect';
import type { IconName } from './components/Icon';
import { AlbumPage } from './pages/AlbumPage';
import { AlbumsPage } from './pages/AlbumsPage';
import { ArtistPage } from './pages/ArtistPage';
import { ArtistsPage } from './pages/ArtistsPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HomePage } from './pages/HomePage';
import { PlaylistPage } from './pages/PlaylistPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { SearchPage } from './pages/SearchPage';
import { player } from './player/controller';
import { NowPlaying } from './player/NowPlaying';
import { PlayerBar } from './player/PlayerBar';
import { QueuePanel } from './player/QueuePanel';
import { useRadioFolder } from './radio/library';
import { RadioPage } from './radio/RadioPage';
import { useRoute } from './router';
import type { Route } from './router';

type Section = 'home' | 'albums' | 'artists' | 'playlists' | 'radio' | 'search';

const navigation: Array<{ label: string; href: string; icon: IconName; section: Section }> = [
  { label: 'Home', href: '#/', icon: 'home', section: 'home' },
  { label: 'Albums', href: '#/albums', icon: 'album', section: 'albums' },
  { label: 'Artists', href: '#/artists', icon: 'artists', section: 'artists' },
  { label: 'Playlists', href: '#/playlists', icon: 'playlist', section: 'playlists' },
  { label: 'Radio', href: '#/radio', icon: 'radio', section: 'radio' },
  { label: 'Search', href: '#/search', icon: 'search', section: 'search' },
];

function Navigation({ route, mobile = false }: { route: Route; mobile?: boolean }) {
  // Radio appears only when the server has a radio library.
  const hasRadio = useRadioFolder() !== undefined;
  const items = navigation.filter((item) => item.section !== 'radio' || hasRadio);
  return (
    <nav className={mobile ? `grid gap-0.5 ${items.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}` : 'space-y-1'} aria-label="Library navigation">
      {items.map((item) => {
        const active = item.section === 'albums'
          ? route.name === 'albums' || route.name === 'album'
          : item.section === 'artists'
            ? route.name === 'artists' || route.name === 'artist'
            : item.section === 'playlists'
              ? route.name === 'playlists' || route.name === 'playlist' || route.name === 'favorites'
              : route.name === item.section;
        return (
          <a
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center rounded-lg font-medium transition ${
              mobile ? 'min-h-12 flex-col justify-center gap-1 px-0.5 py-1 text-[0.65rem]' : 'gap-3 px-3 py-2.5 text-sm'
            } ${active ? 'bg-raised/85 text-ink' : 'text-muted hover:bg-panel/60 hover:text-ink'}`}
          >
            <Icon name={item.icon} className={`size-5 ${active ? 'text-accent' : ''}`} />
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}

function CurrentPage({ route }: { route: Route }) {
  switch (route.name) {
    case 'albums': return <AlbumsPage />;
    case 'artists': return <ArtistsPage />;
    case 'artist': return <ArtistPage id={route.id} />;
    case 'album': return <AlbumPage id={route.id} />;
    case 'playlists': return <PlaylistsPage />;
    case 'playlist': return <PlaylistPage key={route.id} id={route.id} />;
    case 'favorites': return <FavoritesPage />;
    case 'search': return <SearchPage />;
    case 'radio': return <RadioPage />;
    default: return <HomePage />;
  }
}

export default function App() {
  const signedIn = useAuthStore((state) => state.session !== undefined);
  return signedIn ? <Player /> : <SignInPage />;
}

function Player() {
  const route = useRoute();
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const openNowPlaying = useCallback(() => {
    player.closeQueue();
    setNowPlayingOpen(true);
  }, []);
  const closeNowPlaying = useCallback(() => setNowPlayingOpen(false), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      // Keep Space out of text-entry widgets and keyboard-focused buttons/links
      // (so Tab navigation still works), but mouse-clicked buttons must not
      // swallow the shortcut — otherwise Space re-triggers whatever was clicked.
      if (event.target instanceof Element) {
        if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        const focusable = event.target.closest('button, a');
        if (focusable && focusable.matches(':focus-visible')) return;
      }
      event.preventDefault();
      player.toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="isolate min-h-screen bg-canvas text-ink">
      <AmbientBackground />
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-56 flex-col divider-right bg-panel/50 px-4 pt-6 pb-28 backdrop-blur-xl md:flex">
        <a href="#/" className="mb-9 block px-3 text-xs font-bold tracking-[0.24em] text-ink uppercase">
          Yama<span className="text-accent">.</span>
        </a>
        <LibrarySelect className="mb-4 w-full" />
        <Navigation route={route} />
        <div className="mt-auto px-3">
          <ConnectionStatus />
          <SignOutButton />
        </div>
      </aside>

      <div className="md:pl-56">
        <header className="safe-top divider-bottom sticky top-0 z-30 bg-canvas/80 px-4 pb-3 backdrop-blur-xl md:hidden">
          <div className="flex min-h-10 items-center justify-between gap-3">
            <a href="#/" className="text-xs font-bold tracking-[0.2em] uppercase">Yama<span className="text-accent">.</span></a>
            <LibrarySelect className="max-w-44 flex-1" />
            <div className="flex items-center gap-1">
              <ConnectionStatus compact />
              <SignOutButton compact />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] px-4 pt-7 pb-60 sm:px-7 sm:pt-9 lg:px-10 lg:pb-32">
          <CurrentPage route={route} />
        </main>
      </div>
      <QueuePanel />
      <div className="fixed inset-x-0 bottom-0 z-40 shadow-2xl shadow-black/40">
        <PlayerBar onExpand={openNowPlaying} />
        <div className="safe-bottom divider-top bg-panel/95 px-2 pt-1 backdrop-blur-xl md:hidden">
          <Navigation route={route} mobile />
        </div>
      </div>
      <NowPlaying open={nowPlayingOpen} onClose={closeNowPlaying} />
    </div>
  );
}
