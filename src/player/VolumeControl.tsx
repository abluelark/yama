import { Icon } from '../components/Icon';
import { player } from './controller';
import { usePlayerStore } from './store';

/** Desktop only: phones and tablets use their hardware volume buttons. */
export function VolumeControl({ expanded = false }: { expanded?: boolean }) {
  const volume = usePlayerStore((state) => state.volume);
  const muted = usePlayerStore((state) => state.muted);
  const silent = muted || volume === 0;

  return (
    <div className={`hidden items-center lg:pointer-fine:flex ${expanded ? 'min-w-0 flex-1 gap-3' : 'gap-2'}`}>
      <button
        type="button"
        onClick={player.toggleMute}
        className="rounded-full p-2 text-muted transition hover:text-ink"
        aria-label={silent ? 'Unmute' : 'Mute'}
      >
        <Icon name={silent ? 'volumeMute' : 'volume'} className={expanded ? 'size-5' : 'size-4'} />
      </button>
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(event) => player.setVolume(Number(event.target.value))}
        className={`cursor-pointer accent-accent ${expanded ? 'h-1.5 min-w-0 flex-1' : 'h-1 w-16 xl:w-24'}`}
      />
      {expanded && (
        <span className="w-9 text-right font-mono text-[0.68rem] text-muted tabular-nums">
          {Math.round((muted ? 0 : volume) * 100)}%
        </span>
      )}
    </div>
  );
}
