import type { Album } from '../api/types';
import { CoverArt } from './CoverArt';
import { AlbumActionMenu } from './MediaActionMenu';

interface AlbumCardProps {
  album: Album;
  showYear?: boolean;
  className?: string;
}

export function AlbumCard({ album, showYear = false, className = '' }: AlbumCardProps) {
  const artistName = album.displayArtist ?? album.artist ?? 'Unknown artist';

  return (
    // The menu sits beside the link, not inside it: nested interactive elements are invalid.
    <div className={`relative min-w-0 ${className}`}>
      <a
        href={`#/album/${encodeURIComponent(album.id)}`}
        className="group block rounded-lg"
        aria-label={`${album.name} by ${artistName}`}
      >
        <div className="overflow-hidden rounded-lg shadow-lg shadow-black/20">
          <CoverArt
            id={album.coverArt}
            size={300}
            className="aspect-square w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </div>
        <div className="mt-3 h-10 pr-10">
          <h3 className="truncate text-sm font-medium text-ink" title={album.name}>{album.name}</h3>
          <p className="mt-1 truncate text-xs text-muted">
            {artistName}{showYear && album.year ? ` · ${album.year}` : ''}
          </p>
        </div>
      </a>
      <div className="absolute -right-2 bottom-0"><AlbumActionMenu album={album} /></div>
    </div>
  );
}
