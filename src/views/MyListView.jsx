import { useEffect, useMemo, useState } from 'preact/hooks';
import { MediaCard } from '../components/MediaCard.jsx';
import { MediaRow } from '../components/MediaRow.jsx';
import { KEYS } from '../tv/keys.js';
import { clampIndex } from '../tv/focus.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const COLS = 4;

export function MyListView({
  catalog,
  myListIds,
  progressMap,
  isNavFocused,
  onFocusNav,
  onOpenDetail,
  onToggleMyList,
  onBrowseMovies,
  onHeroChange
}) {
  const cwItems = useMemo(() => {
    return Object.values(progressMap || {})
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((entry) => catalog.getById(entry.itemId))
      .filter(Boolean);
  }, [catalog, progressMap]);

  const savedItems = useMemo(() => {
    return myListIds.map((id) => catalog.getById(id)).filter(Boolean);
  }, [catalog, myListIds]);

  const isEmpty = cwItems.length === 0 && savedItems.length === 0;
  const [zone, setZone] = useState(cwItems.length > 0 ? 'cw' : 'grid');
  const [cwIdx, setCwIdx] = useState(0);
  const [gridIdx, setGridIdx] = useState(0);

  const safeCw = clampIndex(cwIdx, cwItems.length);
  const safeGrid = clampIndex(gridIdx, savedItems.length);
  const activeItem = zone === 'cw' ? cwItems[safeCw] : savedItems[safeGrid];

  useEffect(() => {
    if (activeItem && onHeroChange) onHeroChange(activeItem);
  }, [activeItem, onHeroChange]);

  useEffect(() => {
    if (zone === 'cw' && cwItems.length === 0 && savedItems.length > 0) setZone('grid');
    if (zone === 'grid' && savedItems.length === 0 && cwItems.length > 0) setZone('cw');
  }, [zone, cwItems.length, savedItems.length]);

  useRemoteKeys((e, kc) => {
    if (isNavFocused) return;

    if (isEmpty) {
      if (kc === KEYS.UP) onFocusNav();
      else if (kc === KEYS.OK && onBrowseMovies) onBrowseMovies();
      else return;
      e.preventDefault();
      return;
    }

    if (zone === 'cw') {
      if (kc === KEYS.LEFT) setCwIdx((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) setCwIdx((i) => Math.min(cwItems.length - 1, i + 1));
      else if (kc === KEYS.UP) onFocusNav();
      else if (kc === KEYS.DOWN && savedItems.length > 0) setZone('grid');
      else if (kc === KEYS.OK && cwItems[safeCw]) onOpenDetail(cwItems[safeCw]);
      else if (kc === KEYS.YELLOW && cwItems[safeCw]) onToggleMyList(cwItems[safeCw].id);
      else return;
      e.preventDefault();
      return;
    }

    if (kc === KEYS.LEFT) setGridIdx((i) => Math.max(0, i - 1));
    else if (kc === KEYS.RIGHT) setGridIdx((i) => Math.min(savedItems.length - 1, i + 1));
    else if (kc === KEYS.DOWN) setGridIdx((i) => Math.min(savedItems.length - 1, i + COLS));
    else if (kc === KEYS.UP) {
      if (safeGrid < COLS) {
        if (cwItems.length > 0) setZone('cw');
        else onFocusNav();
      } else setGridIdx(safeGrid - COLS);
    } else if (kc === KEYS.OK && savedItems[safeGrid]) onOpenDetail(savedItems[safeGrid]);
    else if (kc === KEYS.YELLOW && savedItems[safeGrid]) onToggleMyList(savedItems[safeGrid].id);
    else return;
    e.preventDefault();
  });

  if (isEmpty) {
    return (
      <div class="mylist-wrap">
        <div class="mylist-empty">
          <h1 class="mylist-empty__title">Your lists are empty</h1>
          <p class="mylist-empty__sub">Save a title to find it here.</p>
          <button
            type="button"
            class={`pill-btn pill-btn--primary${!isNavFocused ? ' is-focused' : ''}`}
            onClick={onBrowseMovies}
          >
            Browse Movies
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="mylist-wrap">
      {cwItems.length > 0 ? (
        <MediaRow
          catalog={catalog}
          title="Continue watching"
          items={cwItems}
          focusedCol={safeCw}
          isRowFocused={!isNavFocused && zone === 'cw'}
          progressMap={progressMap}
          onSelect={onOpenDetail}
          onFocus={(c) => { setZone('cw'); setCwIdx(c); }}
        />
      ) : null}

      {savedItems.length > 0 ? (
        <>
          <div class="section-header-bar">
            <h2 class="row-title">My List</h2>
          </div>
          <div class="card-grid-4">
            {savedItems.map((item, i) => (
              <MediaCard
                key={`${item.mediaType}:${item.id}`}
                catalog={catalog}
                item={item}
                focused={!isNavFocused && zone === 'grid' && i === safeGrid}
                progressEntry={progressMap[item.id]}
                onSelect={onOpenDetail}
                onFocus={() => { setZone('grid'); setGridIdx(i); }}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
