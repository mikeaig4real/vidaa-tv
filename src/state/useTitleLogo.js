import { useEffect, useState } from 'preact/hooks';

/**
 * Lazy-loads TMDB title logo PNGs via the catalog's queued, cached resolver.
 * Never throws or blocks rendering; falls back smoothly to text until loaded.
 */
export function useTitleLogo(catalog, item, size, enabled, highPriority) {
  const [logoUrl, setLogoUrl] = useState(() => {
    if (!catalog || typeof catalog.getCachedLogoUrl !== 'function' || !item) return null;
    return catalog.getCachedLogoUrl(item, size);
  });

  useEffect(() => {
    if (!enabled || !item || !catalog || typeof catalog.resolveLogoUrl !== 'function') {
      setLogoUrl(null);
      return undefined;
    }
    const cached = catalog.getCachedLogoUrl ? catalog.getCachedLogoUrl(item, size) : null;
    if (cached) {
      setLogoUrl(cached);
      return undefined;
    }
    let cancelled = false;
    setLogoUrl(null);
    catalog.resolveLogoUrl(item, size, !!highPriority).then((url) => {
      if (!cancelled) setLogoUrl(url || null);
    });
    return () => { cancelled = true; };
  }, [catalog, item ? item.id : null, size, enabled, highPriority]);

  return logoUrl;
}
