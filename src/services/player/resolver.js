/**
 * Normalized Playback Resolver with:
 *  - Deterministic ranking: priority -> in-memory host health cache -> preferred kind ('hls'/'mp4' before 'embed')
 *  - Clean adapter slots for Local server.mjs media/, Jellyfin, and Stremio-protocol HTTP endpoints
 *  - Built-in testMatrixAdapter (404 -> timeout -> working Mux HLS -> working Oceans MP4)
 */
const hostHealth = new Map(); // origin -> { failures: number, lastHealthyAt: number }
let lastHealthyOrigin = null;

function getOrigin(url) {
  try {
    return new URL(url, window.location.href).origin;
  } catch (e) {
    return '';
  }
}

export function recordHostSuccess(url) {
  const origin = getOrigin(url);
  if (!origin) return;
  lastHealthyOrigin = origin;
  const prev = hostHealth.get(origin) || { failures: 0, lastHealthyAt: 0 };
  hostHealth.set(origin, {
    failures: Math.max(0, prev.failures - 1),
    lastHealthyAt: Date.now()
  });
}

/**
 * Only demote origin on host-level failures (timeout / CORS / network / 5xx).
 * A single 404 path should NOT penalize a healthy CDN host.
 */
export function recordHostFailure(url, reason) {
  const origin = getOrigin(url);
  if (!origin) return;
  const r = String(reason || '');
  if (r.indexOf('404') >= 0) return;
  const prev = hostHealth.get(origin) || { failures: 0, lastHealthyAt: 0 };
  hostHealth.set(origin, {
    failures: prev.failures + 1,
    lastHealthyAt: prev.lastHealthyAt
  });
}

function getKindRank(kind) {
  if (kind === 'hls') return 0;
  if (kind === 'mp4') return 1;
  return 2; // 'embed'
}

export function normalizeSource(raw, fallbackPriority) {
  return {
    id: String(raw.id || `src-${Math.random().toString(36).slice(2, 8)}`),
    label: raw.label || 'Source',
    regionOrLang: raw.regionOrLang || 'EN',
    kind: raw.kind === 'hls' || raw.kind === 'mp4' || raw.kind === 'embed' ? raw.kind : 'mp4',
    url: raw.url || '',
    priority: typeof raw.priority === 'number' ? raw.priority : (fallbackPriority || 100),
    headersHint: raw.headersHint || null,
    status: 'pending',
    failReason: null
  };
}

export function rankSources(sources) {
  return sources.slice().sort((a, b) => {
    // 1. Explicit priority (lower wins)
    if (a.priority !== b.priority) return a.priority - b.priority;

    // 2. Host health cache (fewer failures, boost last healthy origin)
    const oA = getOrigin(a.url);
    const oB = getOrigin(b.url);
    const hA = hostHealth.get(oA) || { failures: 0 };
    const hB = hostHealth.get(oB) || { failures: 0 };
    if (hA.failures !== hB.failures) return hA.failures - hB.failures;
    const boostA = oA && oA === lastHealthyOrigin ? -1 : 0;
    const boostB = oB && oB === lastHealthyOrigin ? -1 : 0;
    if (boostA !== boostB) return boostA - boostB;

    // 3. Preferred kind ('hls' / 'mp4' before 'embed')
    return getKindRank(a.kind) - getKindRank(b.kind);
  });
}

/**
 * Adapter slot: normalize a Stremio-protocol-compatible HTTP response
 * ({ streams: [...], subtitles: [...] }) into PlaybackSource[] + ExternalSubtitle[].
 */
export function normalizeStremioResponse(payload) {
  const streams = payload && Array.isArray(payload.streams) ? payload.streams : [];
  const subs = payload && Array.isArray(payload.subtitles) ? payload.subtitles : [];

  const sources = streams
    .filter((s) => s && s.url)
    .map((s, idx) => {
      const urlLower = String(s.url).toLowerCase();
      const kind = urlLower.indexOf('.m3u8') >= 0 ? 'hls' : 'mp4';
      return normalizeSource({
        id: s.name ? `stremio-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}` : `stremio-${idx}`,
        label: s.title || s.name || `Stream ${idx + 1}`,
        regionOrLang: s.lang || 'EN',
        kind,
        url: s.url,
        priority: 30 + idx,
        headersHint: (s.behaviorHints && s.behaviorHints.proxyHeaders) || null
      });
    });

  const subtitles = subs
    .filter((sub) => sub && sub.url)
    .map((sub, idx) => ({
      id: `ext-sub-${idx}`,
      label: sub.label || sub.lang || `Subtitle ${idx + 1}`,
      lang: sub.lang || 'en',
      url: sub.url
    }));

  return { sources, subtitles };
}

/**
 * Built-in verification matrix for the Hisense 50A7H:
 *  1. Dead 404 mirror (must fail over immediately)
 *  2. Unreachable slow mirror (RFC 5737 TEST-NET-1 -> triggers 8000ms watchdog timeout)
 *  3. Working multi-variant public HLS (.m3u8 -> must win auto-selection & hydrate drawers)
 *  4. Working direct MP4 fallback (must work manually & preserve timestamp)
 */
export function testMatrixAdapter() {
  return {
    sources: [
      normalizeSource({
        id: 'matrix-dead-404',
        label: 'Mirror 1 (404 Test)',
        regionOrLang: 'EN',
        kind: 'hls',
        url: 'https://test-streams.mux.dev/__vidaa_missing_404__.m3u8',
        priority: 50
      }),
      normalizeSource({
        id: 'matrix-timeout',
        label: 'Mirror 2 (Timeout Test)',
        regionOrLang: 'EN',
        kind: 'hls',
        url: 'http://192.0.2.1:8080/slow-unreachable.m3u8',
        priority: 60
      }),
      normalizeSource({
        id: 'matrix-mux-hls',
        label: 'Open HLS (Mux ABR)',
        regionOrLang: 'EN',
        kind: 'hls',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        priority: 70
      }),
      normalizeSource({
        id: 'matrix-oceans-mp4',
        label: 'Direct MP4 (Oceans)',
        regionOrLang: 'EN',
        kind: 'mp4',
        url: 'https://vjs.zencdn.net/v/oceans.mp4',
        priority: 80
      })
    ],
    subtitles: []
  };
}

/**
 * Main resolver entrypoint. Combines configured real adapters (local server.mjs,
 * Jellyfin) with the built-in testMatrixAdapter fallback, then ranks deterministically.
 */
export function resolvePlaybackSources(item, settings) {
  const candidates = [];
  const subtitles = [];
  const seenIds = {};

  function pushSource(src) {
    if (!src || !src.url || seenIds[src.id]) return;
    seenIds[src.id] = true;
    candidates.push(src);
  }

  // Include item-provided real sources (Local media/ files, Jellyfin HLS / Direct Play)
  if (item && Array.isArray(item.sources)) {
    item.sources.forEach((s, idx) => {
      // Skip duplicate basic demo entries since testMatrixAdapter supplies the full 4-source matrix
      if (s.backend === 'demo') return;
      const prio = s.backend === 'local' ? (10 + idx) : s.backend === 'jellyfin' ? (20 + idx) : (40 + idx);
      pushSource(normalizeSource(s, prio));
      if (Array.isArray(s.subtitles)) {
        s.subtitles.forEach((sub, sIdx) => {
          subtitles.push({
            id: `item-sub-${sIdx}`,
            label: sub.label || sub.lang || `Subtitle ${sIdx + 1}`,
            lang: sub.lang || 'en',
            url: sub.url
          });
        });
      }
    });
  }

  // Always include the verification matrix unless explicitly disabled in settings
  if (!settings || settings.includeTestMatrix !== false) {
    const matrix = testMatrixAdapter(item);
    matrix.sources.forEach(pushSource);
    matrix.subtitles.forEach((sub) => subtitles.push(sub));
  }

  // If user preferred Direct MP4 in Settings, bump matrix MP4 ahead of HLS (still keeping 404/timeout testable)
  if (settings && settings.preferredBackend === 'demo-mp4') {
    candidates.forEach((c) => {
      if (c.kind === 'mp4') c.priority = Math.min(c.priority, 45);
    });
  }

  return {
    sources: rankSources(candidates),
    subtitles
  };
}
