/**
 * Jellyfin REST adapter — lists Movies/Shows and builds Direct Play + HLS Transcode sources.
 * Never logs or commits API keys.
 */
import { buildSourcesForItem } from './sources.js';

export function fetchLocalMediaList(baseUrl) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  return fetch(`${base}/api/media`).then((res) => {
    if (!res.ok) throw new Error(`Local media HTTP ${res.status}`);
    return res.json();
  }).then((json) => (json && Array.isArray(json.items) ? json.items : []));
}

export function createJellyfinCatalog(cfg, sourceCtx) {
  const base = (cfg.url || '').replace(/\/+$/, '');
  const apiKey = (cfg.apiKey || '').trim();
  const userId = (cfg.userId || '').trim();
  let cachedItems = [];
  let cachedRows = [];

  function headers() {
    const h = { Accept: 'application/json' };
    if (apiKey) h['X-Emby-Token'] = apiKey;
    return h;
  }

  function imgUrl(itemId, type, maxWidth) {
    const auth = apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : '';
    return `${base}/Items/${encodeURIComponent(itemId)}/Images/${type}?maxWidth=${maxWidth}&quality=85${auth}`;
  }

  function normalize(raw) {
    const isShow = raw.Type === 'Series';
    const runtimeSec = raw.RunTimeTicks ? Math.floor(raw.RunTimeTicks / 10000000) : 0;
    const item = {
      id: `jf-${raw.Id}`,
      mediaType: isShow ? 'show' : 'movie',
      title: raw.Name || 'Untitled',
      year: raw.ProductionYear || 0,
      ratingPct: raw.CommunityRating ? Math.round(raw.CommunityRating * 10) : 0,
      genres: Array.isArray(raw.Genres) && raw.Genres.length > 0 ? raw.Genres : ['Library'],
      language: 'EN',
      synopsis: raw.Overview || 'From your Jellyfin library.',
      cardImage: raw.BackdropImageTags && raw.BackdropImageTags.length > 0
        ? imgUrl(raw.Id, 'Backdrop', 780)
        : imgUrl(raw.Id, 'Primary', 780),
      heroImage: raw.BackdropImageTags && raw.BackdropImageTags.length > 0
        ? imgUrl(raw.Id, 'Backdrop', 1280)
        : imgUrl(raw.Id, 'Primary', 1280),
      durationSec: runtimeSec,
      sources: isShow
        ? []
        : buildSourcesForItem(
            { title: raw.Name || 'Untitled' },
            {
              ...(sourceCtx || {}),
              preferredBackend: 'jellyfin',
              jellyfinUrl: base,
              jellyfinApiKey: apiKey,
              jellyfinItemId: raw.Id
            }
          )
    };
    return item;
  }

  return {
    id: 'jellyfin',
    label: 'Jellyfin Library',
    isAsync: true,
    load() {
      const prefix = userId ? `/Users/${encodeURIComponent(userId)}` : '';
      const q = `${base}${prefix}/Items?IncludeItemTypes=Movie,Series&Recursive=true&Fields=Overview,Genres,ProductionYear,CommunityRating,BackdropImageTags&Limit=40&SortBy=DateCreated&SortOrder=Descending`;
      return fetch(q, { headers: headers() }).then((res) => {
        if (!res.ok) throw new Error(`Jellyfin HTTP ${res.status}`);
        return res.json();
      }).then((json) => {
        const all = (json.Items || []).map(normalize);
        cachedItems = all;
        const movies = all.filter((i) => i.mediaType === 'movie');
        const shows = all.filter((i) => i.mediaType === 'show');
        cachedRows = [
          { id: 'jf-recent', title: 'Recently added on Jellyfin', items: all.slice(0, 12) },
          movies.length > 0 ? { id: 'jf-movies', title: 'Jellyfin movies', items: movies } : null,
          shows.length > 0 ? { id: 'jf-shows', title: 'Jellyfin shows', items: shows } : null
        ].filter(Boolean);
        return all;
      });
    },
    getAllItems() {
      return cachedItems;
    },
    getHomeRows() {
      return cachedRows;
    },
    getById(id) {
      return cachedItems.find((i) => i.id === id) || null;
    },
    getGenres() {
      const set = new Set();
      cachedItems.forEach((i) => i.genres.forEach((g) => set.add(g)));
      return ['All', ...Array.from(set).sort()];
    }
  };
}
