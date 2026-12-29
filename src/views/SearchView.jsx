import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '../components/Icon.jsx';
import { MediaCard, SkeletonCard } from '../components/MediaCard.jsx';
import { MediaRow } from '../components/MediaRow.jsx';
import { OnScreenKeyboard, OSK_ROWS } from '../components/OnScreenKeyboard.jsx';
import { usePagedList } from '../state/usePagedList.js';
import { KEYS } from '../tv/keys.js';
import { clampIndex } from '../tv/focus.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const GRID_COLS = 4;

/**
 * Atlantic /tv Search parity:
 *  - Dimmed full-bleed backdrop of result #1 behind TopNav & keyboard
 *  - Full-width 4-row horizontal keyboard (A-M, N-Z, 0-9 + Space, Delete | Clear)
 *  - Horizontal 16:9 rail (~4.2 cards) seamlessly expanding into 4-col infinite grid
 */
export function SearchView({
  catalog,
  progressMap,
  remoteQuery,
  isNavFocused,
  onFocusNav,
  onOpenDetail,
  onHeroChange
}) {
  const [query, setQuery] = useState(remoteQuery ? remoteQuery.value : '');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [zone, setZone] = useState('osk'); // 'osk' | 'rail' | 'grid'
  const [oskRow, setOskRow] = useState(0);
  const [oskCol, setOskCol] = useState(0);
  const [railIdx, setRailIdx] = useState(0);
  const [gridIdx, setGridIdx] = useState(0);
  const scrollerRef = useRef(null);
  const gridRef = useRef(null);

  // Live text updates pushed from phone/laptop remote.html
  useEffect(() => {
    if (!remoteQuery) return;
    if (remoteQuery.mode === 'append') setQuery((q) => q + remoteQuery.value);
    else setQuery(remoteQuery.value);
  }, [remoteQuery]);

  // Support clipboard paste from laptop/USB keyboard
  useEffect(() => {
    function onPaste(ev) {
      const txt = ev.clipboardData ? ev.clipboardData.getData('text') : '';
      if (txt) {
        setQuery((q) => q + txt.replace(/\r?\n/g, ' '));
        ev.preventDefault();
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => clearTimeout(t);
  }, [query]);

  const searchFetcher = useMemo(() => {
    if (!debouncedQuery) {
      if (typeof catalog.getTrending === 'function') return catalog.getTrending;
      return null;
    }
    if (typeof catalog.searchMulti === 'function') {
      return (opts) => catalog.searchMulti({ query: debouncedQuery, page: opts.page });
    }
    return null;
  }, [catalog, debouncedQuery]);

  const localFallback = useMemo(() => {
    const all = catalog.getAllItems();
    const q = debouncedQuery.toLowerCase();
    const filtered = !q
      ? all
      : all.filter((it) => it.title.toLowerCase().indexOf(q) >= 0 || it.genres.join(' ').toLowerCase().indexOf(q) >= 0);
    return { items: filtered, page: 1, totalPages: 1, totalResults: filtered.length };
  }, [catalog, debouncedQuery]);

  const pager = usePagedList(
    searchFetcher,
    [catalog.id, debouncedQuery],
    searchFetcher ? null : localFallback
  );

  const firstItem = pager.items[0] || null;
  const safeRail = clampIndex(railIdx, Math.max(1, pager.items.length));
  const safeGrid = clampIndex(gridIdx, Math.max(1, pager.items.length));

  useEffect(() => {
    if (firstItem && onHeroChange) onHeroChange(firstItem);
  }, [firstItem, onHeroChange]);

  useEffect(() => {
    setRailIdx(0);
    setGridIdx(0);
  }, [debouncedQuery]);

  // Trigger pagination when entering last 2 rows of expanded 4-col grid
  useEffect(() => {
    if (zone !== 'grid' || !scrollerRef.current || !gridRef.current) return;
    const cardEl = gridRef.current.children[safeGrid - 4];
    if (cardEl) {
      const top = cardEl.offsetTop + gridRef.current.offsetTop;
      const bottom = top + cardEl.offsetHeight;
      const scroller = scrollerRef.current;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (top < scroller.scrollTop + 90) scroller.scrollTop = Math.max(0, top - 96);
      else if (bottom > scroller.scrollTop + scroller.clientHeight - 78) {
        scroller.scrollTop = Math.min(maxScroll, bottom - scroller.clientHeight + 92);
      }
    }
    const totalRows = Math.ceil(pager.items.length / GRID_COLS);
    const curRow = Math.floor(safeGrid / GRID_COLS);
    if (pager.hasMore && !pager.loadingMore && !pager.error && curRow >= totalRows - 2) {
      pager.loadMore();
    }
  }, [zone, safeGrid, pager.items.length, pager.hasMore, pager.loadingMore, pager.error, pager.loadMore]);

  function applyKey(label) {
    if (label === 'SPACE') setQuery((q) => q + ' ');
    else if (label === 'DEL') setQuery((q) => q.slice(0, -1));
    else if (label === 'CLEAR') setQuery('');
    else setQuery((q) => q + label.toLowerCase());
  }

  function handleScroll() {
    const el = scrollerRef.current;
    if (!el || !pager.hasMore || pager.loadingMore || pager.error) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 300) pager.loadMore();
  }

  useRemoteKeys((e, kc) => {
    if (isNavFocused) return;

    // Physical USB / Bluetooth / laptop keyboard typing (leaves Back=8 intact for TV navigation!)
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (kc === 46 && query.length > 0) { // Delete key removes last char
        setQuery((q) => q.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (e.key && e.key.length === 1 && kc !== KEYS.OK) {
        setQuery((q) => q + e.key);
        e.preventDefault();
        return;
      }
    }

    if (zone === 'osk') {
      const row = OSK_ROWS[oskRow];
      if (kc === KEYS.LEFT) setOskCol((c) => Math.max(0, c - 1));
      else if (kc === KEYS.RIGHT) setOskCol((c) => Math.min(row.length - 1, c + 1));
      else if (kc === KEYS.UP) {
        if (oskRow === 0) onFocusNav();
        else {
          const nextR = oskRow - 1;
          setOskRow(nextR);
          setOskCol((c) => Math.min(c, OSK_ROWS[nextR].length - 1));
        }
      } else if (kc === KEYS.DOWN) {
        if (oskRow < OSK_ROWS.length - 1) {
          const nextR = oskRow + 1;
          setOskRow(nextR);
          setOskCol((c) => Math.min(c, OSK_ROWS[nextR].length - 1));
        } else if (pager.items.length > 0) {
          setZone('rail');
          setRailIdx(0);
        }
      } else if (kc === KEYS.OK) {
        applyKey(row[oskCol]);
      } else return;
      e.preventDefault();
      return;
    }

    if (zone === 'rail') {
      if (kc === KEYS.LEFT) setRailIdx((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) {
        const next = Math.min(Math.max(0, pager.items.length - 1), railIdx + 1);
        setRailIdx(next);
        if (pager.hasMore && !pager.loadingMore && next >= pager.items.length - 4) pager.loadMore();
      } else if (kc === KEYS.UP) {
        setZone('osk');
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
      } else if (kc === KEYS.DOWN && pager.items.length > 4) {
        setZone('grid');
        setGridIdx(4);
      } else if (kc === KEYS.OK && pager.items[safeRail]) onOpenDetail(pager.items[safeRail]);
      else return;
      e.preventDefault();
      return;
    }

    // zone === 'grid' (expanded results beyond first rail)
    if (kc === KEYS.LEFT) setGridIdx((i) => Math.max(0, i - 1));
    else if (kc === KEYS.RIGHT) setGridIdx((i) => Math.min(Math.max(0, pager.items.length - 1), i + 1));
    else if (kc === KEYS.DOWN) setGridIdx((i) => Math.min(Math.max(0, pager.items.length - 1), i + GRID_COLS));
    else if (kc === KEYS.UP) {
      if (safeGrid < 8) setZone('rail');
      else setGridIdx(safeGrid - GRID_COLS);
    } else if (kc === KEYS.OK && pager.items[safeGrid]) onOpenDetail(pager.items[safeGrid]);
    else return;
    e.preventDefault();
  });

  const heading = debouncedQuery ? `Results for "${debouncedQuery}"` : 'Trending now';
  const gridOverflowItems = pager.items.slice(4);

  return (
    <div class="search-scroller" ref={scrollerRef} onScroll={handleScroll}>
      <div class="search-top">
        <h1 class="search-heading">Find your next watch</h1>
        <div class="search-input-box glass-surface glass-static">
          <Icon name="search" size={18} />
          <span>
            {query ? (
              <>
                <span>{query}</span>
                <span class="search-caret" />
              </>
            ) : (
              <span class="muted">Type a movie or TV show title...</span>
            )}
          </span>
        </div>
        <OnScreenKeyboard
          isFocused={!isNavFocused && zone === 'osk'}
          rowIdx={oskRow}
          colIdx={oskCol}
          onKey={applyKey}
        />
      </div>

      {pager.items.length === 0 && !pager.loading ? (
        <div class="empty-state">No matches found for "{debouncedQuery}".</div>
      ) : (
        <>
          <MediaRow
            catalog={catalog}
            title={heading}
            items={pager.items}
            focusedCol={safeRail}
            isRowFocused={!isNavFocused && zone === 'rail'}
            progressMap={progressMap}
            loading={pager.loading}
            loadingMore={pager.loadingMore}
            error={pager.error}
            hasMore={pager.hasMore}
            onLoadMore={pager.loadMore}
            onRetry={pager.retry}
            onSelect={onOpenDetail}
            onFocus={(c) => { setZone('rail'); setRailIdx(c); }}
          />

          {gridOverflowItems.length > 0 ? (
            <>
              <div class="section-header-bar">
                <h2 class="row-title">More results</h2>
              </div>
              <div class="card-grid-4" ref={gridRef}>
                {gridOverflowItems.map((item, relIdx) => {
                  const idx = relIdx + 4;
                  return (
                    <MediaCard
                      key={`g-${item.mediaType}:${item.id}`}
                      catalog={catalog}
                      item={item}
                      focused={!isNavFocused && zone === 'grid' && idx === safeGrid}
                      progressEntry={progressMap[item.id]}
                      onSelect={onOpenDetail}
                      onFocus={() => { setZone('grid'); setGridIdx(idx); }}
                    />
                  );
                })}
                {pager.loadingMore ? (
                  <>
                    <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
                  </>
                ) : null}
              </div>
              <div class="grid-footer">
                {pager.loadingMore ? (
                  <>
                    <div class="mini-spinner" />
                    <span>Loading more results...</span>
                  </>
                ) : pager.error ? (
                  <button type="button" class="pill-btn" onClick={pager.retry}>Retry</button>
                ) : !pager.hasMore && pager.items.length > 0 ? (
                  <span>All {pager.totalResults} results loaded</span>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
