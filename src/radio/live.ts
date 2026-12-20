/**
 * Live radio: every station is "on air" all the time. A station's position is derived from the
 * clock, so tuning away and back finds it where it would be had it kept playing, and every device
 * hears the same moment. Each station gets a fixed offset so stations are not in step.
 */

/** FNV-1a, so a station keeps the same offset across reloads and devices. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/**
 * Seconds into the station's file that are on air at `now` (milliseconds since the epoch).
 *
 * The loop length is the duration in whole seconds, the precision the server reports, so every
 * caller computes the same position from the same station, whatever duration source it has.
 * Even a fraction of a second of difference in the loop length would put two callers at
 * unrelated positions, because the clock has run through billions of seconds.
 */
export function livePosition(stationKey: string, duration: number, now = Date.now()): number {
  const period = Math.floor(duration);
  if (!(period > 0)) return 0;
  const offset = hash(stationKey) % period;
  return (Math.floor(now / 1000) % period + offset) % period + (now % 1000) / 1000;
}

/** Positions closer than this to live are left alone instead of seeking. */
export const LIVE_TOLERANCE_SECONDS = 2;
