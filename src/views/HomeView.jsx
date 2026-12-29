import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Hero } from '../components/Hero.jsx';
import { PagedMediaRow } from '../components/PagedMediaRow.jsx';
import { KEYS } from '../tv/keys.js';
import { clampIndex } from '../tv/focus.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const ROW_TOP_SAFE = 86;

export function HomeView({
  catalog,
  progressMap,
  isNavFocused,
  onFocusNav,
  onOpenDetail,
  onToggleMyList,
  onHeroChange
}) {
  const rowDefs = useMemo(() => {
    const base = catalog.getHomeRows();
    const cwEntries = Object.values(progressMap || {}).sort((a, b) => b.updatedAt - a.updatedAt);
    const cwItems = cwEntries.map((e) => catalog.getById(e.itemId)).filter(Boolean);
    if (cwItems.length > 0) {
      return [{ id: 'continue', title: 'Continue watching', items: cwItems }, ...base];
    }
    return base;
  }, [catalog, progressMap]);

  const rowStatesRef = useRef({});
  const [, bump] = useState(0);

  const handleReportRow = useCallback((idx, state) => {
    rowStatesRef.current[idx] = state;
    if (idx === 0) bump((n) => n + 1);
  }, []);

  const [rowIdx, setRowIdx] = useState(0);
  const [colIdx, setColIdx] = useState(0);
  const scrollerRef = useRef(null);
  const rowsWrapRef = useRef(null);

  const safeRow = clampIndex(rowIdx, rowDefs.length);
  const curState = rowStatesRef.current[safeRow];
  const curItems = (curState && curState.items) || (rowDefs[safeRow] && rowDefs[safeRow].items) || [];
  const safeCol = clampIndex(colIdx, Math.max(1, curItems.length));
  const fallbackFirst = (rowStatesRef.current[0] && rowStatesRef.current[0].items && rowStatesRef.current[0].items[0]) ||
    (rowDefs[0] && rowDefs[0].items && rowDefs[0].items[0]) || null;
  const activeItem = curItems[safeCol] || fallbackFirst;

  useEffect(() => {
    if (activeItem && onHeroChange) onHeroChange(activeItem);
  }, [activeItem, onHeroChange]);

  // Deterministic row-index scrollTop (Row 0 always resets to 0 cleanly)
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (safeRow === 0) {
      scroller.scrollTop = 0;
      return;
    }
    const rowEl = rowsWrapRef.current ? rowsWrapRef.current.children[safeRow] : null;
    if (!rowEl) return;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = Math.min(maxScroll, Math.max(0, rowEl.offsetTop - ROW_TOP_SAFE));
  }, [safeRow, rowDefs.length]);

  useRemoteKeys((e, kc) => {
    if (isNavFocused) return;
    if (kc === KEYS.LEFT) {
      setColIdx((c) => Math.max(0, c - 1));
      e.preventDefault();
    } else if (kc === KEYS.RIGHT) {
      const next = Math.min(Math.max(0, curItems.length - 1), colIdx + 1);
      setColIdx(next);
      if (curState && curState.hasMore && !curState.loadingMore && next >= curItems.length - 4 && curState.loadMore) {
        curState.loadMore();
      }
      e.preventDefault();
    } else if (kc === KEYS.DOWN) {
      if (safeRow < rowDefs.length - 1) {
        setRowIdx(safeRow + 1);
        setColIdx(0);
      }
      e.preventDefault();
    } else if (kc === KEYS.UP) {
      if (safeRow === 0) {
        const scroller = scrollerRef.current;
        if (scroller && scroller.scrollTop > 2) scroller.scrollTop = 0;
        else onFocusNav();
      } else {
        setRowIdx(safeRow - 1);
        setColIdx(0);
      }
      e.preventDefault();
    } else if (kc === KEYS.OK && activeItem) {
      onOpenDetail(activeItem);
      e.preventDefault();
    } else if (kc === KEYS.YELLOW && activeItem) {
      onToggleMyList(activeItem.id);
      e.preventDefault();
    }
  });

  return (
    <div class="home-scroller" ref={scrollerRef}>
      <Hero catalog={catalog} item={activeItem} />
      <div ref={rowsWrapRef}>
        {rowDefs.map((rowDef, idx) => (
          <PagedMediaRow
            key={rowDef.id}
            catalog={catalog}
            rowDef={rowDef}
            rowIndex={idx}
            focusedCol={safeCol}
            isRowFocused={!isNavFocused && idx === safeRow}
            progressMap={progressMap}
            onReportRow={handleReportRow}
            onSelect={onOpenDetail}
            onFocus={(c) => {
              setRowIdx(idx);
              setColIdx(c);
            }}
          />
        ))}
      </div>
    </div>
  );
}
