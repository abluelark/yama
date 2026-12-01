import type { Song } from '../api/types';
import { formatQuality } from '../utils/format';

interface QualityBadgeProps {
  track: Song;
  className?: string;
}

export function QualityBadge({ track, className = '' }: QualityBadgeProps) {
  const quality = formatQuality(track);
  if (!quality) return null;
  const details = [track.contentType, track.bitRate ? `${track.bitRate} kbps` : undefined, track.bitDepth ? `${track.bitDepth}-bit` : undefined, track.samplingRate ? `${track.samplingRate / 1000} kHz` : undefined].filter(Boolean).join(' · ');

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md border border-white/10 bg-panel/45 px-2 py-1 text-[0.6rem] font-semibold tracking-wide whitespace-nowrap text-muted ${className}`}
      title={details || quality}
    >
      {quality}
    </span>
  );
}
