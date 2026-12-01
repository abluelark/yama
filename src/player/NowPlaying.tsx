import { useEffect, useRef } from 'react';
import { CoverArt } from '../components/CoverArt';
import { Icon } from '../components/Icon';
import { QualityBadge } from '../components/QualityBadge';
import { formatTime } from '../utils/format';
import { player } from './controller';
import { selectCurrentTrack, usePlayerStore } from './store';
import { TransportControls } from './TransportControls';
import { VolumeControl } from './VolumeControl';
import { WaveformSeekBar } from './WaveformSeekBar';

interface NowPlayingProps {
  open: boolean;
  onClose: () => void;
}

export function NowPlaying({ open, onClose }: NowPlayingProps) {
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const track = usePlayerStore(selectCurrentTrack);
  const currentTime = usePlayerStore((state) => state.currentTime);
  const duration = usePlayerStore((state) => state.duration);
  const queueOpen = usePlayerStore((state) => state.queueOpen);
  const playbackError = usePlayerStore((state) => state.playbackError);

  useEffect(() => {
    if (open && !track) onClose();
  }, [open, track, onClose]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    backButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open || !track) return null;

  return (
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-canvas/75 text-ink backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
    >
      <div className="min-h-full bg-gradient-to-b from-canvas/10 via-transparent to-canvas/45 safe-screen px-5 sm:px-8 lg:px-12">
        <header className="mx-auto flex max-w-7xl items-center justify-between">
          <p className="text-[0.65rem] font-semibold tracking-[0.24em] text-muted uppercase">Now playing</p>
          <button
            ref={backButtonRef}
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/8 bg-panel/35 p-3 text-muted transition hover:bg-panel/60 hover:text-ink"
            aria-label="Back to main view"
            title="Back to main view"
          >
            <Icon name="chevronDown" className="size-5" />
          </button>
        </header>

        <div className="mx-auto grid max-w-6xl items-center gap-5 py-5 lg:min-h-[calc(100vh-7rem)] lg:grid-cols-[minmax(0,1.05fr)_minmax(20rem,0.95fr)] lg:gap-16 lg:py-8">
          <div className="mx-auto w-[min(78vw,38dvh,28rem)] lg:w-full lg:max-w-[34rem]">
            <CoverArt
              id={track.coverArt}
              size={600}
              eager
              alt={`${track.album ?? track.title} cover`}
              className="aspect-square w-full rounded-2xl object-cover shadow-2xl shadow-black/60 ring-1 ring-white/10"
            />
          </div>

          <section className="mx-auto w-full max-w-lg rounded-2xl border border-white/8 bg-canvas/60 p-5 text-center shadow-2xl shadow-black/25 backdrop-blur-2xl sm:p-7 lg:mx-0 lg:text-left" aria-label={`${track.title} by ${track.artist ?? 'Unknown artist'}`}>
            <p className="truncate text-xs font-medium text-accent" title={track.album}>{track.album ?? 'Unknown album'}</p>
            <h1 className="mt-2 text-2xl leading-tight font-semibold tracking-tight sm:text-4xl lg:mt-3">{track.title}</h1>
            <p className="mt-3 text-sm text-muted">{track.displayArtist ?? track.artist ?? 'Unknown artist'}</p>
            {(track.discNumber || track.track) && (
              <p className="mt-2 text-xs text-muted/70">
                {track.discNumber ? `Disc ${track.discNumber}` : ''}{track.discNumber && track.track ? ' · ' : ''}{track.track ? `Track ${track.track}` : ''}
              </p>
            )}

            <div className="mt-5 lg:mt-8">
              <WaveformSeekBar
                trackId={track.id}
                currentTime={currentTime}
                duration={duration}
                onSeek={player.seekTo}
                className="h-14"
              />
              <div className="mt-2 flex justify-between font-mono text-[0.68rem] text-muted tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            <div className="mt-4 lg:mt-6 lg:-ml-3 lg:flex lg:justify-start">
              <TransportControls expanded />
            </div>

            <div className="mx-auto mt-5 flex max-w-sm items-center justify-between gap-3 lg:mx-0 lg:mt-7">
              <QualityBadge track={track} />
              <button
                type="button"
                onClick={player.toggleQueue}
                className={`flex min-h-11 items-center gap-2 rounded-full px-3 text-xs font-medium transition hover:bg-panel/50 ${queueOpen ? 'text-accent' : 'text-muted hover:text-ink'}`}
                aria-label="Toggle play queue"
                aria-expanded={queueOpen}
                title="Play queue"
              >
                <Icon name="queue" className="size-5" /> Queue
              </button>
              <VolumeControl expanded />
            </div>
            {playbackError && <p className="mt-4 text-xs text-red-300" role="alert">{playbackError}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
