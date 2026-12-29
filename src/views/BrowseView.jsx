import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Hero } from '../components/Hero.jsx';
import { Icon } from '../components/Icon.jsx';
import { MediaCard, SkeletonCard } from '../components/MediaCard.jsx';
import { PagedMediaRow } from '../components/PagedMediaRow.jsx';
import { usePagedList } from '../state/usePagedList.js';
import { KEYS } from '../tv/keys.js';
import { clampIndex } from '../tv/focus.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const GRID_COLS = 4;
const ROW_TOP_SAFE = 86;

/**
 * Atlantic /tv parity for Movies & TV Shows tabs:
 *  - Full-bleed Hero behind frosted TopNav
 *  - Curated horizontal paginated rails
 *  - Uniform 4-column Explore All infinite grid + compact [Genre v] [Sort v] pills
 */
export function BrowseView({
  catalog,
  mediaType,
  progressMap,
  isNavFocused,
  onFocusNav,
  onOpenDetail,
  onToggleMyList,
  onHeroChange
}) {
  const rowDefs = useMemo(() => {
    if (typeof catalog.getBrowseRows === 'function') {
      return catalog.getBrowseRows(mediaType);
    }
    const items = catalog.getAllItems().filter((i) => i.mediaType === mediaType);
    return [{
      id: `browse-${mediaType}`,
      title: mediaType === 'show' ? 'Popular shows' : 'Popular movies',
      items
    }];
  }, [catalog, mediaType]);

  const genreOptions = useMemo(() => {
    if (typeof catalog.getGenreOptions === 'function') return catalog.getGenreOptions(mediaType);
    return catalog.getGenres().map((g) => ({ id: g === 'All' ? '' : g, name: g }));
  }, [catalog, mediaType]);

  const [genreIdx, setGenreIdx] = useState(0);
  const [sort, setSort] = useState('popular');
  const activeGenre = genreOptions[genreIdx] || { id: '', name: 'All' };

  // Reset filters when switching Movies <-> TV Shows
  useEffect(() => {
    setGenreIdx(0);
    setSort('popular');
    setZone('rails');
    setRowIdx(0);
    setColIdx(0);
    setGridIdx(0);
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
  }, [mediaType]);

  const discoverFetcher = useMemo(() => {
    if (typeof catalog.discoverMovies === 'function' && mediaType === 'movie') {
      return (opts) => catalog.discoverMovies({ page: opts.page, genreId: activeGenre.id, sort });
    }
    if (typeof catalog.discoverShows === 'function' && mediaType === 'show') {
      return (opts) => catalog.discoverShows({ page: opts.page, genreId: activeGenre.id, sort });
    }
    return null;
  }, [catalog, mediaType, activeGenre.id, sort]);

  const fallbackGrid = useMemo(() => {
    let list = catalog.getAllItems().filter((i) => i.mediaType === mediaType);
    if (activeGenre.name !== 'All') list = list.filter((i) => i.genres.indexOf(activeGenre.name) >= 0);
    list = list.slice().sort((a, b) => (sort === 'popular' ? b.ratingPct - a.ratingPct : b.year - a.year));
    return { items: list, page: 1, totalPages: 1, totalResults: list.length };
  }, [catalog, mediaType, activeGenre.name, sort]);

  const explorePager = usePagedList(
    discoverFetcher,
    [catalog.id, mediaType, activeGenre.id, sort],
    discoverFetcher ? null : fallbackGrid
  );

  // Focus zones: 'rails' | 'filters' | 'grid'
  const [zone, setZone] = useState('rails');
  const [rowIdx, setRowIdx] = useState(0);
  const [colIdx, setColIdx] = useState(0);
  const [filterIdx, setFilterIdx] = useState(0); // 0=Genre, 1=Sort
  const [gridIdx, setGridIdx] = useState(0);

  const rowStatesRef = useRef({});
  const [, bump] = useState(0);
  const scrollerRef = useRef(null);
  const rowsWrapRef = useRef(null);
  const filterHeaderRef = useRef(null);
  const gridRef = useRef(null);

  const handleReportRow = useCallback((idx, state) => {
    rowStatesRef.current[idx] = state;
    if (idx === 0) bump((n) => n + 1);
  }, []);

  const safeRow = clampIndex(rowIdx, rowDefs.length);
  const curRowState = rowStatesRef.current[safeRow];
  const curRowItems = (curRowState && curRowState.items) || (rowDefs[safeRow] && rowDefs[safeRow].items) || [];
  const safeCol = clampIndex(colIdx, Math.max(1, curRowItems.length));
  const safeGrid = clampIndex(gridIdx, Math.max(1, explorePager.items.length));

  const firstRailItem = (rowStatesRef.current[0] && rowStatesRef.current[0].items && rowStatesRef.current[0].items[0]) ||
    (rowDefs[0] && rowDefs[0].items && rowDefs[0].items[0]) ||
    explorePager.items[0] || null;

  const activeItem = zone === 'grid'
    ? (explorePager.items[safeGrid] || firstRailItem)
    : (curRowItems[safeCol] || firstRailItem);

  useEffect(() => {
    if (activeItem && onHeroChange) onHeroChange(activeItem);
  }, [activeItem, onHeroChange]);

  // Deterministic scrolling across Hero, Rails, Filters, and 4-column Grid
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (zone === 'rails') {
      if (safeRow === 0) {
        scroller.scrollTop = 0;
        return;
      }
      const rowEl = rowsWrapRef.current ? rowsWrapRef.current.children[safeRow] : null;
      if (rowEl) scroller.scrollTop = Math.min(maxScroll, Math.max(0, rowEl.offsetTop - ROW_TOP_SAFE));
      return;
    }
    if (zone === 'filters' && filterHeaderRef.current) {
      scroller.scrollTop = Math.min(maxScroll, Math.max(0, filterHeaderRef.current.offsetTop - ROW_TOP_SAFE));
      return;
    }
    if (zone === 'grid' && gridRef.current) {
      const cardEl = gridRef.current.children[safeGrid];
      if (cardEl) {
        const cardTop = cardEl.offsetTop + gridRef.current.offsetTop;
        const cardBottom = cardTop + cardEl.offsetHeight;
        const viewTop = scroller.scrollTop + 92;
        const viewBottom = scroller.scrollTop + scroller.clientHeight - 78;
        if (cardTop < viewTop) scroller.scrollTop = Math.max(0, cardTop - 98);
        else if (cardBottom > viewBottom) scroller.scrollTop = Math.min(maxScroll, cardBottom - scroller.clientHeight + 92);
      }
      // D-pad trigger: load next page when entering last 2 rows of 4-col grid
      const totalRows = Math.ceil(explorePager.items.length / GRID_COLS);
      const curGridRow = Math.floor(safeGrid / GRID_COLS);
      if (explorePager.hasMore && !explorePager.loadingMore && !explorePager.error && curGridRow >= totalRows - 2) {
        explorePager.loadMore();
      }
    }
  }, [zone, safeRow, safeGrid, explorePager.items.length, explorePager.hasMore, explorePager.loadingMore, explorePager.error, explorePager.loadMore]);

  function handleContainerScroll() {
    const el = scrollerRef.current;
    if (!el || !explorePager.hasMore || explorePager.loadingMore || explorePager.error) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 320) {
      explorePager.loadMore();
    }
  }

  useRemoteKeys((e, kc) => {
    if (isNavFocused) return;

    if (zone === 'rails') {
      if (kc === KEYS.LEFT) setColIdx((c) => Math.max(0, c - 1));
      else if (kc === KEYS.RIGHT) {
        const next = Math.min(Math.max(0, curRowItems.length - 1), colIdx + 1);
        setColIdx(next);
        if (curRowState && curRowState.hasMore && !curRowState.loadingMore && next >= curRowItems.length - 4 && curRowState.loadMore) {
          curRowState.loadMore();
        }
      } else if (kc === KEYS.DOWN) {
        if (safeRow < rowDefs.length - 1) {
          setRowIdx(safeRow + 1);
          setColIdx(0);
        } else {
          setZone('filters');
          setFilterIdx(0);
        }
      } else if (kc === KEYS.UP) {
        if (safeRow === 0) {
          const scroller = scrollerRef.current;
          if (scroller && scroller.scrollTop > 2) scroller.scrollTop = 0;
          else onFocusNav();
        } else {
          setRowIdx(safeRow - 1);
          setColIdx(0);
        }
      } else if (kc === KEYS.OK && activeItem) onOpenDetail(activeItem);
      else if (kc === KEYS.YELLOW && activeItem) onToggleMyList(activeItem.id);
      else return;
      e.preventDefault();
      return;
    }

    if (zone === 'filters') {
      if (kc === KEYS.LEFT) setFilterIdx((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) setFilterIdx((i) => Math.min(1, i + 1));
      else if (kc === KEYS.UP) {
        setZone('rails');
        setRowIdx(rowDefs.length - 1);
        setColIdx(0);
      } else if (kc === KEYS.DOWN && explorePager.items.length > 0) {
        setZone('grid');
        setGridIdx(0);
      } else if (kc === KEYS.OK) {
        if (filterIdx === 0) setGenreIdx((g) => (g + 1) % genreOptions.length);
        else setSort((s) => (s === 'popular' ? 'newest' : 'popular'));
        setGridIdx(0);
      } else return;
      e.preventDefault();
      return;
    }

    // zone === 'grid'
    if (kc === KEYS.LEFT) setGridIdx((i) => Math.max(0, i - 1));
    else if (kc === KEYS.RIGHT) setGridIdx((i) => Math.min(Math.max(0, explorePager.items.length - 1), i + 1));
    else if (kc === KEYS.DOWN) setGridIdx((i) => Math.min(Math.max(0, explorePager.items.length - 1), i + GRID_COLS));
    else if (kc === KEYS.UP) {
      if (safeGrid < GRID_COLS) setZone('filters');
      else setGridIdx(safeGrid - GRID_COLS);
    } else if (kc === KEYS.OK && explorePager.items[safeGrid]) onOpenDetail(explorePager.items[safeGrid]);
    else if (kc === KEYS.YELLOW && explorePager.items[safeGrid]) onToggleMyList(explorePager.items[safeGrid].id);
    else return;
    e.preventDefault();
  });

  const exploreTitle = mediaType === 'show' ? 'Explore all shows' : 'Explore all movies';

  return (
    <div class="home-scroller" ref={scrollerRef} onScroll={handleContainerScroll}>
      <Hero catalog={catalog} item={activeItem} />

      <div ref={rowsWrapRef}>
        {rowDefs.map((rowDef, idx) => (
          <PagedMediaRow
            key={`${mediaType}-${rowDef.id}`}
            catalog={catalog}
            rowDef={rowDef}
            rowIndex={idx}
            focusedCol={safeCol}
            isRowFocused={!isNavFocused && zone === 'rails' && idx === safeRow}
            progressMap={progressMap}
            onReportRow={handleReportRow}
            onSelect={onOpenDetail}
            onFocus={(c) => {
              setZone('rails');
              setRowIdx(idx);
              setColIdx(c);
            }}
          />
        ))}
      </div>

      <div class="section-header-bar" ref={filterHeaderRef}>
        <h2 class="row-title">{exploreTitle}</h2>
        <div class="filter-pills-row">
          <button
            type="button"
            class={`filter-pill glass-surface glass-static${!isNavFocused && zone === 'filters' && filterIdx === 0 ? ' is-focused' : ''}`}
            onClick={() => { setGenreIdx((g) => (g + 1) % genreOptions.length); setGridIdx(0); }}
          >
            <span>Genre: {activeGenre.name}</span>
            <Icon name="chevDown" size={14} />
          </button>
          <button
            type="button"
            class={`filter-pill glass-surface glass-static${!isNavFocused && zone === 'filters' && filterIdx === 1 ? ' is-focused' : ''}`}
            onClick={() => { setSort((s) => (s === 'popular' ? 'newest' : 'popular')); setGridIdx(0); }}
          >
            <span>{sort === 'popular' ? 'Most Popular' : 'Newest First'}</span>
            <Icon name="chevDown" size={14} />
          </button>
        </div>
      </div>

      <div class="card-grid-4" ref={gridRef}>
        {explorePager.loading && explorePager.items.length === 0 ? (
          <>
            <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
            <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
          </>
        ) : (
          explorePager.items.map((item, idx) => (
            <MediaCard
              key={`${item.mediaType}:${item.id}`}
              catalog={catalog}
              item={item}
              focused={!isNavFocused && zone === 'grid' && idx === safeGrid}
              progressEntry={progressMap[item.id]}
              onSelect={onOpenDetail}
              onFocus={() => { setZone('grid'); setGridIdx(idx); }}
            />
          ))
        )}
      </div>

      <div class="grid-footer">
        {explorePager.loadingMore ? (
          <>
            <div class="mini-spinner" />
            <span>Loading more titles...</span>
          </>
        ) : explorePager.error ? (
          <button type="button" class="pill-btn" onClick={explorePager.retry}>
            Retry loading more
          </button>
        ) : !explorePager.hasMore && explorePager.items.length > 0 ? (
          <span>All {explorePager.totalResults} titles loaded</span>
        ) : null}
      </div>
    </div>
  );
}
