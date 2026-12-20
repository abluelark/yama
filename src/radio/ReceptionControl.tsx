import { player } from '../player/controller';
import { usePlayerStore } from '../player/store';
import { RECEPTION_MODES } from './reception';

interface ReceptionControlProps {
  /** Small type for the player bar. */
  compact?: boolean;
  /** Show the selected mode's description under the buttons. */
  describe?: boolean;
  className?: string;
}

/** Hi-Fi / FM / AM / Shortwave. */
export function ReceptionControl({ compact = false, describe = false, className = '' }: ReceptionControlProps) {
  const reception = usePlayerStore((state) => state.reception);
  const selected = RECEPTION_MODES.find((mode) => mode.id === reception);

  return (
    <div className={className}>
      <div
        className={`grid grid-cols-4 rounded-full border border-white/8 bg-panel/35 ${compact ? 'p-0.5' : 'p-1'}`}
        role="radiogroup"
        aria-label="Reception"
      >
        {RECEPTION_MODES.map((mode) => {
          const checked = mode.id === reception;
          return (
            <button
              key={mode.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => player.setReception(mode.id)}
              title={mode.description}
              className={`rounded-full font-medium whitespace-nowrap transition ${
                compact ? 'px-2.5 py-1 text-[0.65rem]' : 'px-3 py-2 text-xs sm:px-4'
              } ${checked ? 'bg-raised text-accent shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {compact && mode.id === 'shortwave' ? 'SW' : mode.label}
            </button>
          );
        })}
      </div>
      {describe && selected && <p className="mt-2 text-xs text-muted">{selected.description}</p>}
    </div>
  );
}

/** A small "live" marker: a pulsing dot while the station plays. */
export function LiveBadge({ playing, className = '' }: { playing: boolean; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-panel/45 px-2 py-1 text-[0.6rem] font-semibold tracking-[0.14em] text-ink uppercase ${className}`}
    >
      <span className={`size-1.5 rounded-full ${playing ? 'animate-pulse bg-red-400' : 'bg-muted'}`} aria-hidden="true" />
      Live
    </span>
  );
}
