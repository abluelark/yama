import type { Song } from '../api/types';
import { CoverArt } from '../components/CoverArt';
import { Icon } from '../components/Icon';
import { PageState } from '../components/PageState';
import { player } from '../player/controller';
import { selectCurrentTrack, usePlayerStore } from '../player/store';
import type { GuideItem } from './guide';
import { onAirAt, useNow } from './hooks';
import { stationKey, stationName, useGuides, useRadioFolder, useStations } from './library';
import { livePosition } from './live';
import { LiveBadge, ReceptionControl } from './ReceptionControl';

interface StationCardProps {
  station: Song;
  guide?: GuideItem[];
  now: number;
  tuned: boolean;
  playing: boolean;
  onTune: () => void;
}

function StationCard({ station, guide, now, tuned, playing, onTune }: StationCardProps) {
  const name = stationName(station);
  const duration = station.duration ?? 0;
  const onAir = guide?.length ? onAirAt(guide, livePosition(stationKey(station), duration, now), duration, name) : undefined;
  // "Artist - Title" for a song, the title alone when there is no artist, or the break's label.
  const line = onAir?.item?.title
    ? [onAir.item.artist, onAir.item.title].filter(Boolean).join(' - ')
    : onAir?.title;
  const action = tuned && playing ? `Pause ${name}` : `Tune to ${name}`;

  return (
    <button type="button" onClick={onTune} className="group block min-w-0 rounded-lg text-left" aria-label={action} title={action}>
      <div className={`relative overflow-hidden rounded-lg shadow-lg shadow-black/20 ${tuned ? 'ring-2 ring-accent' : ''}`}>
        <CoverArt
          id={station.coverArt}
          size={300}
          alt=""
          className="aspect-square w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/35" aria-hidden="true">
          <span className="grid size-12 scale-90 place-items-center rounded-full bg-accent text-canvas opacity-0 shadow-lg shadow-black/40 transition group-hover:scale-100 group-hover:opacity-100">
            <Icon name={tuned && playing ? 'pause' : 'play'} className="size-5" />
          </span>
        </span>
        {tuned && <LiveBadge playing={playing} className="absolute top-2 left-2 bg-canvas/80 backdrop-blur-sm" />}
      </div>
      <div className="mt-3 h-10">
        <h3 className={`truncate text-sm font-medium ${tuned ? 'text-accent' : 'text-ink'}`} title={name}>{name}</h3>
        <p className="mt-1 truncate text-xs text-muted" title={line}>{line ?? ' '}</p>
      </div>
    </button>
  );
}

export function RadioPage() {
  const folder = useRadioFolder();
  const { data: stations, isPending, error } = useStations();
  const guides = useGuides(stations);
  const now = useNow(5000);
  const mode = usePlayerStore((state) => state.mode);
  const current = usePlayerStore(selectCurrentTrack);
  const status = usePlayerStore((state) => state.status);
  const playing = status === 'playing' || status === 'loading';

  const tune = (index: number) => {
    if (!stations) return;
    const station = stations[index];
    if (mode === 'radio' && current?.id === station.id && playing) player.toggle();
    else player.playStation(stations, index);
  };

  return (
    <section>
      <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Live</p>
          <h1 className="text-3xl font-semibold tracking-tight">Radio</h1>
          <p className="mt-2 text-sm text-muted">Every station is on the air. Tune in and it plays from right now.</p>
        </div>
        {folder && <ReceptionControl className="sm:shrink-0" />}
      </header>
      {!folder ? (
        <PageState empty='No radio library. Add a gonic music folder named "Radio" to listen to stations here.' />
      ) : isPending || error ? <PageState error={error} /> : !stations?.length ? <PageState empty="No stations found." /> : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {stations.map((station, index) => (
            <StationCard
              key={station.id}
              station={station}
              guide={guides[index]?.data}
              now={now}
              tuned={mode === 'radio' && current?.id === station.id}
              playing={playing}
              onTune={() => tune(index)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
