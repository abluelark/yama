import { useState } from 'react';
import { useAlbums } from '../api/queries';
import type { AlbumSort } from '../api/queries';
import { AlbumGrid } from '../components/AlbumGrid';
import { PageState } from '../components/PageState';

const sortOptions: Array<{ value: AlbumSort; label: string }> = [
  { value: 'newest', label: 'Recently added' },
  { value: 'byYear', label: 'Date released' },
  { value: 'alphabeticalByName', label: 'Alphabetical' },
];

export function AlbumsPage() {
  const [sort, setSort] = useState<AlbumSort>('newest');
  const { data, isPending, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useAlbums(sort);
  const albums = data?.pages.flat() ?? [];

  return (
    <section>
      <header className="mb-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Library</p>
            <h1 className="text-3xl font-semibold tracking-tight">Albums</h1>
          </div>
          {albums.length > 0 && <p className="shrink-0 text-xs text-muted">{albums.length}{hasNextPage ? '+' : ''} albums</p>}
        </div>
        <div className="mt-5 grid grid-cols-3 rounded-full border border-white/8 bg-panel/35 p-1 sm:inline-flex sm:w-auto" role="group" aria-label="Sort albums">
          {sortOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSort(option.value)}
              aria-pressed={sort === option.value}
              className={`rounded-full px-2.5 py-2 text-[0.68rem] font-medium whitespace-nowrap transition sm:px-4 sm:text-xs ${sort === option.value ? 'bg-raised text-accent shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </header>
      {isPending || error ? <PageState error={error} /> : !albums.length ? <PageState empty="No albums found." /> : (
        <>
          <AlbumGrid albums={albums} />
          {hasNextPage && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="rounded-full border border-white/10 px-6 py-2.5 text-xs font-medium transition hover:border-accent/50 hover:text-accent disabled:opacity-50"
              >
                {isFetchingNextPage ? 'Loading…' : 'Load more albums'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
