export function formatTime(value = 0): string {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

const LOSSLESS_FORMATS = new Set(['FLAC', 'ALAC', 'WAV', 'AIFF', 'APE', 'DSF', 'DFF', 'WV']);

export function formatQuality(track: { suffix?: string; contentType?: string; bitRate?: number }): string | undefined {
  let format = track.suffix?.toUpperCase();
  if (format === 'MP4') format = 'M4A';
  if (!format && track.contentType) {
    const subtype = track.contentType.split('/')[1]?.toUpperCase();
    format = subtype === 'MPEG' ? 'MP3' : subtype === 'MP4' ? 'M4A' : subtype;
  }
  if (!format) return undefined;
  return track.bitRate && !LOSSLESS_FORMATS.has(format) ? `${format} ${track.bitRate} kbps` : format;
}

export function formatCount(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;
}

export function formatDuration(value = 0): string {
  const minutes = Math.max(0, Math.round(value / 60));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}
