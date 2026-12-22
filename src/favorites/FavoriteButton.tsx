import { useState } from 'react';
import { Icon } from '../components/Icon';
import { useFavoriteIds, useSetFavorite } from './useFavorite';
import type { FavoriteItem } from './useFavorite';

export function FavoriteButton({ className = '', ...target }: FavoriteItem & { className?: string }) {
  const favorite = useFavoriteIds(target.kind).has(target.item.id);
  const setFavorite = useSetFavorite();
  const [error, setError] = useState<string>();
  const label = favorite ? 'Remove from favorites' : 'Add to favorites';

  const toggle = async () => {
    setError(undefined);
    try {
      await setFavorite(target, !favorite);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The favorite could not be saved.');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      className={`grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-raised/80 ${error ? 'text-red-300' : favorite ? 'text-accent' : 'text-muted hover:text-ink'} ${className}`}
      aria-label={label}
      aria-pressed={favorite}
      title={error ?? label}
    >
      <Icon name={favorite ? 'heartFilled' : 'heart'} className="size-5" />
    </button>
  );
}
