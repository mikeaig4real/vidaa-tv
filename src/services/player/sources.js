/**
 * Unified PlaybackSource registry supporting seamless switching between:
 *  1. Local media/ folder served by server.mjs (HTTP Range 206 streaming)
 *  2. Jellyfin server (Direct Play & HLS Transcode variants)
 *  3. Built-in open demo streams (Open HLS Mux + Direct MP4 fallback)
 */
const DEMO_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const DEMO_MP4 = 'https://vjs.zencdn.net/v/oceans.mp4';

export function buildJellyfinSources(cfg) {
  if (!cfg || !cfg.url || !cfg.itemId) return [];
  const base = cfg.url.replace(/\/+$/, '');
  const auth = cfg.apiKey ? `&api_key=${encodeURIComponent(cfg.apiKey)}` : '';
  return [
    {
      id: `jf-hls-${cfg.itemId}`,
      backend: 'jellyfin',
      label: 'Jellyfin (HLS Transcode)',
      kind: 'hls',
      url: `${base}/Videos/${encodeURIComponent(cfg.itemId)}/master.m3u8?Static=false${auth}`,
      note: 'Adaptive HLS via Jellyfin'
    },
    {
      id: `jf-direct-${cfg.itemId}`,
      backend: 'jellyfin',
      label: 'Jellyfin (Direct Play)',
      kind: 'mp4',
      url: `${base}/Videos/${encodeURIComponent(cfg.itemId)}/stream?static=true${auth}`,
      note: 'Original file via HTTP Range'
    }
  ];
}

export function buildLocalMediaSource(entry, originBase) {
  const base = (originBase || '').replace(/\/+$/, '');
  const ext = (entry.file || '').toLowerCase();
  const kind = ext.endsWith('.m3u8') ? 'hls' : 'mp4';
  return {
    id: `local-${entry.id}`,
    backend: 'local',
    label: `Local (${entry.ext || kind.toUpperCase()})`,
    kind,
    url: `${base}/media/${encodeURIComponent(entry.file)}`,
    note: `server.mjs media/${entry.file}`
  };
}

export function buildSourcesForItem(item, ctx) {
  const c = ctx || {};
  const list = [];
  const seenIds = {};

  function add(src) {
    if (!src || seenIds[src.id]) return;
    seenIds[src.id] = true;
    list.push(src);
  }

  const localBase = c.localBaseUrl || '';
  if (Array.isArray(c.localEntries) && c.localEntries.length > 0) {
    const titleLower = (item.title || '').toLowerCase();
    const matched = c.localEntries.filter(
      (entry) => entry.matchTitle && titleLower.indexOf(entry.matchTitle.toLowerCase()) >= 0
    );
    matched.forEach((entry) => add(buildLocalMediaSource(entry, localBase)));
    if (c.preferredBackend === 'local') {
      c.localEntries.forEach((entry) => add(buildLocalMediaSource(entry, localBase)));
    }
  }

  if (c.jellyfinItemId && c.jellyfinUrl) {
    buildJellyfinSources({ url: c.jellyfinUrl, apiKey: c.jellyfinApiKey, itemId: c.jellyfinItemId })
      .forEach(add);
  }

  add({ id: 'open-hls', backend: 'demo', label: 'Open HLS (Mux)', kind: 'hls', url: DEMO_HLS, note: 'Adaptive 1080p via hls.js' });
  add({ id: 'direct-mp4', backend: 'demo', label: 'Direct MP4', kind: 'mp4', url: DEMO_MP4, note: 'Native HTML5 <video>' });

  if (c.preferredBackend === 'local') {
    return list.slice().sort((a, b) => (a.backend === 'local' ? -1 : b.backend === 'local' ? 1 : 0));
  }
  if (c.preferredBackend === 'jellyfin') {
    return list.slice().sort((a, b) => (a.backend === 'jellyfin' ? -1 : b.backend === 'jellyfin' ? 1 : 0));
  }
  if (c.preferredBackend === 'demo-mp4') {
    return list.slice().sort((a, b) => (a.kind === 'mp4' ? -1 : b.kind === 'mp4' ? 1 : 0));
  }
  return list;
}
