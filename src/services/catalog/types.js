/**
 * Normalized data contracts shared across catalog adapters, player engine, and UI views.
 *
 * @typedef {'hls' | 'mp4' | 'embed'} PlaybackKind
 *
 * @typedef {Object} PlaybackSource
 * @property {string} id            Unique registered adapter ID (e.g. 'open-hls', 'direct-mp4', 'local-server', 'jellyfin').
 * @property {string} label         Human label shown in Playback settings -> Source / Server drawer.
 * @property {PlaybackKind} kind    'hls' | 'mp4' | 'embed'
 * @property {string} url           Stream or embed URL.
 * @property {string} [note]        Optional adapter description.
 * @property {Array<{label:string,lang:string,url:string}>} [subtitles]
 *
 * @typedef {Object} MediaItem
 * @property {string} id
 * @property {'movie' | 'show'} mediaType
 * @property {string} title
 * @property {number} year
 * @property {number} ratingPct     0..100 integer shown alongside 5-star icons.
 * @property {string[]} genres
 * @property {string} language
 * @property {string} synopsis
 * @property {string} cardImage     16:9 card artwork (<= w780 or offline SVG).
 * @property {string} heroImage     Hero backdrop artwork (<= w1280 or offline SVG).
 * @property {number} durationSec   Optional known duration for mock/progress display.
 * @property {PlaybackSource[]} sources
 *
 * @typedef {Object} RowData
 * @property {string} id
 * @property {string} title
 * @property {MediaItem[]} items
 *
 * @typedef {Object} ProgressEntry
 * @property {string} itemId
 * @property {number} positionSec
 * @property {number} durationSec
 * @property {number} updatedAt
 */

export const SUPPORTED_KINDS = Object.freeze(['hls', 'mp4', 'embed']);

export function isCustomPlayerKind(kind) {
  return kind === 'hls' || kind === 'mp4';
}
