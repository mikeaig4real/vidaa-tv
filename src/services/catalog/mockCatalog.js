import { buildSourcesForItem } from '../player/sources.js';

/**
 * Offline-safe procedural SVG backdrop artwork (zero external network dependency
 * for browsing Rollout 0 UI on the TV hotspot).
 */
function makeBackdrop(c1, c2, c3, accent) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">` +
    `<defs>` +
    `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${c1}"/>` +
    `<stop offset="55%" stop-color="${c2}"/>` +
    `<stop offset="100%" stop-color="${c3}"/>` +
    `</linearGradient>` +
    `<radialGradient id="r" cx="72%" cy="32%" r="55%">` +
    `<stop offset="0%" stop-color="${accent}" stop-opacity="0.52"/>` +
    `<stop offset="100%" stop-color="${c3}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `</defs>` +
    `<rect width="1280" height="720" fill="url(#g)"/>` +
    `<rect width="1280" height="720" fill="url(#r)"/>` +
    `<circle cx="960" cy="240" r="220" fill="${accent}" fill-opacity="0.14"/>` +
    `<path d="M0,560 Q360,440 720,540 T1280,470 L1280,720 L0,720 Z" fill="#0d0e10" fill-opacity="0.55"/>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const SAMPLE_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const SAMPLE_MP4 = 'https://vjs.zencdn.net/v/oceans.mp4';

const ITEMS = [
  {
    id: 'demo-orbit',
    mediaType: 'movie',
    title: 'Orbital Horizon',
    year: 2026,
    ratingPct: 82,
    genres: ['Sci-Fi', 'Action'],
    language: 'English',
    synopsis: 'A veteran salvage crew tracks a faint beacon drifting past Saturn, discovering a forgotten relay holding the last map home.',
    cardImage: makeBackdrop('#10233a', '#1b3b5c', '#0d1420', '#38bdf8'),
    heroImage: makeBackdrop('#10233a', '#1b3b5c', '#0d1420', '#38bdf8'),
    durationSec: 634,
    sources: [
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' },
      { id: 'direct-mp4', label: 'Direct MP4', kind: 'mp4', url: SAMPLE_MP4, note: 'Native HTML5 <video>' }
    ]
  },
  {
    id: 'demo-cinder',
    mediaType: 'movie',
    title: 'Cinder Ridge',
    year: 2025,
    ratingPct: 76,
    genres: ['Drama', 'Thriller'],
    language: 'English',
    synopsis: 'When wildfire cuts off a mountain valley, a lone ranger must guide two rival families across the ridge before nightfall.',
    cardImage: makeBackdrop('#3b1c12', '#5e2b17', '#160d0b', '#fb923c'),
    heroImage: makeBackdrop('#3b1c12', '#5e2b17', '#160d0b', '#fb923c'),
    durationSec: 634,
    sources: [
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' },
      { id: 'direct-mp4', label: 'Direct MP4', kind: 'mp4', url: SAMPLE_MP4, note: 'Native HTML5 <video>' }
    ]
  },
  {
    id: 'demo-meadow',
    mediaType: 'movie',
    title: 'Glass Meadow',
    year: 2026,
    ratingPct: 79,
    genres: ['Adventure', 'Fantasy'],
    language: 'English',
    synopsis: 'At dawn across an endless highland field, young contestants gather around a gleaming spire for a trial that will reshape their city.',
    cardImage: makeBackdrop('#26213f', '#42385e', '#11101a', '#c4b5fd'),
    heroImage: makeBackdrop('#26213f', '#42385e', '#11101a', '#c4b5fd'),
    durationSec: 634,
    sources: [
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' }
    ]
  },
  {
    id: 'demo-dunes',
    mediaType: 'movie',
    title: 'Amber Meridian',
    year: 2026,
    ratingPct: 88,
    genres: ['Sci-Fi', 'Adventure'],
    language: 'English',
    synopsis: 'Across twin suns and shifting golden deserts, cartographers race to chart the northern canyon before the storm season seals it.',
    cardImage: makeBackdrop('#3a2c10', '#694f1c', '#14110b', '#facc15'),
    heroImage: makeBackdrop('#3a2c10', '#694f1c', '#14110b', '#facc15'),
    durationSec: 47,
    sources: [
      { id: 'direct-mp4', label: 'Direct MP4', kind: 'mp4', url: SAMPLE_MP4, note: 'Native HTML5 <video>' },
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' }
    ]
  },
  {
    id: 'demo-signal',
    mediaType: 'show',
    title: 'Night Signal',
    year: 2025,
    ratingPct: 84,
    genres: ['Mystery', 'Thriller'],
    language: 'English',
    synopsis: 'An overnight radio engineer starts receiving tomorrow morning broadcasts from an abandoned coastal tower.',
    cardImage: makeBackdrop('#102b2a', '#194a47', '#0a1414', '#2dd4bf'),
    heroImage: makeBackdrop('#102b2a', '#194a47', '#0a1414', '#2dd4bf'),
    durationSec: 634,
    sources: [
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' }
    ]
  },
  {
    id: 'demo-harbor',
    mediaType: 'show',
    title: 'Cold Harbor',
    year: 2024,
    ratingPct: 74,
    genres: ['Drama', 'Crime'],
    language: 'English',
    synopsis: 'Detectives stationed on a foggy northern port unravel a decade-old disappearance tied to the shipping guild.',
    cardImage: makeBackdrop('#1a222f', '#2b394d', '#0c0f14', '#93c5fd'),
    heroImage: makeBackdrop('#1a222f', '#2b394d', '#0c0f14', '#93c5fd'),
    durationSec: 47,
    sources: [
      { id: 'direct-mp4', label: 'Direct MP4', kind: 'mp4', url: SAMPLE_MP4, note: 'Native HTML5 <video>' }
    ]
  },
  {
    id: 'demo-velvet',
    mediaType: 'movie',
    title: 'Velvet Transit',
    year: 2024,
    ratingPct: 71,
    genres: ['Action', 'Crime'],
    language: 'French',
    synopsis: 'A night-train courier has ninety minutes between border stops to recover a stolen ledger without alerting the passengers.',
    cardImage: makeBackdrop('#331426', '#591e40', '#120b10', '#f472b6'),
    heroImage: makeBackdrop('#331426', '#591e40', '#120b10', '#f472b6'),
    durationSec: 634,
    sources: [
      { id: 'open-hls', label: 'Open HLS (Mux)', kind: 'hls', url: SAMPLE_HLS, note: 'Adaptive 1080p via hls.js' }
    ]
  },
  {
    id: 'demo-atlas',
    mediaType: 'show',
    title: 'Deep Atlas',
    year: 2026,
    ratingPct: 86,
    genres: ['Documentary', 'Nature'],
    language: 'English',
    synopsis: 'Filmed across six oceans, this series follows the currents, trenches, and migrations shaping life beneath the surface.',
    cardImage: makeBackdrop('#0d2236', '#143d61', '#080e16', '#60a5fa'),
    heroImage: makeBackdrop('#0d2236', '#143d61', '#080e16', '#60a5fa'),
    durationSec: 47,
    sources: [
      { id: 'direct-mp4', label: 'Direct MP4', kind: 'mp4', url: SAMPLE_MP4, note: 'Native HTML5 <video>' }
    ]
  }
];

export function createMockCatalog(sourceCtx) {
  const localItems = (sourceCtx && Array.isArray(sourceCtx.localEntries))
    ? sourceCtx.localEntries.map((entry) => {
        const it = {
          id: `local-file-${entry.id}`,
          mediaType: 'movie',
          title: entry.matchTitle || entry.file,
          year: new Date().getFullYear(),
          ratingPct: 80,
          genres: ['Local Library'],
          language: 'LOCAL',
          synopsis: `Local file from server.mjs media/${entry.file} (${entry.ext || 'MEDIA'}).`,
          cardImage: makeBackdrop('#13222f', '#1d374c', '#0b1015', '#38bdf8'),
          heroImage: makeBackdrop('#13222f', '#1d374c', '#0b1015', '#38bdf8'),
          durationSec: 0,
          sources: []
        };
        it.sources = buildSourcesForItem(it, { ...sourceCtx, preferredBackend: 'local' });
        return it;
      })
    : [];

  const items = [
    ...localItems,
    ...ITEMS.map((base) => ({
      ...base,
      sources: sourceCtx ? buildSourcesForItem(base, sourceCtx) : base.sources
    }))
  ];

  return {
    id: localItems.length > 0 ? 'mock+local' : 'mock',
    label: localItems.length > 0 ? `Demo + Local (${localItems.length} files)` : 'Built-in Demo Catalog (Offline UI)',
    getAllItems() {
      return items;
    },
    getHomeRows() {
      const rows = [];
      if (localItems.length > 0) {
        rows.push({ id: 'local-files', title: 'Local media/ library', items: localItems });
      }
      const demoMovies = items.filter((i) => i.mediaType === 'movie' && i.id.indexOf('local-file-') !== 0);
      const demoShows = items.filter((i) => i.mediaType === 'show');
      rows.push({ id: 'trending', title: 'Trending this week', items: items.slice(0, 6) });
      rows.push({ id: 'popular-movies', title: 'Popular movies', items: demoMovies.slice(2).concat(demoMovies.slice(0, 2)) });
      rows.push({ id: 'popular-shows', title: 'Popular TV shows', items: demoShows });
      return rows;
    },
    getById(id) {
      return items.find((i) => i.id === id) || null;
    },
    getGenres() {
      const set = new Set();
      items.forEach((i) => i.genres.forEach((g) => set.add(g)));
      return ['All', ...Array.from(set).sort()];
    }
  };
}

export const mockCatalog = createMockCatalog(null);
