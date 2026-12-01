# Yama

Yama is a lean, dark, responsive web player for gonic and other Subsonic/OpenSubsonic-compatible servers. Built with Vite, React, strict TypeScript, Zustand, TanStack Query, and Tailwind CSS.

## Setup

Requires Node.js 22.12+ (or 20.19+) and npm. On this machine, Node is installed locally under `.tools/`; run `export PATH="$PWD/.tools/node/bin:$PATH"` before the npm commands (`.tools/` is gitignored).

```sh
cp .env.example .env.local
# Edit .env.local with your server URL and credentials.
npm install
npm run dev
```

Open the local URL printed by Vite. `.env.local` is gitignored. The browser only calls relative `/rest/...` URLs; during development, Vite proxies them to `VITE_SUBSONIC_URL` to avoid CORS errors. For production, serve `dist/` and proxy `/rest` to the Subsonic server on the same origin.

## Docker

The multi-stage image builds Yama with Node, then serves it from a small Nginx image. No credentials are baked into the image. At startup, Nginx receives `VITE_SUBSONIC_URL` and the entrypoint generates `/config.js` from `VITE_SUBSONIC_USER` and `VITE_SUBSONIC_PASS`.

```sh
cp .env.example .env.local
# Edit .env.local with values reachable from the container.
docker compose --env-file .env.local up -d --build
```

Open **http://localhost:8080** (or `http://your-server:8080`). Change the host port in `docker-compose.yml` if 8080 is already used.

```sh
docker compose logs -f yama
docker compose down
# Apply changed credentials/server settings:
docker compose --env-file .env.local up -d --force-recreate
```

The browser must read its credentials at runtime, so use a dedicated Subsonic account and HTTPS when exposing Yama beyond your trusted network. `/config.js` is served with `Cache-Control: no-store`; audio and API traffic stay same-origin through Nginx's `/rest` proxy.

## Commands

```sh
npm run dev          # Development server
npm run build        # Strict TypeScript check + production build
npm run preview      # Preview the production build
npm run inspect:album
```

The inspector locates **Various Artists - Grand Theft Auto VI: The Official Soundtrack [Bootleg]**, checks exact-title album entries, and writes the first multi-disc `getAlbum` response as unmodified JSON to stdout. To save it:

```sh
mkdir -p .debug
npm run --silent inspect:album > .debug/gta-vi.getAlbum.json
```

`.debug/` is ignored because API responses can contain library paths and other private metadata.

## Features

- Home rails for Recently played and Newly added, a square Library Radio tile (100 randomized tracks) below Newly added, and debounced artist/album/song search with playable results.
- Artist list, artist albums, and a paginated album grid sorted by recently added by default, with options for release date (newest first), or album name, with lazy cover art (300 px).
- Album details model ordered discs explicitly. Multi-disc headers use the original disc number and OpenSubsonic `discTitles` title; single-disc albums have no visible disc header.
- Dedicated artist/album Play and Shuffle actions, per-disc shuffle, persistent player shuffle, and repeat off/all/one modes.
- Support for multiple libraries on one server. When the server has two or more music folders (multiple `music-path` values in gonic), a library selector filters Home, Albums, Artists, Search, and Library Radio. The choice is remembered. Individual artist pages still include albums from every library because the Subsonic API cannot filter them.
- Plays are reported to the server once per listen, after half the track or four minutes of listening. Skipping ahead does not count. This updates Recently played and any scrobbling service linked to your account on the server.
- Vertical three-dot menus on artists, albums, and tracks, including Home and grid cards, with the same play, shuffle, add to queue, add to playlist, and go to artist options. The playlist picker supports existing playlists and creating new ones.
- The queue and current track persist across refreshes (restored paused, without autoplay), including shuffle/repeat modes and original queue order. The queue can be cleared from its panel.
- Full-screen Now Playing view with large artwork, playback controls, quality badge, desktop volume, queue access, and up/down arrow or Escape navigation.
- File-format/bitrate badges and a deterministic waveform-style seek control in Now Playing and the desktop player bar. The waveform is a lightweight visualization, not measured audio peaks; no audio file is downloaded or decoded to generate it.
- A mobile layout with bottom navigation, a compact player with centered controls, safe-area support, and no volume slider (use the device's volume buttons).
- A low-overhead ambient background: three colors are sampled once per album from a 24×24 thumbnail of the album's own cover, then rendered as static gradients with a tiny tiled noise texture. The UI accent follows the most chromatic cover color and is adjusted to at least 4.5:1 contrast against the dark canvas. The cover itself is not displayed in the background, and there is no animation loop or full-screen blur filter.
- One `HTMLAudioElement`, owned exclusively by `src/player/engine.ts`, plus OS Media Session metadata and controls.
- Space toggles playback when focus is not on an interactive control. Escape closes the queue or Now Playing view.

The engine isolates audio-deck loading and volume/gain application so a second preloaded deck (gapless) and ReplayGain can be added later without moving playback logic into components.
