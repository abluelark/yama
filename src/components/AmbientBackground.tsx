import { useEffect, useState } from 'react';
import noiseUrl from '../assets/noise.png';
import { useQuery } from '@tanstack/react-query';
import { subsonicApi } from '../api/client';
import { albumQuery } from '../api/queries';
import { selectCurrentTrack, usePlayerStore } from '../player/store';
import { accentFromPalette } from '../utils/color';
import type { RGB } from '../utils/color';

const DEFAULT_PALETTE: RGB[] = [
  [128, 91, 43],
  [83, 64, 105],
  [43, 55, 68],
];
const SAMPLE_SIZE = 24;
/** The first successful palette stays in use for that album for the rest of the session. */
const paletteCache = new Map<string, RGB[]>();

interface ColorBucket {
  red: number;
  green: number;
  blue: number;
  saturation: number;
  count: number;
}

function colorDistance(left: RGB, right: RGB): number {
  return Math.hypot(left[0] - right[0], left[1] - right[1], left[2] - right[2]);
}

/** Quantize a tiny image sample once; the artwork itself is never rendered into the background. */
function extractPalette(image: HTMLImageElement): RGB[] {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return DEFAULT_PALETTE;
  context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const pixels = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
  const buckets = new Map<string, ColorBucket>();

  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const saturation = maximum === 0 ? 0 : (maximum - minimum) / maximum;
    const key = `${red >> 4}-${green >> 4}-${blue >> 4}`;
    const bucket = buckets.get(key) ?? { red: 0, green: 0, blue: 0, saturation: 0, count: 0 };
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
    bucket.saturation += saturation;
    bucket.count += 1;
    buckets.set(key, bucket);
  }

  const weighted = [...buckets.values()].map((bucket) => {
    const color: RGB = [
      Math.round(bucket.red / bucket.count),
      Math.round(bucket.green / bucket.count),
      Math.round(bucket.blue / bucket.count),
    ];
    const luminance = (color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722) / 255;
    const brightnessWeight = luminance < 0.1 || luminance > 0.94 ? 0.25 : 1;
    const score = bucket.count * (0.5 + bucket.saturation / bucket.count) * brightnessWeight;
    return { color, score };
  }).sort((left, right) => right.score - left.score);

  const palette: RGB[] = [];
  for (const { color } of weighted) {
    if (palette.every((selected) => colorDistance(color, selected) > 72)) palette.push(color);
    if (palette.length === 3) break;
  }

  if (weighted[0] && palette.length === 0) palette.push(weighted[0].color);
  if (palette.length === 0) return DEFAULT_PALETTE;
  // Repeat colors from simple covers; default colors could become an accent the artwork does not contain.
  return [palette[0], palette[1] ?? palette[0], palette[2] ?? palette[0]];
}

export function AmbientBackground() {
  const [palette, setPalette] = useState<RGB[]>(DEFAULT_PALETTE);
  const track = usePlayerStore(selectCurrentTrack);
  const albumId = track?.albumId;
  // gonic gives each track its own cover ID, so only the album's cover is the same for every track.
  const { data: album, isPending } = useQuery({ ...albumQuery(albumId ?? ''), enabled: albumId !== undefined });
  const waitingForAlbum = albumId !== undefined && isPending;
  const cacheKey = albumId ?? track?.coverArt;
  const albumCover = album?.coverArt;
  const trackCover = track?.coverArt;

  useEffect(() => {
    const cached = cacheKey === undefined ? undefined : paletteCache.get(cacheKey);
    if (cached) {
      setPalette(cached);
      return;
    }
    // Keep the current colors until the album's cover is known.
    if (waitingForAlbum) return;

    const covers = [...new Set([albumCover, trackCover])].filter((id) => id !== undefined);
    const image = new Image();
    image.decoding = 'async';

    const loadNext = () => {
      const cover = covers.shift();
      if (cover === undefined) setPalette(DEFAULT_PALETTE);
      else image.src = subsonicApi.coverArt(cover, 300);
    };
    image.onload = () => {
      try {
        const extracted = extractPalette(image);
        if (cacheKey !== undefined) paletteCache.set(cacheKey, extracted);
        setPalette(extracted);
      } catch {
        loadNext();
      }
    };
    image.onerror = loadNext;
    loadNext();

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [cacheKey, waitingForAlbum, albumCover, trackCover]);

  useEffect(() => {
    const accent = palette === DEFAULT_PALETTE ? undefined : accentFromPalette(palette);
    if (accent) document.documentElement.style.setProperty('--color-accent', accent);
    else document.documentElement.style.removeProperty('--color-accent');
  }, [palette]);

  useEffect(() => () => {
    document.documentElement.style.removeProperty('--color-accent');
  }, []);

  const gradients = `radial-gradient(circle at 12% 8%, rgb(${palette[0].join(' ')} / 0.5), transparent 52%), ` +
    `radial-gradient(circle at 90% 20%, rgb(${palette[1].join(' ')} / 0.46), transparent 55%), ` +
    `radial-gradient(circle at 48% 95%, rgb(${palette[2].join(' ')} / 0.42), transparent 58%)`;

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0" style={{ backgroundImage: gradients }} />
      <div className="absolute inset-0 bg-canvas/35" />
      <div className="absolute inset-0 bg-gradient-to-b from-canvas/35 via-canvas/65 to-canvas" />
      <div
        className="absolute inset-0 opacity-[0.07] mix-blend-soft-light"
        style={{ backgroundImage: `url(${noiseUrl})`, backgroundSize: '64px 64px' }}
      />
    </div>
  );
}
