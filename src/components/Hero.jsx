import { StarRating } from './Icon.jsx';
import { useTitleLogo } from '../state/useTitleLogo.js';

export function Hero({ catalog, item }) {
  const logoUrl = useTitleLogo(catalog, item, 'w500', true, true);
  if (!item) return null;
  const kindLabel = item.mediaType === 'show' ? 'Series' : 'Film';

  return (
    <section class="hero-copy">
      {logoUrl ? (
        <img class="hero-logo-img" src={logoUrl} alt={item.title} />
      ) : (
        <h1 class="hero-logo-text">{item.title}</h1>
      )}
      <div class="meta-line">
        <StarRating ratingPct={item.ratingPct} />
        <span>{item.ratingPct}%</span>
        <span class="meta-dot">·</span>
        <span>{kindLabel}</span>
        {item.year ? (
          <>
            <span class="meta-dot">·</span>
            <span>{item.year}</span>
          </>
        ) : null}
      </div>
      <p class="hero-synopsis">{item.synopsis}</p>
    </section>
  );
}
