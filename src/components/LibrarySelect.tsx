import { useActiveLibraryId, useMusicFolders } from '../api/queries';
import { selectLibrary } from '../library/store';

/** Hidden unless the server offers a choice of libraries. */
export function LibrarySelect({ className = '' }: { className?: string }) {
  const { data: folders } = useMusicFolders();
  const activeId = useActiveLibraryId();
  if (!folders || folders.length < 2) return null;

  return (
    <select
      aria-label="Library"
      // An empty value means all libraries; folder IDs, including "0", are never empty.
      value={activeId ?? ''}
      onChange={(event) => selectLibrary(event.target.value === '' ? undefined : event.target.value)}
      className={`min-w-0 cursor-pointer rounded-lg border border-white/10 bg-panel px-3 py-2 text-base text-ink md:text-xs ${className}`}
    >
      <option value="">All libraries</option>
      {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
    </select>
  );
}
