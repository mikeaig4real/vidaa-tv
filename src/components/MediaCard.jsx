import { useEffect, useRef, useState } from 'preact/hooks';
import { progressRatio } from '../services/player/progress.js';
import { useTitleLogo } from '../state/useTitleLogo.js';

export function MediaCard({ catalog, item, focused, progressEntry, onSelect, onFocus }) {
  const cardRef = useRef(null);
  const [isVisible, setIsVisible] = useState(
    () => !item.cardImage || item.cardImage.indexOf('data:') === 0
  );

  // Lazy-load image AND logo only when card approaches viewport (NT72671D friendly)
  useEffect(() => {
    if (isVisible || typeof IntersectionObserver !== 'function') {
      setIsVisible(true);
      return undefined;
    }
    const el = cardRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setIsVisible(true);
        io.disconnect();
      }
    }, { rootMargin: '180px' });
    io.observe(el);
    return () => io.disconnect();
  }, [isVisible, item.cardImage]);

  const logoUrl = useTitleLogo(catalog, item, 'w300', isVisible, focused);
  const pct = Math.round(progressRatio(progressEntry) * 100);

  return (
    <button
      ref={cardRef}
      type="button"
      class={`media-card${focused ? ' is-focused' : ''}`}
      onClick={() => onSelect && onSelect(item)}
      onMouseEnter={() => onFocus && onFocus(item)}
    >
      <div class="media-card__ratio">
        <div class="media-card__inner">
          {isVisible && item.cardImage ? (
            <img class="media-card__art" src={item.cardImage} alt="" loading="lazy" />
          ) : null}
          <div class="media-card__scrim">
            {logoUrl ? (
              <img class="media-card__logo" src={logoUrl} alt={item.title} />
            ) : (
              <span class="media-card__title">{item.title}</span>
            )}
          </div>
          {pct > 0 ? (
            <div class="media-card__progress">
              <div class="media-card__progress-fill" style={{ width: `${pct}%` }} />
            </div>
          ) : null}
        </div>
      </div>
    </button>
  );
}

export function SkeletonCard() {
  return (
    <div class="media-card" aria-hidden="true">
      <div class="media-card__ratio">
        <div class="media-card__inner skel-pulse" />
      </div>
    </div>
  );
}
