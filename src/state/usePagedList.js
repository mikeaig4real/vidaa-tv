import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

function itemKey(it) {
  return `${it.mediaType || 'item'}:${it.id}`;
}

function dedupeAppend(existing, incoming) {
  const seen = {};
  const out = [];
  existing.forEach((it) => {
    const k = itemKey(it);
    if (!seen[k]) { seen[k] = true; out.push(it); }
  });
  incoming.forEach((it) => {
    const k = itemKey(it);
    if (!seen[k]) { seen[k] = true; out.push(it); }
  });
  return out;
}

/**
 * Shared D-pad + scroll-aware infinite pagination hook.
 * Uses a monotonic generation ID so stale in-flight page responses are discarded.
 */
export function usePagedList(fetcher, deps, initialPageData) {
  const [state, setState] = useState(() => ({
    items: initialPageData ? initialPageData.items : [],
    page: initialPageData ? initialPageData.page : 0,
    totalPages: initialPageData ? initialPageData.totalPages : 1,
    totalResults: initialPageData ? initialPageData.totalResults : 0,
    loading: !initialPageData && !!fetcher,
    loadingMore: false,
    error: null
  }));

  const genRef = useRef(0);
  const busyRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const myGen = genRef.current + 1;
    genRef.current = myGen;
    busyRef.current = false;

    if (!fetcher) {
      setState({
        items: initialPageData ? initialPageData.items : [],
        page: initialPageData ? initialPageData.page : 1,
        totalPages: 1,
        totalResults: initialPageData ? initialPageData.items.length : 0,
        loading: false,
        loadingMore: false,
        error: null
      });
      return undefined;
    }

    if (initialPageData) {
      setState({
        items: initialPageData.items,
        page: initialPageData.page,
        totalPages: initialPageData.totalPages,
        totalResults: initialPageData.totalResults,
        loading: false,
        loadingMore: false,
        error: null
      });
      return undefined;
    }

    setState({ items: [], page: 0, totalPages: 1, totalResults: 0, loading: true, loadingMore: false, error: null });
    busyRef.current = true;
    fetcher({ page: 1 })
      .then((res) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState({
          items: dedupeAppend([], res.items || []),
          page: res.page || 1,
          totalPages: res.totalPages || 1,
          totalResults: res.totalResults || (res.items ? res.items.length : 0),
          loading: false,
          loadingMore: false,
          error: null
        });
      })
      .catch((err) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState({
          items: [],
          page: 0,
          totalPages: 1,
          totalResults: 0,
          loading: false,
          loadingMore: false,
          error: err && err.message ? err.message : 'Failed to load'
        });
      });

    return () => {
      if (genRef.current === myGen) genRef.current += 1;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(() => {
    if (!fetcher || busyRef.current) return;
    const cur = stateRef.current;
    if (cur.loading || cur.page >= cur.totalPages || cur.error) return;
    const myGen = genRef.current;
    const nextPage = cur.page + 1;
    busyRef.current = true;
    setState((prev) => ({ ...prev, loadingMore: true, error: null }));

    fetcher({ page: nextPage })
      .then((res) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState((prev) => ({
          items: dedupeAppend(prev.items, res.items || []),
          page: res.page || nextPage,
          totalPages: res.totalPages || prev.totalPages,
          totalResults: res.totalResults || prev.totalResults,
          loading: false,
          loadingMore: false,
          error: null
        }));
      })
      .catch((err) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState((prev) => ({
          ...prev,
          loadingMore: false,
          error: err && err.message ? err.message : 'Load failed'
        }));
      });
  }, [fetcher]);

  const retry = useCallback(() => {
    if (!fetcher || busyRef.current) return;
    const cur = stateRef.current;
    const targetPage = cur.page > 0 ? cur.page + 1 : 1;
    const myGen = genRef.current;
    busyRef.current = true;
    setState((prev) => ({
      ...prev,
      loading: prev.page === 0,
      loadingMore: prev.page > 0,
      error: null
    }));
    fetcher({ page: targetPage })
      .then((res) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState((prev) => ({
          items: dedupeAppend(prev.items, res.items || []),
          page: res.page || targetPage,
          totalPages: res.totalPages || prev.totalPages,
          totalResults: res.totalResults || prev.totalResults,
          loading: false,
          loadingMore: false,
          error: null
        }));
      })
      .catch((err) => {
        if (genRef.current !== myGen) return;
        busyRef.current = false;
        setState((prev) => ({
          ...prev,
          loading: false,
          loadingMore: false,
          error: err && err.message ? err.message : 'Retry failed'
        }));
      });
  }, [fetcher]);

  return {
    ...state,
    hasMore: state.page < state.totalPages,
    loadMore,
    retry
  };
}
