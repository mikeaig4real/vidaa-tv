import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../components/Icon.jsx';
import { MediaCard } from '../components/MediaCard.jsx';
import { formatClock } from '../services/player/options.js';
import { progressRatio } from '../services/player/progress.js';
import { useTitleLogo } from '../state/useTitleLogo.js';
import { KEYS, isBackKey } from '../tv/keys.js';
import { scrollHorizontalTo } from '../tv/focus.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/);
  if (!parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Single-page TV DetailView preserving left-anchored frosted hero card +
 * below-the-fold Cast & More Like This horizontal rails.
 */
export function DetailView({
  catalog,
  item,
  inMyList,
  progressEntry,
  progressMap,
  isNavFocused,
  onFocusNav,
  onPlay,
  onPlayFresh,
  onToggleMyList,
  onSelectRelated,
  onBack
}) {
  const scrollerRef = useRef(null);
  const castSectionRef = useRef(null);
  const castTrackRef = useRef(null);
  const recSectionRef = useRef(null);
  const recTrackRef = useRef(null);
  const reqIdRef = useRef(0);

  const [details, setDetails] = useState(null);
  const [zone, setZone] = useState('actions'); // 'actions' | 'cast' | 'recs'
  const [btnIdx, setBtnIdx] = useState(0);
  const [castIdx, setCastIdx] = useState(0);
  const [recIdx, setRecIdx] = useState(0);

  const fallbackLogo = useTitleLogo(catalog, item, 'w500', !details || !details.logoUrl, true);
  const logoUrl = (details && details.logoUrl) || fallbackLogo;

  // Reset scroll/focus and hydrate full TMDB details in ONE request per title
  useEffect(() => {
    const myReq = reqIdRef.current + 1;
    reqIdRef.current = myReq;
    setDetails(null);
    setZone('actions');
    setBtnIdx(0);
    setCastIdx(0);
    setRecIdx(0);
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    if (castTrackRef.current) castTrackRef.current.scrollLeft = 0;
    if (recTrackRef.current) recTrackRef.current.scrollLeft = 0;

    if (catalog && typeof catalog.getTitleDetails === 'function' && item && item.tmdbId) {
      catalog.getTitleDetails(item.mediaType, item.tmdbId)
        .then((res) => {
          if (reqIdRef.current === myReq && res) setDetails(res);
        })
        .catch(() => {
          // Graceful fallback: keep base item rendered with zero blank state
        });
    }
  }, [catalog, item ? item.id : null]);

  const cast = details && Array.isArray(details.cast) ? details.cast : [];
  const recs = details && Array.isArray(details.recommendations) ? details.recommendations : [];
  const genres = (details && details.genres && details.genres.length > 0) ? details.genres : (item.genres || []);
  const isShow = item.mediaType === 'show';
  const synopsis = (details && details.overview) || item.synopsis;
  const tmdbRating = (details && details.tmdbRating) || (item.ratingPct > 0 ? (item.ratingPct / 10).toFixed(1) : '');
  const runtimeOrSeasons = isShow
    ? (details && details.seasonSummary ? details.seasonSummary : (details && details.runtimeLabel ? details.runtimeLabel : ''))
    : (details && details.runtimeLabel ? details.runtimeLabel : '');

  const hasProgress = !!(progressEntry && progressEntry.positionSec > 10 && progressRatio(progressEntry) < 0.94);
  const pct = hasProgress ? Math.round(progressRatio(progressEntry) * 100) : 0;
  const remainingMin = hasProgress && progressEntry.durationSec > progressEntry.positionSec
    ? Math.ceil((progressEntry.durationSec - progressEntry.positionSec) / 60)
    : 0;

  const actions = [];
  actions.push({
    id: 'play',
    label: hasProgress ? 'Resume' : 'Play now',
    primary: true,
    icon: 'play',
    run: () => onPlay(item)
  });
  if (hasProgress) {
    actions.push({
      id: 'restart',
      label: 'Start over',
      run: () => onPlayFresh(item)
    });
  }
  actions.push({
    id: 'list',
    label: inMyList ? 'In List' : 'My List',
    icon: inMyList ? 'check' : 'plus',
    run: () => onToggleMyList(item.id)
  });
  actions.push({
    id: 'back',
    label: 'Back',
    run: onBack
  });

  const safeBtn = Math.min(btnIdx, actions.length - 1);
  const safeCast = Math.min(castIdx, Math.max(0, cast.length - 1));
  const safeRec = Math.min(recIdx, Math.max(0, recs.length - 1));

  // Deterministic direct scrollTop (instant, safe for ~100ms held-key repeats on Odin/74)
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (zone === 'actions') {
      scroller.scrollTop = 0;
      return;
    }
    if (zone === 'cast' && castSectionRef.current) {
      scroller.scrollTop = Math.min(maxScroll, Math.max(0, castSectionRef.current.offsetTop - 94));
      return;
    }
    if (zone === 'recs' && recSectionRef.current) {
      scroller.scrollTop = Math.min(maxScroll, Math.max(0, recSectionRef.current.offsetTop - 94));
    }
  }, [zone]);

  useEffect(() => {
    if (zone === 'cast' && castTrackRef.current && castTrackRef.current.children[safeCast]) {
      scrollHorizontalTo(castTrackRef.current, castTrackRef.current.children[safeCast]);
    }
  }, [zone, safeCast]);

  useEffect(() => {
    if (zone === 'recs' && recTrackRef.current && recTrackRef.current.children[safeRec]) {
      scrollHorizontalTo(recTrackRef.current, recTrackRef.current.children[safeRec]);
    }
  }, [zone, safeRec]);

  useRemoteKeys((e, kc) => {
    if (isBackKey(kc)) {
      onBack();
      e.preventDefault();
      return;
    }
    if (isNavFocused) return;

    if (kc === KEYS.YELLOW) {
      onToggleMyList(item.id);
      e.preventDefault();
      return;
    }

    if (zone === 'actions') {
      if (kc === KEYS.LEFT) setBtnIdx((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) setBtnIdx((i) => Math.min(actions.length - 1, i + 1));
      else if (kc === KEYS.UP) {
        const scroller = scrollerRef.current;
        if (scroller && scroller.scrollTop > 2) scroller.scrollTop = 0;
        else onFocusNav();
      } else if (kc === KEYS.DOWN) {
        if (cast.length > 0) setZone('cast');
        else if (recs.length > 0) setZone('recs');
      } else if (kc === KEYS.OK) actions[safeBtn].run();
      else return;
      e.preventDefault();
      return;
    }

    if (zone === 'cast') {
      if (kc === KEYS.LEFT) setCastIdx((i) => Math.max(0, i - 1));
      else if (kc === KEYS.RIGHT) setCastIdx((i) => Math.min(cast.length - 1, i + 1));
      else if (kc === KEYS.UP) setZone('actions');
      else if (kc === KEYS.DOWN && recs.length > 0) setZone('recs');
      else return;
      e.preventDefault();
      return;
    }

    // zone === 'recs'
    if (kc === KEYS.LEFT) setRecIdx((i) => Math.max(0, i - 1));
    else if (kc === KEYS.RIGHT) setRecIdx((i) => Math.min(recs.length - 1, i + 1));
    else if (kc === KEYS.UP) {
      if (cast.length > 0) setZone('cast');
      else setZone('actions');
    } else if (kc === KEYS.OK && recs[safeRec]) {
      onSelectRelated(recs[safeRec]);
    } else return;
    e.preventDefault();
  });

  return (
    <div class="detail-scroller" ref={scrollerRef}>
      <div class="detail-hero-wrap">
        <div class="detail-card">
          {logoUrl ? (
            <img class="detail-logo-img" src={logoUrl} alt={item.title} />
          ) : (
            <h1 class="detail-title">{item.title}</h1>
          )}

          {genres.length > 0 ? (
            <div class="detail-genres">{genres.join('  •  ')}</div>
          ) : null}

          <div class="detail-meta-strip">
            {item.year ? <span class="detail-meta-item">{item.year}</span> : null}
            {runtimeOrSeasons ? <span class="detail-meta-item">{runtimeOrSeasons}</span> : null}
            {details && details.certification ? (
              <span class="detail-meta-item">
                <span class="cert-pill">{details.certification}</span>
              </span>
            ) : null}
            {tmdbRating ? (
              <span class="detail-meta-item tmdb-badge">
                <span class="tmdb-badge__pill">TMDB</span>
                <span>{tmdbRating}</span>
              </span>
            ) : null}
          </div>

          {details && details.directorOrCreator ? (
            <div class="detail-credit">
              <span class="detail-credit__label">{isShow ? 'Creator:' : 'Director:'}</span>
              <span>{details.directorOrCreator}</span>
            </div>
          ) : null}

          <p class="detail-synopsis">{synopsis}</p>

          {hasProgress ? (
            <div class="detail-resume-bar">
              <div class="detail-resume-track">
                <div class="detail-resume-fill" style={{ width: `${pct}%` }} />
              </div>
              <span>
                {formatClock(progressEntry.positionSec)} watched
                {remainingMin > 0 ? ` · ${remainingMin}m left` : ''}
              </span>
            </div>
          ) : null}

          <div class="detail-actions">
            {actions.map((act, idx) => (
              <button
                key={act.id}
                type="button"
                class={`pill-btn${act.primary ? ' pill-btn--primary' : ''}${!isNavFocused && zone === 'actions' && idx === safeBtn ? ' is-focused' : ''}`}
                onClick={act.run}
              >
                {act.icon ? <Icon name={act.icon} size={16} /> : null}
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {(cast.length > 0 || recs.length > 0) ? (
        <div class="detail-lower">
          {cast.length > 0 ? (
            <section class="cast-section" ref={castSectionRef}>
              <div class="cast-header-row">
                <h2 class="detail-section-title">Cast</h2>
                {zone === 'cast' && cast[safeCast] ? (
                  <span class="cast-active-caption">
                    {cast[safeCast].name}{cast[safeCast].character ? ` — ${cast[safeCast].character}` : ''}
                  </span>
                ) : null}
              </div>
              <div class="cast-track" ref={castTrackRef}>
                {cast.map((person, idx) => (
                  <button
                    key={person.id || person.name}
                    type="button"
                    title={person.character ? `${person.name} as ${person.character}` : person.name}
                    class={`cast-card${!isNavFocused && zone === 'cast' && idx === safeCast ? ' is-focused' : ''}`}
                    onMouseEnter={() => { setZone('cast'); setCastIdx(idx); }}
                  >
                    <div class="cast-avatar">
                      {person.profileUrl ? (
                        <img src={person.profileUrl} alt="" loading="lazy" />
                      ) : (
                        <span class="cast-initials">{getInitials(person.name)}</span>
                      )}
                    </div>
                    <div class="cast-name">{person.name}</div>
                    {person.character ? <div class="cast-role">{person.character}</div> : null}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {recs.length > 0 ? (
            <section class="media-row" ref={recSectionRef}>
              <h2 class="detail-section-title">More Like This</h2>
              <div class="row-track" ref={recTrackRef}>
                {recs.map((rec, idx) => (
                  <MediaCard
                    key={`${rec.mediaType}:${rec.id}`}
                    catalog={catalog}
                    item={rec}
                    focused={!isNavFocused && zone === 'recs' && idx === safeRec}
                    progressEntry={progressMap ? progressMap[rec.id] : null}
                    onSelect={onSelectRelated}
                    onFocus={() => { setZone('recs'); setRecIdx(idx); }}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
