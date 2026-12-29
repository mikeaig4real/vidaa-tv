import { useEffect, useRef } from 'preact/hooks';
import { MediaCard, SkeletonCard } from './MediaCard.jsx';
import { scrollHorizontalTo } from '../tv/focus.js';

export function MediaRow({
  catalog,
  title,
  items,
  focusedCol,
  isRowFocused,
  progressMap,
  loading,
  loadingMore,
  error,
  hasMore,
  onLoadMore,
  onRetry,
  onSelect,
  onFocus
}) {
  const trackRef = useRef(null);

  useEffect(() => {
    if (!isRowFocused || !trackRef.current) return;
    const children = trackRef.current.children;
    if (children && children[focusedCol]) {
      scrollHorizontalTo(trackRef.current, children[focusedCol]);
    }
    // D-pad threshold trigger: fetch next page when focus nears end of rail
    if (hasMore && !loadingMore && !error && onLoadMore && focusedCol >= items.length - 4) {
      onLoadMore();
    }
  }, [isRowFocused, focusedCol, hasMore, loadingMore, error, onLoadMore, items.length]);

  function handleScroll() {
    const el = trackRef.current;
    if (!el || !hasMore || loadingMore || error || !onLoadMore) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 360) {
      onLoadMore();
    }
  }

  return (
    <section class="media-row">
      <div class="row-header">
        <h2 class="row-title">{title}</h2>
        {!hasMore && items.length > 0 && loadingMore === false && typeof onLoadMore === 'function' ? (
          <span class="row-meta">{items.length} titles</span>
        ) : null}
      </div>
      <div class="row-track" ref={trackRef} onScroll={handleScroll}>
        {loading && items.length === 0 ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          items.map((item, colIdx) => (
            <MediaCard
              key={`${item.mediaType}:${item.id}`}
              catalog={catalog}
              item={item}
              focused={isRowFocused && colIdx === focusedCol}
              progressEntry={progressMap ? progressMap[item.id] : null}
              onSelect={onSelect}
              onFocus={() => onFocus && onFocus(colIdx, item)}
            />
          ))
        )}

        {loadingMore ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <div class="rail-tail"><div class="mini-spinner" /></div>
          </>
        ) : null}

        {error && !loadingMore ? (
          <div class="rail-tail">
            <button
              type="button"
              class={`pill-btn${isRowFocused && focusedCol === items.length ? ' is-focused' : ''}`}
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
