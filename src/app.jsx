import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TopNav, TOP_NAV_COUNT, TOP_NAV_TAB_IDS } from './components/TopNav.jsx';
import { LegendBar } from './components/LegendBar.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { HomeView } from './views/HomeView.jsx';
import { BrowseView } from './views/BrowseView.jsx';
import { MyListView } from './views/MyListView.jsx';
import { SearchView } from './views/SearchView.jsx';
import { DetailView } from './views/DetailView.jsx';
import { PlayerView } from './views/PlayerView.jsx';
import { SettingsView } from './views/SettingsView.jsx';
import { createCatalog, getCatalog } from './services/catalog/index.js';
import { fetchLocalMediaList } from './services/player/jellyfin.js';
import { consumeSetupHash } from './services/configBridge.js';
import { connectRemoteBridge, getOrCreateRemoteCode } from './services/remoteBridge.js';
import { useLibrary } from './state/useLibrary.js';
import { useSettings } from './state/useSettings.js';
import { useRouter } from './state/useRouter.js';
import { KEYS, isBackKey } from './tv/keys.js';
import { isDomFullscreenUseful, toggleFullscreen } from './tv/fullscreen.js';
import { useRemoteKeys } from './tv/useRemoteKeys.js';

export function App() {
  const { myListIds, progressMap, toggleMyList, saveProgress, removeProgress, clearLibrary } = useLibrary();
  const { settings, updateSetting, resetSettings } = useSettings();
  const router = useRouter();
  const domFsUseful = useMemo(() => isDomFullscreenUseful(), []);

  const [localEntries, setLocalEntries] = useState([]);
  const [catalog, setCatalog] = useState(() => getCatalog());
  const [catalogVersion, setCatalogVersion] = useState(0);

  const [isNavFocused, setIsNavFocused] = useState(false);
  const [navIndex, setNavIndex] = useState(1); // Default highlight slot: 'Home'
  const [heroItem, setHeroItem] = useState(() => getCatalog().getAllItems()[0] || null);
  const [appToast, setAppToast] = useState('');
  const [remoteCode] = useState(() => getOrCreateRemoteCode());
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [remoteQuery, setRemoteQuery] = useState(null);
  const toastTimerRef = useRef(null);

  const notify = useCallback((msg) => {
    setAppToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setAppToast(''), 2400);
  }, []);

  // Consume one-time #setup=<base64url-json> hash fragment on mount (works on GitHub/Cloudflare Pages)
  useEffect(() => {
    const patch = consumeSetupHash();
    if (patch) {
      updateSetting(patch);
      notify('Settings imported from setup link');
    }
  }, [updateSetting, notify]);

  // Live SSE phone/laptop remote bridge (typing, D-pad, media keys, tab jumps)
  useEffect(() => {
    const base = settings.localBaseUrl || '';
    const conn = connectRemoteBridge(base, remoteCode, {
      onStatus: setRemoteConnected,
      onTab: (tab) => handleSelectTab(tab),
      onSettings: (patch) => {
        updateSetting(patch);
        notify('Settings updated from remote');
      },
      onText: (value, mode) => {
        setRemoteQuery({ value, mode, seq: Date.now() });
        router.selectTab('search');
      }
    });
    return () => conn.close();
  }, [settings.localBaseUrl, remoteCode]);

  // Probe local server.mjs media/ folder once (silently ignored on static CDN hosts)
  useEffect(() => {
    const base = settings.localBaseUrl || '';
    fetchLocalMediaList(base)
      .then((items) => setLocalEntries(items))
      .catch(() => setLocalEntries([]));
  }, [settings.localBaseUrl]);

  // Swap catalog cleanly when Settings change (Jellyfin / TMDB / Offline Demo)
  useEffect(() => {
    let cancelled = false;
    const sourceCtx = {
      preferredBackend: settings.preferredBackend,
      localBaseUrl: settings.localBaseUrl || '',
      localEntries
    };
    const nextCat = createCatalog(settings, sourceCtx);
    if (nextCat.isAsync && typeof nextCat.load === 'function') {
      nextCat.load()
        .then((items) => {
          if (cancelled) return;
          setCatalog(nextCat);
          setCatalogVersion((v) => v + 1);
          if (items && items[0]) setHeroItem(items[0]);
          notify(`Loaded ${nextCat.label}`);
        })
        .catch((err) => {
          if (cancelled) return;
          setCatalog(getCatalog());
          notify(`${nextCat.label} failed (${err && err.message ? err.message : 'offline'})`);
        });
    } else {
      setCatalog(nextCat);
      setCatalogVersion((v) => v + 1);
      const all = nextCat.getAllItems();
      if (all && all[0]) setHeroItem(all[0]);
    }
    return () => { cancelled = true; };
  }, [
    settings.catalogMode,
    settings.preferredBackend,
    settings.tmdbKey,
    settings.localBaseUrl,
    settings.jellyfinUrl,
    settings.jellyfinApiKey,
    settings.jellyfinUserId,
    localEntries,
    notify
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleToggleMyList = useCallback((itemId) => {
    const inList = myListIds.indexOf(itemId) >= 0;
    toggleMyList(itemId);
    notify(inList ? 'Removed from My List' : 'Added to My List');
  }, [myListIds, toggleMyList, notify]);

  const handlePlayFresh = useCallback((item) => {
    removeProgress(item.id);
    router.startPlayback(item);
  }, [removeProgress, router]);

  const handleClearLibrary = useCallback(() => {
    clearLibrary();
    notify('Local library cleared');
  }, [clearLibrary, notify]);

  const handleResetSettings = useCallback(() => {
    resetSettings();
    notify('Settings reset to defaults');
  }, [resetSettings, notify]);

  const handleSelectTab = useCallback((tab) => {
    router.selectTab(tab);
    setIsNavFocused(false);
    const idx = TOP_NAV_TAB_IDS.indexOf(tab);
    if (idx >= 0) setNavIndex(idx + 1);
  }, [router]);

  const handleRightNavAction = useCallback(() => {
    if (domFsUseful) {
      toggleFullscreen(document.documentElement, null);
    } else {
      notify('VIDAA TV Mode (1080p edge-to-edge)');
    }
  }, [domFsUseful, notify]);

  useRemoteKeys((e, kc) => {
    // Player manages its own keys (OSD, DrawerPanel, Leave modal)
    if (router.playingItem) return;

    // Global color & TV shortcuts
    if (kc === KEYS.RED && domFsUseful) { toggleFullscreen(document.documentElement, null); e.preventDefault(); return; }
    if (kc === KEYS.GREEN) { handleSelectTab('search'); e.preventDefault(); return; }
    if (kc === KEYS.BLUE) { handleSelectTab('mylist'); e.preventDefault(); return; }
    if (kc === KEYS.CH_LIST) { handleSelectTab('movies'); e.preventDefault(); return; }

    // TopNav keyboard control
    if (isNavFocused) {
      if (kc === KEYS.LEFT) setNavIndex((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) setNavIndex((i) => Math.min(TOP_NAV_COUNT - 1, i + 1));
      else if (kc === KEYS.DOWN) setIsNavFocused(false);
      else if (kc === KEYS.OK) {
        if (navIndex === 0) handleSelectTab('home');
        else if (navIndex === TOP_NAV_COUNT - 1) handleRightNavAction();
        else handleSelectTab(TOP_NAV_TAB_IDS[navIndex - 1]);
      } else if (isBackKey(kc) && router.activeTab !== 'home') {
        handleSelectTab('home');
      } else return;
      e.preventDefault();
      return;
    }

    // In-app Back stack (keeps app open on 50A7H — Back = keyCode 8)
    if (isBackKey(kc) && !router.detailItem) {
      if (router.activeTab !== 'home') {
        handleSelectTab('home');
        e.preventDefault();
      }
    }
  });

  if (router.playingItem) {
    return (
      <ErrorBoundary>
        <div class="tv-shell">
          <PlayerView
            item={router.playingItem}
            settings={settings}
            savedEntry={progressMap[router.playingItem.id] || null}
            autoplayNext={settings.autoplayNext}
            onToggleAutoplay={() => updateSetting({ autoplayNext: !settings.autoplayNext })}
            onSaveProgress={saveProgress}
            onExit={router.stopPlayback}
          />
        </div>
      </ErrorBoundary>
    );
  }

  const bgItem = router.detailItem || heroItem;
  const isSearchTab = router.activeTab === 'search' && !router.detailItem;
  const showHeroBg = !!(bgItem && bgItem.heroImage && (
    router.detailItem ||
    router.activeTab === 'home' ||
    router.activeTab === 'movies' ||
    router.activeTab === 'shows' ||
    isSearchTab
  ));

  return (
    <ErrorBoundary>
      <div class="tv-shell">
        {showHeroBg ? (
          <>
            <div
              class={`hero-bg${isSearchTab ? ' hero-bg--dim' : ''}`}
              style={{ backgroundImage: `url("${bgItem.heroImage}")` }}
            />
            <div class={isSearchTab ? 'hero-scrim--search' : 'hero-scrim'} />
          </>
        ) : null}

        <TopNav
          activeTab={router.activeTab}
          isNavFocused={isNavFocused}
          navIndex={navIndex}
          domFsUseful={domFsUseful}
          onSelectTab={handleSelectTab}
          onRightAction={handleRightNavAction}
        />

        <main class="stage">
          {router.detailItem ? (
            <DetailView
              key={`${router.detailItem.id}-${router.detailDepth}`}
              catalog={catalog}
              item={router.detailItem}
              inMyList={myListIds.indexOf(router.detailItem.id) >= 0}
              progressEntry={progressMap[router.detailItem.id] || null}
              progressMap={progressMap}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onPlay={router.startPlayback}
              onPlayFresh={handlePlayFresh}
              onToggleMyList={handleToggleMyList}
              onSelectRelated={router.openDetail}
              onBack={router.closeDetail}
            />
          ) : router.activeTab === 'home' ? (
            <HomeView
              key={`home-${catalogVersion}`}
              catalog={catalog}
              progressMap={progressMap}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onOpenDetail={router.openDetail}
              onToggleMyList={handleToggleMyList}
              onHeroChange={setHeroItem}
            />
          ) : router.activeTab === 'movies' || router.activeTab === 'shows' ? (
            <BrowseView
              key={`${router.activeTab}-${catalogVersion}`}
              catalog={catalog}
              mediaType={router.activeTab === 'shows' ? 'show' : 'movie'}
              progressMap={progressMap}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onOpenDetail={router.openDetail}
              onToggleMyList={handleToggleMyList}
              onHeroChange={setHeroItem}
            />
          ) : router.activeTab === 'mylist' ? (
            <MyListView
              catalog={catalog}
              myListIds={myListIds}
              progressMap={progressMap}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onOpenDetail={router.openDetail}
              onToggleMyList={handleToggleMyList}
              onBrowseMovies={() => handleSelectTab('movies')}
              onHeroChange={setHeroItem}
            />
          ) : router.activeTab === 'search' ? (
            <SearchView
              catalog={catalog}
              progressMap={progressMap}
              remoteQuery={remoteQuery}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onOpenDetail={router.openDetail}
              onHeroChange={setHeroItem}
            />
          ) : (
            <SettingsView
              settings={settings}
              activeCatalogLabel={catalog.label || 'Demo'}
              localCount={localEntries.length}
              remoteCode={remoteCode}
              remoteConnected={remoteConnected}
              isNavFocused={isNavFocused}
              onFocusNav={() => setIsNavFocused(true)}
              onUpdateSetting={updateSetting}
              onResetSettings={handleResetSettings}
              onClearLibrary={handleClearLibrary}
              onNotify={notify}
            />
          )}
        </main>

        {appToast ? <div class="app-toast">{appToast}</div> : null}

        <LegendBar />
      </div>
    </ErrorBoundary>
  );
}
