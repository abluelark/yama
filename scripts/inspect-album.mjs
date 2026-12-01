import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

async function readEnvFile() {
  try {
    const source = await readFile(new URL('../.env.local', import.meta.url), 'utf8');
    return Object.fromEntries(
      source
        .split(/\r?\n/)
        .filter((line) => line.trim() && !line.trimStart().startsWith('#'))
        .map((line) => {
          const separator = line.indexOf('=');
          const key = line.slice(0, separator).trim();
          const rawValue = line.slice(separator + 1).trim();
          const value = rawValue.replace(/^(['"])(.*)\1$/, '$2');
          return [key, value];
        }),
    );
  } catch {
    return {};
  }
}

const fileEnv = await readEnvFile();
const server = process.env.VITE_SUBSONIC_URL ?? fileEnv.VITE_SUBSONIC_URL;
const user = process.env.VITE_SUBSONIC_USER ?? fileEnv.VITE_SUBSONIC_USER;
const password = process.env.VITE_SUBSONIC_PASS ?? fileEnv.VITE_SUBSONIC_PASS;

if (!server || !user || !password) {
  throw new Error('Set VITE_SUBSONIC_URL, VITE_SUBSONIC_USER, and VITE_SUBSONIC_PASS in .env.local.');
}

async function request(endpoint, parameters = {}) {
  const salt = randomBytes(12).toString('hex');
  const query = new URLSearchParams({
    u: user,
    t: createHash('md5').update(password + salt).digest('hex'),
    s: salt,
    v: '1.16.1',
    c: 'yama-inspector',
    f: 'json',
    ...parameters,
  });
  const response = await fetch(`${server.replace(/\/$/, '')}/rest/${endpoint}?${query}`);

  if (!response.ok) {
    throw new Error(`${endpoint} returned HTTP ${response.status}.`);
  }

  const body = await response.json();
  const subsonic = body['subsonic-response'];
  if (subsonic?.status !== 'ok') {
    throw new Error(subsonic?.error?.message ?? `${endpoint} returned an invalid response.`);
  }
  return body;
}

const artistName = 'Various Artists';
const albumName = 'Grand Theft Auto VI: The Official Soundtrack [Bootleg]';
const normalize = (value) => value?.trim().toLocaleLowerCase();

const artistsBody = await request('getArtists');
const artists = artistsBody['subsonic-response'].artists?.index?.flatMap((index) => index.artist ?? []) ?? [];
const candidates = artists.filter((artist) => normalize(artist.name) === normalize(artistName));

const matches = [];
for (const artist of candidates) {
  const artistBody = await request('getArtist', { id: artist.id });
  const albums = artistBody['subsonic-response'].artist?.album ?? [];
  matches.push(...albums.filter((album) => normalize(album.name) === normalize(albumName)));
}

if (matches.length === 0) {
  throw new Error(`Could not find “${albumName}” by “${artistName}” through getArtists/getArtist.`);
}

let selected;
for (const match of matches) {
  const body = await request('getAlbum', { id: match.id });
  const candidate = body['subsonic-response'].album;
  const numbers = new Set((candidate.song ?? []).map((song) => song.discNumber ?? 1));
  console.error(
    `Found ${candidate.id}: ${numbers.size} disc(s), ${candidate.discTitles?.length ?? 0} discTitles entr` +
      `${candidate.discTitles?.length === 1 ? 'y' : 'ies'}.`,
  );
  selected ??= { body, album: candidate, numbers };
  if (numbers.size > 1 || (candidate.discTitles?.length ?? 0) > 1) {
    selected = { body, album: candidate, numbers };
    break;
  }
}

const { body: albumBody, album, numbers } = selected;
console.error(`Writing the unmodified getAlbum response for ${album.id}.`);
if (numbers.size < 2) {
  console.error('Warning: no matching album entry contains multiple disc numbers.');
}

// stdout intentionally contains only the unmodified getAlbum response for redirection to a JSON file.
process.stdout.write(`${JSON.stringify(albumBody, null, 2)}\n`);
