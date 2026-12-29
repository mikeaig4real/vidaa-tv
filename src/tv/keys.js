// Verified remote keyCodes from DEVICE_PROFILE.md (Hisense 50A7H / NT72671D / Odin 74)
export const KEYS = Object.freeze({
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  OK: 13,
  BACK: 8,         // Confirmed: leaves app open for in-app navigation
  ESC: 27,         // Desktop keyboard testing fallback
  BACK_ALT: 461,   // HbbTV / older VIDAA fallback
  BACK_TIZEN: 10009,
  PAUSE: 19,
  PLAY: 415,
  REWIND: 412,
  FAST_FORWARD: 417,
  STOP: 413,
  RED: 403,        // Fullscreen toggle
  GREEN: 404,      // Search shortcut
  YELLOW: 405,     // My List toggle
  BLUE: 406,       // My List view
  INFO: 457,       // Toggle Player HUD / metadata
  SUBTITLE: 460,   // Open Subtitles drawer / cycle track
  CH_LIST: 501,    // Quick jump to Browse
  // Desktop dev shortcuts
  KEY_P: 80,
  KEY_B: 66
});

export function isBackKey(kc) {
  return kc === KEYS.BACK || kc === KEYS.ESC || kc === KEYS.BACK_ALT || kc === KEYS.BACK_TIZEN;
}
