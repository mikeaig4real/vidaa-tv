import { useState, useCallback } from 'preact/hooks';

export const TABS = ['home', 'movies', 'shows', 'mylist', 'search', 'settings'];

export function useRouter() {
  const [activeTab, setActiveTab] = useState('home');
  const [detailStack, setDetailStack] = useState([]);
  const [playingItem, setPlayingItem] = useState(null);

  const detailItem = detailStack.length > 0 ? detailStack[detailStack.length - 1] : null;

  const openDetail = useCallback((item) => {
    if (!item) return;
    setDetailStack((prev) => [...prev, item]);
  }, []);

  const closeDetail = useCallback(() => {
    setDetailStack((prev) => (prev.length > 0 ? prev.slice(0, prev.length - 1) : prev));
  }, []);

  const startPlayback = useCallback((item) => {
    setPlayingItem(item);
  }, []);

  const stopPlayback = useCallback(() => {
    setPlayingItem(null);
  }, []);

  const selectTab = useCallback((tab) => {
    setDetailStack([]);
    setPlayingItem(null);
    setActiveTab(tab);
  }, []);

  return {
    activeTab,
    detailItem,
    detailDepth: detailStack.length,
    playingItem,
    openDetail,
    closeDetail,
    startPlayback,
    stopPlayback,
    selectTab
  };
}
