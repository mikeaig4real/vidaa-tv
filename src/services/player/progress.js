/**
 * Continue Watching progress persistence + optional future 'embed' postMessage sync contract.
 */
export const RESUME_MIN_SEC = 5;
export const COMPLETE_RATIO = 0.94;

export function makeProgressEntry(itemId, positionSec, durationSec) {
  return {
    itemId,
    positionSec: Math.max(0, Math.floor(positionSec || 0)),
    durationSec: Math.max(0, Math.floor(durationSec || 0)),
    updatedAt: Date.now()
  };
}

export function progressRatio(entry) {
  if (!entry || !entry.durationSec || entry.durationSec <= 0) return 0;
  return Math.min(1, Math.max(0, entry.positionSec / entry.durationSec));
}

export function shouldSaveProgress(positionSec, durationSec) {
  if (!durationSec || durationSec <= 0) return false;
  if (positionSec < RESUME_MIN_SEC) return false;
  return positionSec / durationSec < COMPLETE_RATIO;
}

/**
 * Append startAt query param for an optional future 'embed' adapter URL.
 */
export function withStartAtParam(url, startSec) {
  if (!url || !startSec || startSec < RESUME_MIN_SEC) return url;
  const sep = url.indexOf('?') === -1 ? '?' : '&';
  return `${url}${sep}startAt=${Math.floor(startSec)}`;
}

/**
 * Parse postMessage events from a future 'embed' iframe adapter.
 * Uses explicit guards (no optional chaining) for Odin/74 compatibility.
 * Supports MEDIA_DATA and PLAYER_EVENT: play, pause, seeked, ended, timeupdate.
 */
export function parseEmbedMessage(event) {
  if (!event || !event.data || typeof event.data !== 'object') return null;
  const data = event.data;
  if (!data.type) return null;

  if (data.type === 'PLAYER_EVENT' && data.data && data.data.event) {
    return {
      kind: 'player_event',
      event: data.data.event,
      currentTime: Number(data.data.currentTime) || 0,
      duration: Number(data.data.duration) || 0
    };
  }

  if (data.type === 'MEDIA_DATA' && data.data) {
    return {
      kind: 'media_data',
      payload: data.data
    };
  }

  return null;
}
