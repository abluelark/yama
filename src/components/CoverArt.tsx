import { useEffect, useMemo, useState } from 'react';
import { subsonicApi } from '../api/client';
import { Icon } from './Icon';

interface CoverArtProps {
  id?: string;
  size: 300 | 600;
  alt?: string;
  className?: string;
  eager?: boolean;
}

export function CoverArt({ id, size, alt = '', className = '', eager = false }: CoverArtProps) {
  // Signing once per id/size prevents re-renders from changing the salt and refetching artwork.
  const src = useMemo(() => (id ? subsonicApi.coverArt(id, size) : undefined), [id, size]);
  const [preloadedSrc, setPreloadedSrc] = useState<string>();
  const [failedSrc, setFailedSrc] = useState<string>();

  useEffect(() => {
    if (!eager || !src) {
      setPreloadedSrc(undefined);
      return;
    }

    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      setFailedSrc(undefined);
      setPreloadedSrc(src);
    };
    image.onerror = () => {
      if (cancelled) return;
      setFailedSrc(src);
      setPreloadedSrc(undefined);
    };
    image.src = src;

    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [eager, src]);

  // Eager player artwork keeps the previous image visible until its replacement is ready.
  const visibleSrc = eager ? preloadedSrc : src;
  const failed = visibleSrc !== undefined && failedSrc === visibleSrc;
  const classes = `bg-raised ${className}`;

  if (!visibleSrc || failed) {
    return (
      <div className={`grid place-items-center text-muted/50 ${classes}`} aria-label={alt || undefined}>
        <Icon name="music" className="h-1/4 w-1/4 min-h-6 min-w-6" />
      </div>
    );
  }

  return (
    <img
      key={visibleSrc}
      src={visibleSrc}
      alt={alt}
      className={classes}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailedSrc(visibleSrc)}
    />
  );
}
