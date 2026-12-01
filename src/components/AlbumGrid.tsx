import type { Album } from '../api/types';
import { AlbumCard } from './AlbumCard';

interface AlbumGridProps {
  albums: Album[];
}

export function AlbumGrid({ albums }: AlbumGridProps) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {albums.map((album) => <AlbumCard key={album.id} album={album} showYear />)}
    </div>
  );
}
