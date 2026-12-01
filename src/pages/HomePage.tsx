import { useAlbumCollection } from '../api/queries';
import { AlbumRail } from '../components/AlbumRail';
import { LibraryRadio } from '../components/LibraryRadio';

export function HomePage() {
  const recent = useAlbumCollection('recent');
  const newest = useAlbumCollection('newest');

  return (
    <div>
      <header className="mb-9">
        <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Your library</p>
        <h1 className="text-3xl font-semibold tracking-tight">Listen</h1>
        <p className="mt-2 text-sm text-muted">Pick up where you left off, or find something new.</p>
      </header>
      <div className="space-y-10">
        <AlbumRail
          title="Recently played"
          albums={recent.data}
          isPending={recent.isPending}
          error={recent.error}
          empty="Albums you play will appear here."
        />
        <AlbumRail
          title="Newly added"
          albums={newest.data}
          isPending={newest.isPending}
          error={newest.error}
          empty="New additions to your library will appear here."
        />
        <LibraryRadio />
      </div>
    </div>
  );
}
