import { create } from 'zustand';

const STORAGE_KEY = 'yama-library-id';

interface LibraryState {
  /** Undefined means all libraries. IDs are strings because gonic's first folder ID is 0. */
  selectedId?: string;
}

function savedLibraryId(): string | undefined {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export const useLibraryStore = create<LibraryState>(() => ({ selectedId: savedLibraryId() }));

export function selectLibrary(id: string | undefined): void {
  useLibraryStore.setState({ selectedId: id });
  try {
    if (id === undefined) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // The selection still applies to this session when storage is unavailable.
  }
}
