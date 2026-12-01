import type { Song } from '../api/types';
import { CoverArt } from '../components/CoverArt';
import { Icon } from '../components/Icon';
import { QualityBadge } from '../components/QualityBadge';
import { player } from './controller';
import { selectCurrentTrack, usePlayerStore } from './store';
import { TransportControls } from './TransportControls';
import { VolumeControl } from './VolumeControl';
import { WaveformSeekBar } from './WaveformSeekBar';

interface PlayerBarProps {
  onExpand: () => void;
}

function TrackInfo({ track, onExpand }: { track?: Song; onExpand: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {track ? (
        <button
          type="button"
          onClick={onExpand}
          className="shrink-0 cursor-pointer rounded-md"
          aria-label="Open now playing"
          title="Open now playing"
        >
          <CoverArt
            id={track.coverArt}
            size={600}
            eager
            alt={`${track.album ?? track.title} cover`}
            className="size-12 rounded-md object-cover md:size-14"
          />
        </button>
      ) : <CoverArt size={600} className="size-12 shrink-0 rounded-md object-cover md:size-14" />}
      <div className="min-w-0">
        {track ? (
          <>
            <button
              type="button"
              onClick={onExpand}
              className="block max-w-full text-left"
              aria-label={`Open now playing: ${track.title}`}
              title="Open now playing"
            >
              <span className="block truncate text-xs font-medium hover:text-accent sm:text-sm">{track.title}</span>
            </button>
            <div className="mt-0.5 truncate text-[0.65rem] sm:text-xs">
              {track.artistId ? (
                <a href={`#/artist/${encodeURIComponent(track.artistId)}`} className="text-muted hover:text-accent" title={`Show artist: ${track.displayArtist ?? track.artist}`}>
                  {track.displayArtist ?? track.artist ?? 'Unknown artist'}
                </a>
              ) : <span className="text-muted">{track.displayArtist ?? track.artist ?? 'Unknown artist'}</span>}
            </div>
            {track.albumId && track.album && (
              <div className="mt-0.5 truncate text-[0.6rem] sm:text-[0.68rem]">
                <a href={`#/album/${encodeURIComponent(track.albumId)}`} className="text-muted/75 hover:text-accent" title={`Show album: ${track.album}`}>
                  {track.album}
                </a>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-muted sm:text-sm">Nothing playing</p>
            <p className="mt-1 hidden text-xs text-muted sm:block">Choose an album to start listening</p>
          </>
        )}
      </div>
    </div>
  );
}

export function PlayerBar({ onExpand }: PlayerBarProps) {
  const track = usePlayerStore(selectCurrentTrack);
  const currentTime = usePlayerStore((state) => state.currentTime);
  const duration = usePlayerStore((state) => state.duration);
  const queueLength = usePlayerStore((state) => state.queue.length);
  const queueOpen = usePlayerStore((state) => state.queueOpen);
  const playbackError = usePlayerStore((state) => state.playbackError);

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    // With nothing playing, leave the space to the library on small screens.
    <footer className={`divider-top relative bg-panel/90 px-3 py-2 backdrop-blur-xl sm:px-5 lg:block lg:py-2.5 ${track ? '' : 'hidden'}`}>
      {/* Small screens show progress here; Now Playing has a full-size seek control. */}
      <div className="absolute inset-x-0 top-0 h-0.5 bg-white/10 lg:hidden" aria-hidden="true">
        <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
      </div>
      <div className="player-grid items-center gap-x-2 gap-y-1 lg:gap-x-4 xl:gap-x-5">
        <div className="player-info min-w-0"><TrackInfo track={track} onExpand={onExpand} /></div>
        <div className="player-controls flex justify-center lg:justify-start"><TransportControls /></div>
        <button
          type="button"
          onClick={player.toggleQueue}
          className={`player-queue flex min-h-10 items-center gap-1 rounded-full px-2 text-xs transition hover:bg-raised/70 ${queueOpen ? 'text-accent' : 'text-muted hover:text-ink'}`}
          aria-label="Toggle play queue"
          aria-expanded={queueOpen}
          title="Play queue"
        >
          <Icon name="queue" className="size-5" />
          <span>{queueLength}</span>
        </button>
        <div className="player-waveform min-w-0">
          <WaveformSeekBar
            trackId={track?.id ?? 'empty'}
            currentTime={currentTime}
            duration={track ? duration : 0}
            onSeek={player.seekTo}
          />
        </div>
        <div className="player-quality">{track && <QualityBadge track={track} />}</div>
        <div className="player-volume"><VolumeControl /></div>
        <div className="player-expand">
          <button
            type="button"
            onClick={onExpand}
            disabled={!track}
            className="rounded-full p-2.5 text-muted transition hover:bg-raised/70 hover:text-accent disabled:opacity-30"
            aria-label="Open now playing"
            title="Now playing"
          >
            <Icon name="chevronUp" className="size-5" />
          </button>
        </div>
      </div>
      {playbackError && <p className="mt-1 text-center text-[0.65rem] text-red-300" role="alert">{playbackError}</p>}
    </footer>
  );
}
