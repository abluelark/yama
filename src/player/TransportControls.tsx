import { Icon } from '../components/Icon';
import { player } from './controller';
import { usePlayerStore } from './store';

interface TransportControlsProps {
  expanded?: boolean;
}

/** Keep the same number of equally sized buttons on each side so Play stays centered. */
export function TransportControls({ expanded = false }: TransportControlsProps) {
  const hasTrack = usePlayerStore((state) => state.currentIndex >= 0);
  const status = usePlayerStore((state) => state.status);
  const shuffleEnabled = usePlayerStore((state) => state.shuffleEnabled);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  // Radio: previous/next change station; shuffle and repeat do not apply to a live broadcast.
  const radio = usePlayerStore((state) => state.mode === 'radio');
  const playing = status === 'playing';
  const repeating = repeatMode !== 'off';

  const button = `relative grid shrink-0 place-items-center rounded-full transition disabled:opacity-30 ${expanded ? 'size-10 sm:size-11' : 'size-10 lg:size-9'}`;
  const quiet = `${button} text-muted hover:bg-raised/70 hover:text-ink`;
  // Never combine the two text colors: Tailwind's stylesheet order, not class order, picks the winner.
  const toggle = (active: boolean) => (active ? `${button} bg-accent/20 text-accent hover:bg-accent/30` : quiet);
  const toggleIcon = expanded ? 'size-5' : 'size-4';
  const skipIcon = expanded ? 'size-6' : 'size-5 lg:size-4';

  return (
    <div className={`flex items-center justify-center ${expanded ? 'gap-1 sm:gap-3' : 'gap-3 lg:gap-1.5'}`}>
      {!radio && <button
        type="button"
        onClick={player.toggleShuffle}
        disabled={!hasTrack}
        className={toggle(shuffleEnabled)}
        aria-label="Shuffle"
        aria-pressed={shuffleEnabled}
        title={shuffleEnabled ? 'Shuffle on' : 'Shuffle off'}
      >
        <Icon name="shuffle" className={toggleIcon} />
      </button>}
      <button type="button" onClick={player.previous} disabled={!hasTrack} className={quiet} aria-label={radio ? 'Previous station' : 'Previous track'} title={radio ? 'Previous station' : undefined}>
        <Icon name="previous" className={skipIcon} />
      </button>
      <button
        type="button"
        onClick={player.toggle}
        disabled={!hasTrack}
        className={`grid shrink-0 place-items-center rounded-full text-canvas transition disabled:opacity-30 ${expanded ? 'size-14 bg-accent shadow-lg shadow-black/25 hover:bg-ink' : 'size-11 bg-ink hover:bg-accent lg:size-10'}`}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {status === 'loading'
          ? <span className={`${expanded ? 'size-5' : 'size-4'} animate-spin rounded-full border-2 border-canvas/30 border-t-canvas`} aria-label="Loading" />
          : <Icon name={playing ? 'pause' : 'play'} className={expanded ? 'size-6' : 'size-5'} />}
      </button>
      <button type="button" onClick={player.next} disabled={!hasTrack} className={quiet} aria-label={radio ? 'Next station' : 'Next track'} title={radio ? 'Next station' : undefined}>
        <Icon name="next" className={skipIcon} />
      </button>
      {!radio && <button
        type="button"
        onClick={player.toggleRepeat}
        disabled={!hasTrack}
        className={toggle(repeating)}
        aria-label={`Repeat: ${repeatMode}. Change repeat mode`}
        aria-pressed={repeating}
        title={`Repeat: ${repeatMode}`}
      >
        <Icon name="repeat" className={toggleIcon} />
        {repeatMode === 'one' && (
          <span className="absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-accent text-[0.6rem] leading-none font-bold text-canvas">1</span>
        )}
      </button>}
    </div>
  );
}
