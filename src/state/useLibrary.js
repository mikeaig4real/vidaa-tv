import { useState, useCallback } from 'preact/hooks';
import { readStore, writeStore, clearAllStore } from '../services/storage.js';
import { makeProgressEntry, shouldSaveProgress } from '../services/player/progress.js';

const LIST_KEY = 'my_list';
const PROG_KEY = 'continue_watching';

export function useLibrary() {
  const [myListIds, setMyListIds] = useState(() => readStore(LIST_KEY, []));
  const [progressMap, setProgressMap] = useState(() => readStore(PROG_KEY, {}));

  const toggleMyList = useCallback((itemId) => {
    let added = false;
    setMyListIds((prev) => {
      const exists = prev.indexOf(itemId) >= 0;
      added = !exists;
      const next = exists ? prev.filter((id) => id !== itemId) : [itemId, ...prev];
      writeStore(LIST_KEY, next);
      return next;
    });
    return added;
  }, []);

  const saveProgress = useCallback((itemId, positionSec, durationSec) => {
    setProgressMap((prev) => {
      const next = { ...prev };
      if (shouldSaveProgress(positionSec, durationSec)) {
        next[itemId] = makeProgressEntry(itemId, positionSec, durationSec);
      } else if (durationSec > 0 && positionSec / durationSec >= 0.94) {
        delete next[itemId];
      }
      writeStore(PROG_KEY, next);
      return next;
    });
  }, []);

  const removeProgress = useCallback((itemId) => {
    setProgressMap((prev) => {
      if (!prev[itemId]) return prev;
      const next = { ...prev };
      delete next[itemId];
      writeStore(PROG_KEY, next);
      return next;
    });
  }, []);

  const clearLibrary = useCallback(() => {
    clearAllStore();
    setMyListIds([]);
    setProgressMap({});
  }, []);

  return { myListIds, progressMap, toggleMyList, saveProgress, removeProgress, clearLibrary };
}
