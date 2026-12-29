import { useEffect } from 'preact/hooks';
import { MediaRow } from '../components/MediaRow.jsx';
import { usePagedList } from '../state/usePagedList.js';

/**
 * DRY wrapper pairing a paginated fetcher with MediaRow + notifying parent
 * of the current item count/list and retry/loadMore handlers.
 */
export function PagedMediaRow({
  catalog,
  rowDef,
  rowIndex,
  focusedCol,
  isRowFocused,
  progressMap,
  onReportRow,
  onSelect,
  onFocus
}) {
  const pager = usePagedList(
    rowDef.fetcher || null,
    [catalog ? catalog.id : '', rowDef.id],
    rowDef.initialPage || (rowDef.items ? { items: rowDef.items, page: 1, totalPages: 1, totalResults: rowDef.items.length } : null)
  );

  useEffect(() => {
    if (onReportRow) {
      onReportRow(rowIndex, {
        items: pager.items,
        hasMore: pager.hasMore,
        loadingMore: pager.loadingMore,
        error: pager.error,
        loadMore: pager.loadMore,
        retry: pager.retry
      });
    }
  }, [rowIndex, pager.items, pager.hasMore, pager.loadingMore, pager.error, pager.loadMore, pager.retry, onReportRow]);

  return (
    <MediaRow
      catalog={catalog}
      title={rowDef.title}
      items={pager.items}
      focusedCol={focusedCol}
      isRowFocused={isRowFocused}
      progressMap={progressMap}
      loading={pager.loading}
      loadingMore={pager.loadingMore}
      error={pager.error}
      hasMore={pager.hasMore}
      onLoadMore={rowDef.fetcher ? pager.loadMore : null}
      onRetry={pager.retry}
      onSelect={onSelect}
      onFocus={onFocus}
    />
  );
}
