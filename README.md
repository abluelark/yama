# Yama

Yama is a lean, dark, responsive web player for gonic and other Subsonic/OpenSubsonic-compatible servers. Built with Vite, React, strict TypeScript, Zustand, TanStack Query, and Tailwind CSS.

## Setup

Requires Node.js 22.12+ (or 20.19+) and npm. On this machine, Node is installed locally under `.tools/`; run `export PATH="$PWD/.tools/node/bin:$PATH"` before the npm commands (`.tools/` is gitignored).

```sh
cp .env.example .env.local
# Edit .env.local with your server URL.
npm install
npm run dev
```

Open the local URL printed by Vite. `.env.local` is gitignored. The browser only calls relative `/rest/...` URLs; during development, Vite proxies them to `VITE_SUBSONIC_URL` to avoid CORS errors. For production, serve `dist/` and proxy `/rest` to the Subsonic server on the same origin.

## Docker

The multi-stage image builds Yama with Node, then serves it from a small Nginx image. No credentials are baked into the image. At startup, Nginx receives `VITE_SUBSONIC_URL`, and the entrypoint generates `/config.js` from `VITE_SUBSONIC_USER` and `VITE_SUBSONIC_PASS` if they are set.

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

### Prebuilt image

Every push to `main` publishes `ghcr.io/abluelark/yama:latest` (amd64 and arm64), plus a `sha-<commit>` tag for pinning.
On a server, use it instead of building:

```yaml
services:
  yama:
    image: ghcr.io/abluelark/yama:latest
    restart: unless-stopped
    ports:
      - "8080:80"
    environment:
      VITE_SUBSONIC_URL: http://gonic:80
```

Update with `docker compose pull && docker compose up -d`.

Audio and API traffic stay same-origin through Nginx's `/rest` proxy.

### Signing in

Without `VITE_SUBSONIC_USER` and `VITE_SUBSONIC_PASS`, everyone signs in with their own server account.
The browser keeps a salted token, never the password, until you sign out or the password changes.
The token still gives access to the account, so use HTTPS beyond a trusted network.

With both set, Yama opens straight into that account and has no sign-in page.
The browser has to read the login from `/config.js`, so **anyone who can open Yama can read the password**.
Use this only on a trusted network, with a dedicated account.
To switch to signing in, remove both variables and recreate the container.

## Commands

```sh
npm run dev          # Development server
npm run build        # Strict TypeScript check + production build
npm run preview      # Preview the production build
npm test             # Unit tests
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
- Playlists: play, shuffle, rename, and delete them, and remove tracks. Removing is refused when the playlist lists files that are missing from the library, because the server's positions would then point at a different track.
- Favorites for songs, albums, and artists, stored on the server and shared with the iOS app.
- The queue, current track, and position in it persist across refreshes (restored paused, without autoplay), including shuffle/repeat modes and original queue order. Queue tracks can be reordered by dragging or with the arrow keys, removed, and added to play next.
- Near-gapless playback: the next song is buffered in a second audio element and started as the current one ends. Browsers that only allow one element to play (such as Safari on iPhone) fall back to loading songs one after another.
- Loudness leveling (Off, Track, Album, Automatic) from ReplayGain tags, or measured in the browser (EBU R128, the same as the iOS app) for songs without them. Measuring downloads each untagged song once more, only on desktop, and is remembered. Quiet songs can only be raised as far as the volume slider leaves room.
- Full-screen Now Playing view with large artwork, playback controls, quality badge, desktop volume, queue access, and up/down arrow or Escape navigation.
- File-format/bitrate badges and a deterministic waveform-style seek control in Now Playing and the desktop player bar. The waveform is a lightweight visualization, not measured audio peaks; no audio file is downloaded or decoded to generate it.
- A mobile layout with bottom navigation, a compact player with centered controls, safe-area support, and no volume slider (use the device's volume buttons).
- A low-overhead ambient background: three colors are sampled once per album from a 24×24 thumbnail of the album's own cover, then rendered as static gradients with a tiny tiled noise texture. The UI accent follows the most chromatic cover color and is adjusted to at least 4.5:1 contrast against the dark canvas. The cover itself is not displayed in the background, and there is no animation loop or full-screen blur filter.
- Two `HTMLAudioElement`s that take turns, owned exclusively by `src/player/engine.ts`, plus OS Media Session metadata and controls. Radio always plays on the first, and its reception effects route that element through Web Audio, created only the first time an analog mode is used.
- Space toggles playback when focus is not on an interactive control. Escape closes the queue or Now Playing view.

## Radio

A gonic library whose name contains the word "radio" (for example `GONIC_MUSIC_PATH=...,Radio->/radio`) turns on the Radio page.
Each station is one album holding a single long track, with the station logo as the album cover.
Stations are kept out of Home, Albums, Artists, Search, Library Radio and the library selector.

Every station is live.
Its position is computed from the clock and a fixed per-station offset, so tuning in joins it where it is right now, and coming back to a station finds it where it would be had it kept playing.
All devices hear the same moment, and nothing is stored.
Pausing and resuming rejoins the station live.
Previous and next change station, and nothing is scrobbled.

Stations are streamed with `format=raw`, so gonic serves the original file with byte ranges and the live position is reachable at once.
Use a format the browser can seek in, such as AAC in MP4 with the index at the front (`-movflags +faststart`).

### Running order

When a station's track has a lyrics tag in this format, Yama shows what is on air, its progress, and the next song:

```
H:MM:SS.s<TAB>kind<TAB>artist<TAB>title
```

One line per item, where `kind` is `song`, `ad`, `news`, `talk` or `jingle`.
gonic returns lyrics without LRC timestamps verbatim, which is why the running order does not use `.lrc` files: gonic's LRC parser stops at 99 minutes.

### Reception

The reception setting (Hi-Fi, FM, AM, Shortwave) applies to radio playback only, and is remembered.

- Hi-Fi plays the stream untouched.
- FM band-limits to 30 Hz-15 kHz, adds broadcast compression, slightly narrows the stereo image, and adds faint hiss.
- AM is mono, 150 Hz-4.5 kHz, more compressed and mildly saturated, with hiss and crackle.
- Shortwave is mono, 350 Hz-2.7 kHz, noisy, fading in and out, with a drifting heterodyne whistle.

The analog modes play a burst of tuning static when changing station.
On mobile, background playback is most reliable in Hi-Fi, which does not use Web Audio until an analog mode has been chosen.
