/**
 * TMDB v3 catalog adapter with:
 *  - Full page-based pagination for every rail/grid/search
 *  - Right-sized images (w500 cards / w1280 hero) for NT72671D memory headroom
 *  - Queued, cached title logo fetcher (max 4 concurrent requests, caches null misses)
 */
import { buildSourcesForItem } from '../player/sources.js';

const API_BASE = 'https://api.themoviedb.org/3';
const IMG_BASE = 'https://image.tmdb.org/t/p';
const MAX_TMDB_PAGES = 500;
const LOGO_CONCURRENCY = 4;

function pickBestLogoPath(logos) {
  const list = Array.isArray(logos) ? logos : [];
  const pngs = list.filter((l) => l.file_path && l.file_path.toLowerCase().indexOf('.svg') === -1);
  const enLogos = pngs.filter((l) => l.iso_639_1 === 'en');
  const pool = enLogos.length > 0 ? enLogos : pngs;
  pool.sort((a, b) => ((b.aspect_ratio || 1) - (a.aspect_ratio || 1)) || ((b.vote_average || 0) - (a.vote_average || 0)));
  return pool.length > 0 ? pool[0].file_path : null;
}

function extractCertification(data, isShow) {
  if (!data) return '';
  if (isShow) {
    const list = data.content_ratings && Array.isArray(data.content_ratings.results) ? data.content_ratings.results : [];
    const us = list.find((r) => r.iso_3166_1 === 'US' && r.rating);
    if (us) return String(us.rating).trim();
    const first = list.find((r) => r.rating && String(r.rating).trim());
    return first ? String(first.rating).trim() : '';
  }
  const rels = data.release_dates && Array.isArray(data.release_dates.results) ? data.release_dates.results : [];
  const pickFromEntry = (entry) => {
    if (!entry || !Array.isArray(entry.release_dates)) return '';
    const found = entry.release_dates.find((d) => d.certification && String(d.certification).trim());
    return found ? String(found.certification).trim() : '';
  };
  const usEntry = rels.find((r) => r.iso_3166_1 === 'US');
  const usCert = pickFromEntry(usEntry);
  if (usCert) return usCert;
  for (let i = 0; i < rels.length; i += 1) {
    const cert = pickFromEntry(rels[i]);
    if (cert) return cert;
  }
  return '';
}

function formatRuntime(minutes) {
  const m = Number(minutes) || 0;
  if (m <= 0) return '';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h > 0 && rem > 0) return `${h}h ${rem}m`;
  if (h > 0) return `${h}h`;
  return `${rem}m`;
}

const GENRE_MAP = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy', 10768: 'War & Politics'
};

export const MOVIE_GENRES = [
  { id: '', name: 'All' },
  { id: '28', name: 'Action' },
  { id: '12', name: 'Adventure' },
  { id: '16', name: 'Animation' },
  { id: '35', name: 'Comedy' },
  { id: '80', name: 'Crime' },
  { id: '18', name: 'Drama' },
  { id: '14', name: 'Fantasy' },
  { id: '27', name: 'Horror' },
  { id: '9648', name: 'Mystery' },
  { id: '10749', name: 'Romance' },
  { id: '878', name: 'Sci-Fi' },
  { id: '53', name: 'Thriller' }
];

export const SHOW_GENRES = [
  { id: '', name: 'All' },
  { id: '10759', name: 'Action & Adventure' },
  { id: '16', name: 'Animation' },
  { id: '35', name: 'Comedy' },
  { id: '80', name: 'Crime' },
  { id: '99', name: 'Documentary' },
  { id: '18', name: 'Drama' },
  { id: '9648', name: 'Mystery' },
  { id: '10765', name: 'Sci-Fi & Fantasy' }
];

function normalizeItem(raw, mediaTypeOverride, sourceCtx) {
  const mediaType = mediaTypeOverride || (raw.media_type === 'tv' ? 'show' : 'movie');
  const tmdbType = mediaType === 'show' ? 'tv' : 'movie';
  const title = raw.title || raw.name || 'Untitled';
  const dateStr = raw.release_date || raw.first_air_date || '';
  const year = dateStr ? Number(dateStr.slice(0, 4)) || 0 : 0;
  const ratingPct = Math.round((Number(raw.vote_average) || 0) * 10);
  const genres = Array.isArray(raw.genre_ids)
    ? raw.genre_ids.map((id) => GENRE_MAP[id]).filter(Boolean)
    : [];
  const backdrop500 = raw.backdrop_path ? `${IMG_BASE}/w500${raw.backdrop_path}` : '';
  const backdrop780 = raw.backdrop_path ? `${IMG_BASE}/w780${raw.backdrop_path}` : '';
  const hero = raw.backdrop_path ? `${IMG_BASE}/w1280${raw.backdrop_path}` : backdrop780;
  const poster = raw.poster_path ? `${IMG_BASE}/w500${raw.poster_path}` : '';
  const item = {
    id: `tmdb-${mediaType}-${raw.id}`,
    tmdbId: raw.id,
    tmdbType,
    mediaType,
    title,
    year,
    ratingPct,
    genres: genres.length > 0 ? genres : ['General'],
    language: (raw.original_language || 'en').toUpperCase(),
    synopsis: raw.overview || 'No synopsis available.',
    cardImage: backdrop500 || poster,
    heroImage: hero || backdrop780 || poster,
    durationSec: 0,
    sources: []
  };
  item.sources = buildSourcesForItem(item, sourceCtx);
  return item;
}

function emptyPage() {
  return { items: [], page: 1, totalPages: 1, totalResults: 0 };
}

export function createTmdbCatalog(apiKey, sourceCtx) {
  const key = (apiKey || '').trim();
  const jsonCache = new Map();
  const logoCache = new Map();       // key: "movie:123" -> "/path.png" | null
  const detailsCache = new Map();    // key: "movie:123" -> normalized details object
  const logoInflight = new Map();    // key -> Promise
  const logoQueue = [];
  let activeLogoReqs = 0;
  const itemIndex = new Map();
  let cachedItems = [];
  let cachedRows = [];

  function rememberItems(items) {
    items.forEach((it) => {
      itemIndex.set(it.id, it);
    });
  }

  function fetchJson(endpoint) {
    if (jsonCache.has(endpoint)) return Promise.resolve(jsonCache.get(endpoint));
    const sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
    const url = `${API_BASE}${endpoint}${sep}api_key=${encodeURIComponent(key)}`;
    return fetch(url).then((res) => {
      if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
      return res.json();
    }).then((json) => {
      jsonCache.set(endpoint, json);
      return json;
    });
  }

  function fetchPaged(endpoint, mediaTypeOverride) {
    return fetchJson(endpoint).then((data) => {
      const rawList = Array.isArray(data.results) ? data.results : [];
      const filtered = mediaTypeOverride
        ? rawList
        : rawList.filter((r) => r.media_type === 'movie' || r.media_type === 'tv');
      const items = filtered.map((r) => normalizeItem(r, mediaTypeOverride, sourceCtx));
      rememberItems(items);
      return {
        items,
        page: Number(data.page) || 1,
        totalPages: Math.min(Number(data.total_pages) || 1, MAX_TMDB_PAGES),
        totalResults: Number(data.total_results) || items.length
      };
    });
  }

  function pumpLogoQueue() {
    while (activeLogoReqs < LOGO_CONCURRENCY && logoQueue.length > 0) {
      const job = logoQueue.shift();
      activeLogoReqs += 1;
      fetchJson(`/${job.tmdbType}/${job.tmdbId}/images?include_image_language=en,null`)
        .then((data) => {
          const chosen = pickBestLogoPath(data && data.logos);
          logoCache.set(job.cacheKey, chosen);
          job.resolve(chosen);
        })
        .catch(() => {
          logoCache.set(job.cacheKey, null);
          job.resolve(null);
        })
        .then(() => {
          activeLogoReqs -= 1;
          logoInflight.delete(job.cacheKey);
          pumpLogoQueue();
        });
    }
  }

  function fetchLogoPath(item, highPriority) {
    if (!item || !item.tmdbId || !item.tmdbType) return Promise.resolve(null);
    const cacheKey = `${item.tmdbType}:${item.tmdbId}`;
    if (logoCache.has(cacheKey)) return Promise.resolve(logoCache.get(cacheKey));
    if (logoInflight.has(cacheKey)) return logoInflight.get(cacheKey);

    const p = new Promise((resolve) => {
      const job = { tmdbType: item.tmdbType, tmdbId: item.tmdbId, cacheKey, resolve };
      if (highPriority) logoQueue.unshift(job);
      else logoQueue.push(job);
      pumpLogoQueue();
    });
    logoInflight.set(cacheKey, p);
    return p;
  }

  function getCachedLogoUrl(item, size) {
    if (!item || !item.tmdbId || !item.tmdbType) return null;
    const path = logoCache.get(`${item.tmdbType}:${item.tmdbId}`);
    return path ? `${IMG_BASE}/${size || 'w300'}${path}` : null;
  }

  function resolveLogoUrl(item, size, highPriority) {
    return fetchLogoPath(item, highPriority).then((path) => {
      return path ? `${IMG_BASE}/${size || 'w300'}${path}` : null;
    });
  }

  const methods = {
    getTrending: (opts) => fetchPaged(`/trending/all/week?language=en-US&page=${(opts && opts.page) || 1}`, null),
    getPopularMovies: (opts) => fetchPaged(`/movie/popular?language=en-US&page=${(opts && opts.page) || 1}`, 'movie'),
    getTopRatedMovies: (opts) => fetchPaged(`/movie/top_rated?language=en-US&page=${(opts && opts.page) || 1}`, 'movie'),
    getNowPlayingMovies: (opts) => fetchPaged(`/movie/now_playing?language=en-US&page=${(opts && opts.page) || 1}`, 'movie'),
    discoverMovies: (opts) => {
      const o = opts || {};
      const sortBy = o.sort === 'newest' ? 'primary_release_date.desc' : 'popularity.desc';
      const genrePart = o.genreId ? `&with_genres=${encodeURIComponent(o.genreId)}` : '';
      return fetchPaged(`/discover/movie?language=en-US&sort_by=${sortBy}&vote_count.gte=25${genrePart}&page=${o.page || 1}`, 'movie');
    },
    getPopularShows: (opts) => fetchPaged(`/tv/popular?language=en-US&page=${(opts && opts.page) || 1}`, 'show'),
    getTopRatedShows: (opts) => fetchPaged(`/tv/top_rated?language=en-US&page=${(opts && opts.page) || 1}`, 'show'),
    getOnTheAirShows: (opts) => fetchPaged(`/tv/on_the_air?language=en-US&page=${(opts && opts.page) || 1}`, 'show'),
    discoverShows: (opts) => {
      const o = opts || {};
      const sortBy = o.sort === 'newest' ? 'first_air_date.desc' : 'popularity.desc';
      const genrePart = o.genreId ? `&with_genres=${encodeURIComponent(o.genreId)}` : '';
      return fetchPaged(`/discover/tv?language=en-US&sort_by=${sortBy}&vote_count.gte=20${genrePart}&page=${o.page || 1}`, 'show');
    },
    searchMulti: (opts) => {
      const o = opts || {};
      const q = (o.query || '').trim();
      if (!q) return Promise.resolve(emptyPage());
      return fetchPaged(`/search/multi?language=en-US&include_adult=false&query=${encodeURIComponent(q)}&page=${o.page || 1}`, null);
    }
  };

  function getTitleDetails(mediaType, tmdbId) {
    if (!tmdbId) return Promise.resolve(null);
    const isShow = mediaType === 'show' || mediaType === 'tv';
    const tmdbType = isShow ? 'tv' : 'movie';
    const cacheKey = `${tmdbType}:${tmdbId}`;
    if (detailsCache.has(cacheKey)) return Promise.resolve(detailsCache.get(cacheKey));

    const append = isShow
      ? 'credits,recommendations,content_ratings,images'
      : 'credits,recommendations,release_dates,images';

    return fetchJson(`/${tmdbType}/${tmdbId}?append_to_response=${append}&include_image_language=en,null`)
      .then((data) => {
        if (!data) return null;
        const logoPath = pickBestLogoPath(data.images && data.images.logos);
        logoCache.set(cacheKey, logoPath);

        const genres = Array.isArray(data.genres)
          ? data.genres.map((g) => g && g.name).filter(Boolean).slice(0, 4)
          : [];

        const runtimeMinutes = isShow
          ? (Array.isArray(data.episode_run_time) && data.episode_run_time[0] ? Number(data.episode_run_time[0]) : 0)
          : (Number(data.runtime) || 0);

        const certification = extractCertification(data, isShow);
        const voteAvg = Number(data.vote_average) || 0;
        const tmdbRating = voteAvg > 0 ? voteAvg.toFixed(1) : '';

        let directorOrCreator = '';
        if (isShow) {
          const creators = Array.isArray(data.created_by) ? data.created_by : [];
          directorOrCreator = creators.map((c) => c && c.name).filter(Boolean).slice(0, 2).join(', ');
        } else {
          const crew = data.credits && Array.isArray(data.credits.crew) ? data.credits.crew : [];
          directorOrCreator = crew
            .filter((c) => c && c.job === 'Director' && c.name)
            .map((c) => c.name)
            .slice(0, 2)
            .join(', ');
        }

        let seasonSummary = '';
        if (isShow) {
          const ns = Number(data.number_of_seasons) || 0;
          const ne = Number(data.number_of_episodes) || 0;
          const parts = [];
          if (ns > 0) parts.push(`${ns} ${ns === 1 ? 'Season' : 'Seasons'}`);
          if (ne > 0) parts.push(`${ne} ${ne === 1 ? 'Episode' : 'Episodes'}`);
          seasonSummary = parts.join(' · ');
        }

        const rawCast = data.credits && Array.isArray(data.credits.cast) ? data.credits.cast : [];
        const cast = rawCast.slice(0, 12).map((member) => ({
          id: member.id,
          name: member.name || 'Unknown',
          character: member.character || '',
          profileUrl: member.profile_path ? `${IMG_BASE}/w185${member.profile_path}` : ''
        }));

        const rawRecs = data.recommendations && Array.isArray(data.recommendations.results)
          ? data.recommendations.results
          : [];
        const recommendations = rawRecs
          .filter((r) => r && (r.backdrop_path || r.poster_path))
          .slice(0, 12)
          .map((r) => normalizeItem(r, r.media_type === 'tv' ? 'show' : (r.media_type === 'movie' ? 'movie' : (isShow ? 'show' : 'movie')), sourceCtx));
        rememberItems(recommendations);

        const details = {
          logoPath,
          logoUrl: logoPath ? `${IMG_BASE}/w500${logoPath}` : null,
          genres,
          runtimeMinutes,
          runtimeLabel: formatRuntime(runtimeMinutes),
          certification,
          tmdbRating,
          directorOrCreator,
          seasonSummary,
          overview: data.overview || '',
          cast,
          recommendations
        };
        detailsCache.set(cacheKey, details);
        return details;
      });
  }

  return {
    id: 'tmdb',
    label: 'TMDB v3 Live Catalog',
    isAsync: true,
    ...methods,
    getCachedLogoUrl,
    resolveLogoUrl,
    getTitleDetails,
    load() {
      return Promise.all([
        methods.getTrending({ page: 1 }),
        methods.getPopularMovies({ page: 1 }),
        methods.getPopularShows({ page: 1 }),
        methods.getTopRatedMovies({ page: 1 })
      ]).then(([trending, movies, shows, topMovies]) => {
        cachedRows = [
          { id: 'trending', title: 'Trending this week', initialPage: trending, fetcher: methods.getTrending },
          { id: 'popular-movies', title: 'Popular movies', initialPage: movies, fetcher: methods.getPopularMovies },
          { id: 'popular-shows', title: 'Popular TV shows', initialPage: shows, fetcher: methods.getPopularShows },
          { id: 'top-movies', title: 'Top rated movies', initialPage: topMovies, fetcher: methods.getTopRatedMovies }
        ];
        cachedItems = Array.from(itemIndex.values());
        return cachedItems;
      });
    },
    getAllItems() {
      return Array.from(itemIndex.values());
    },
    getHomeRows() {
      return cachedRows.map((r) => ({
        id: r.id,
        title: r.title,
        items: r.initialPage.items,
        initialPage: r.initialPage,
        fetcher: r.fetcher
      }));
    },
    getBrowseRows(mediaType) {
      if (mediaType === 'show') {
        return [
          { id: 'popular-shows', title: 'Popular shows', fetcher: methods.getPopularShows },
          { id: 'top-shows', title: 'Top rated shows', fetcher: methods.getTopRatedShows },
          { id: 'on-air', title: 'On the air', fetcher: methods.getOnTheAirShows }
        ];
      }
      return [
        { id: 'popular-movies', title: 'Popular movies', fetcher: methods.getPopularMovies },
        { id: 'top-movies', title: 'Top rated movies', fetcher: methods.getTopRatedMovies },
        { id: 'now-playing', title: 'Now playing', fetcher: methods.getNowPlayingMovies }
      ];
    },
    getGenreOptions(mediaType) {
      return mediaType === 'show' ? SHOW_GENRES : MOVIE_GENRES;
    },
    getById(id) {
      return itemIndex.get(id) || null;
    },
    getGenres() {
      const set = new Set();
      itemIndex.forEach((i) => i.genres.forEach((g) => set.add(g)));
      return ['All', ...Array.from(set).sort()];
    }
  };
}
