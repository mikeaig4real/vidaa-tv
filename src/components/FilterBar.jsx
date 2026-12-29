import { Icon } from './Icon.jsx';

export function FilterBar({
  mediaType,
  genre,
  sort,
  focusedIdx,
  isBarFocused,
  onToggleType,
  onCycleGenre,
  onCycleSort
}) {
  return (
    <div class="filter-bar">
      <div class="segmented">
        <button
          type="button"
          class={`seg-btn${mediaType === 'movie' ? ' seg-btn--active' : ''}${isBarFocused && focusedIdx === 0 ? ' is-focused' : ''}`}
          onClick={() => onToggleType('movie')}
        >
          Movies
        </button>
        <button
          type="button"
          class={`seg-btn${mediaType === 'show' ? ' seg-btn--active' : ''}${isBarFocused && focusedIdx === 1 ? ' is-focused' : ''}`}
          onClick={() => onToggleType('show')}
        >
          TV Shows
        </button>
      </div>

      <button
        type="button"
        class={`filter-pill${genre !== 'All' ? ' filter-pill--active' : ''}${isBarFocused && focusedIdx === 2 ? ' is-focused' : ''}`}
        onClick={onCycleGenre}
      >
        <span>Genre: {genre}</span>
        <Icon name="chevDown" size={14} />
      </button>

      <button
        type="button"
        class={`filter-pill${isBarFocused && focusedIdx === 3 ? ' is-focused' : ''}`}
        onClick={onCycleSort}
      >
        <span>{sort === 'popular' ? 'Most Popular' : 'Newest First'}</span>
        <Icon name="chevDown" size={14} />
      </button>
    </div>
  );
}

export const FILTER_BAR_COUNT = 4;
