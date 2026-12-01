import type { Album } from '../api/types';
import { AlbumCard } from './AlbumCard';

/** Shared with Library Radio so its tile always matches the album artwork. */
export const RAIL_ITEM_WIDTH = 'w-40 sm:w-44 lg:w-48';

interface AlbumRailProps {
  title: string;
  albums?: Album[];
  isPending: boolean;
  error: Error | null;
  empty: string;
}

export function AlbumRail({ title, albums, isPending, error, empty }: AlbumRailProps) {
  return (
    <section aria-label={title}>
      <h2 className="mb-4 text-lg font-semibold tracking-tight">{title}</h2>
      {error ? (
        <p className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-xs text-red-200" role="alert">{error.message}</p>
      ) : isPending ? (
        <div className="flex gap-4 overflow-hidden" aria-label={`Loading ${title}`}>
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className={`${RAIL_ITEM_WIDTH} shrink-0 animate-pulse`}>
              <div className="aspect-square rounded-lg bg-raised" />
              <div className="mt-3 h-3.5 w-4/5 rounded bg-raised" />
              <div className="mt-2 h-3 w-3/5 rounded bg-raised" />
            </div>
          ))}
        </div>
      ) : !albums?.length ? (
        <p className="rounded-xl border border-white/6 bg-panel/40 px-5 py-8 text-sm text-muted">{empty}</p>
      ) : (
        <div className="library-scroll flex gap-4 overflow-x-auto pr-2 pb-4">
          {albums.map((album) => (
            <AlbumCard key={album.id} album={album} className={`${RAIL_ITEM_WIDTH} shrink-0`} />
          ))}
        </div>
      )}
    </section>
  );
}
