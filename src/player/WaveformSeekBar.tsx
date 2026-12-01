import { memo, useMemo } from 'react';
import { formatTime } from '../utils/format';

interface WaveformSeekBarProps {
  trackId: string;
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  className?: string;
}

const BAR_COUNT = 72;

function heightsForTrack(id: string): number[] {
  let seed = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    seed = Math.imul(seed ^ id.charCodeAt(index), 16777619);
  }
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  let previous = 0.5;
  return Array.from({ length: BAR_COUNT }, () => {
    const target = 0.16 + random() * 0.84;
    previous = previous * 0.42 + target * 0.58;
    return previous;
  });
}

const WaveformBars = memo(function WaveformBars({ heights, barClassName }: { heights: number[]; barClassName: string }) {
  return (
    <div className="flex h-full items-center gap-[2px]" aria-hidden="true">
      {heights.map((height, index) => (
        <span key={index} className={`min-w-0 flex-1 rounded-full ${barClassName}`} style={{ height: `${height * 100}%` }} />
      ))}
    </div>
  );
});

/** A deterministic waveform-style seek control; it does not decode or analyze the audio file. */
export function WaveformSeekBar({ trackId, currentTime, duration, onSeek, className = '' }: WaveformSeekBarProps) {
  const heights = useMemo(() => heightsForTrack(trackId), [trackId]);
  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      className={`relative h-10 w-full has-[input:focus-visible]:rounded-md has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent/60 ${className}`}
      title="Waveform-style progress. Click or drag to seek."
    >
      <WaveformBars heights={heights} barClassName="bg-white/15" />
      <div className="pointer-events-none absolute inset-0" style={{ clipPath: `inset(0 ${100 - progress}% 0 0)` }}>
        <WaveformBars heights={heights} barClassName="bg-accent" />
      </div>
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(currentTime, duration || 1)}
        disabled={duration <= 0}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
      />
    </div>
  );
}
