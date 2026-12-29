import { createMockCatalog, mockCatalog } from './mockCatalog.js';
import { createTmdbCatalog } from './tmdbCatalog.js';
import { createJellyfinCatalog } from '../player/jellyfin.js';

/**
 * Catalog factory (DIP): cleanly switches between:
 *  - 'auto' (Jellyfin if configured -> TMDB if key configured -> Offline Demo + Local)
 *  - 'mock' (offline demo + local media/ files if present)
 *  - 'tmdb' (TMDB v3 live metadata + local/demo sources)
 *  - 'jellyfin' (user's Jellyfin server + Direct Play & HLS Transcode + local fallback)
 */
export function createCatalog(settings, sourceCtx) {
  const s = settings || {};
  const mode = s.catalogMode || 'auto';
  const tmdbKey = (s.tmdbKey || '').trim() || (import.meta.env.VITE_TMDB_API_KEY || '');
  const jfUrl = (s.jellyfinUrl || '').trim() || (import.meta.env.VITE_JELLYFIN_URL || '');
  const jfKey = (s.jellyfinApiKey || '').trim() || (import.meta.env.VITE_JELLYFIN_API_KEY || '');
  const jfUser = (s.jellyfinUserId || '').trim() || (import.meta.env.VITE_JELLYFIN_USER_ID || '');

  if (mode === 'jellyfin' || (mode === 'auto' && jfUrl)) {
    if (jfUrl) return createJellyfinCatalog({ url: jfUrl, apiKey: jfKey, userId: jfUser }, sourceCtx);
  }
  if (mode === 'tmdb' || (mode === 'auto' && tmdbKey)) {
    if (tmdbKey) return createTmdbCatalog(tmdbKey, sourceCtx);
  }
  return createMockCatalog(sourceCtx);
}

export function getCatalog() {
  return mockCatalog;
}
