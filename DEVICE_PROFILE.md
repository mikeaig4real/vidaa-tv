# Device Profile — Hisense 50A7H (`50A66GAVT_0002` / `NT72671D`)

Verified via `DevProbe` (`v1` and `v2`) served over LAN from `server.mjs` and logged to `logs/probe-events.jsonl` (5 probes, 51 `keydown` events, 0 JS errors).

> **Privacy note:** Unique identifiers (`deviceID`, `adsID`, `customerID`, `featureCode`) are intentionally **redacted** below.

---

## 1. Hardware, OS & Firmware Identity

| Property | Value | Source |
| :--- | :--- | :--- |
| Marketing Model | Hisense 50A7H (2022, 50") | User / Settings |
| Internal Model (`Hisense_GetModelName`) | `50A66GAVT_0002` | `DevProbe` |
| Serial Type | `50A6GA` | `Hisense_GetDeviceInfo()` |
| Brand / Logo | `Hisense` / `his` | `Hisense_GetDeviceInfo()` |
| Chipset (`Hisense_GetChipSetName`) | `NT72671D` (Novatek, NOT MStar `MSD6886`) | `DevProbe` |
| Architecture (`navigator.platform`) | `Linux armv7l` | `DevProbe` |
| OS Version (Settings / UA / API) | VIDAA U5.0 branch / `VIDAA/5.0` / **`U5.1`** | Settings / UA / `Hisense_GetOSVersion()` |
| Software Version (Settings) | `V0002.01.00U.M1129` | TV Settings |
| Firmware Version (`Hisense_GetFirmWareVersion`) | `V0000.01.00U.M1129` | `DevProbe` |
| Version Status / Capability Code | `release` / `2022051201` | `Hisense_GetDeviceInfo()` |
| Hisense API Version | `2.0` | `Hisense_GetApiVersion()` |
| Region / Country / Locale | `EM_B` / `NGA` / `eng` (`en-US`, TZ `+3600`s) | `DevProbe` |
| Panel Resolution / 4K State | `UHD` / `true` | `Hisense_GetPanelResolution()` / `Get4KSupportState()` |
| HDR / Vision Support | `HDR10` (`HDR10+HLG+DolbyVision`) | `Hisense_GetDeviceInfo()` |
| Dolby Atmos (`supportDolbyAtmos`) | `true` | `Hisense_GetDeviceInfo()` |
| Player Feature Info | `005001000.VD72671O_EM` | `Hisense_GetDeviceInfo()` |
| `debugLevelForHisenseUI` | `1` | `Hisense_GetDeviceInfo()` |
| `netType` / `netStatus` | `wireless` / `true` | `Hisense_GetDeviceInfo()` |
| TV IP (current hotspot DHCP) | `10.138.193.69` (`10.138.193.0/24`, GW `10.138.193.195`) | TV Settings / Logs |
| Redacted IDs | `deviceID`: `[REDACTED]`, `adsID`: `[REDACTED]`, `customerID`: `[REDACTED]`, `featureCode`: `[REDACTED]` | `Hisense_GetDeviceInfo()` |

---

## 2. Browser Engine & User-Agent Behavior

The TV runs **Odin / Chromium 74** in both contexts, even though the standalone TV Browser spoofs a legacy Firefox UA string:

| Context | `navigator.userAgent` | `innerWidth x innerHeight` | `screen` | `devicePixelRatio` |
| :--- | :--- | :--- | :--- | :--- |
| **TV Browser** | `Mozilla/5.0 (TV; rv:66.0) Gecko/66.0 Firefox/66.0` *(adds `TvBrowser/1.0` on `/favicon.ico`)* | `1280 x 720` | `1920 x 1080` | `1.4999998807907104` (~`1.5`) |
| **Installed App Tile (`*Resolution: 720`)** | `Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.108 Odin/74.3729.2.10 Safari/537.36 Model/Hisense-NT72671D VIDAA/5.0(Hisense;SmartTV;50A66GAVT_0002;NT72671/V0000.01.00U.M1129;UHD)` | `853 x 480` | `1920 x 1080` | `1.4999998807907104` (~`1.5`) |
| **Installed App Tile (`*Resolution: 1080`)** | *(same `Odin/74.3729.2.10` UA)* | **`1280 x 720`** | `1920 x 1080` | `1.4999998807907104` (~`1.5`) |

**Engine Fingerprint (identical in both Browser & App Tile):**
- `Hisense_GetCurrentBrowser()`: `"odin"`
- `navigator.vendor`: `"Google Inc."`
- `typeof window.chrome`: `"undefined"`
- `typeof window.InstallTrigger`: `"undefined"`
- `navigator.webdriver`: `null`
- `CSS.supports('-webkit-appearance', 'none')`: **`true`**
- `CSS.supports('-moz-appearance', 'none')`: **`false`**

### Note on `720` vs `1080` App Tile for `<video>` Scaling (Confirmed)
- **`*Resolution: 720`:** Odin exposes `853 x 480` CSS pixels at `DPR ≈ 1.5` (`1280x720` backing UI plane).
- **`*Resolution: 1080`:** **Confirmed!** Deleting and re-adding the tile at `1080` gave `1280 x 720` CSS px on `DevProbe` (`DPR ≈ 1.5`) and **`1920 x 1080` CSS px** inside the `VIDAA TV` Vite app (`DPR ≈ 1.0`, `requestFullscreen`/`exitFullscreen` both `ok: true` with zero visual change because the tile is already chromeless edge-to-edge). **Never hardcode `width: 1280px; height: 720px;` on `html, body, #app`** — always use `width: 100%; height: 100%;`! *(Note: `hisense://debug` ignores adding a duplicate tile with the exact same URL—delete the existing tile with **Red** first or use a distinct URL.)*
- **Recommendation for Phase 2:** Always register Phase 2 tiles at **`*Resolution: 1080`** and build against a **`1280 x 720` CSS viewport** (keeping ~5% overscan safe margin and responsive sizing).
- Hardware `<video>` decoding supports H.264 High (`avc1.640028`), VP9, and HEVC on a `UHD` panel. Test actual 1080p MP4 + HLS (`native` vs `hls.js`) playback smoothness and fullscreen in Test 3 (`media-test.html`).

---

## 3. JavaScript, CSS, Fullscreen, DRM & Navigation APIs

| Feature / API | Supported | Notes |
| :--- | :---: | :--- |
| `fetch` | `true` | |
| `Promise` | `true` | |
| `async` / `await` | `true` | Tested via `new Function` |
| `WebSocket` | `true` | |
| `localStorage` | `true` | Persists across relaunches & Browser ↔ App Tile |
| `navigator.serviceWorker` | **`false`** | Do not rely on Service Workers / PWA offline caching |
| `IntersectionObserver` | `true` | |
| `ResizeObserver` | `true` | |
| `CSS.supports('display', 'grid')` | `true` | |
| `CSS.supports('--x', '1')` | `true` | CSS custom properties supported |
| `requestFullscreen` / `webkitRequestFullscreen` | `true` / `true` | |
| `fullscreenEnabled` / `webkitFullscreenEnabled` | `true` / `true` | |
| `navigator.requestMediaKeySystemAccess` (EME) | `true` | API present (individual DRM key systems not yet probed) |
| `typeof window.open` | `"function"` | Available (popup behavior not yet tested) |
| `window.name` / `document.referrer` | `""` / `""` | Clean launch context |

---

## 4. Video Codec & MSE Support

### `<video>.canPlayType(...)`
| Format / MIME | Result |
| :--- | :--- |
| H.264 Baseline (`video/mp4; codecs="avc1.42E01E"`) | **`probably`** |
| HEVC (`video/mp4; codecs="hvc1.1.6.L93.B0"`) | **`probably`** |
| VP9 (`video/webm; codecs="vp9"`) | **`probably`** |
| HLS (`application/vnd.apple.mpegurl`) | **`maybe`** *(test real `.m3u8` vs `hls.js` over MSE in Phase 2)* |

### MediaSource Extensions (`window.MediaSource` = `true`)
| Format / MIME | `MediaSource.isTypeSupported(...)` |
| :--- | :---: |
| H.264 Baseline + AAC (`avc1.42E01E, mp4a.40.2`) | **`true`** |
| H.264 High/1080p + AAC (`avc1.640028, mp4a.40.2`) | **`true`** |
| VP9 + Opus (`video/webm; codecs="vp9, opus"`) | **`true`** |
| HEVC (`video/mp4; codecs="hev1.1.6.L93.B0"`) | **`true`** |

---

## 5. Storage & Cookie Persistence

Verified across **5 launches** (Browser `v1` → Browser `v2` → App Tile `v2` × 3):
- **`localStorage` (`devprobe_first_seen`):** **PERSISTED** (`2026-12-28T15:50:33.112Z` written in `v1` Browser, read back identically on `v2` Browser and all 3 `v2` App Tile launches).
- **Cookie (`devprobe_cookie=1; max-age=604800; path=/`):** **PERSISTED** (`previousCookie: "1"` on every relaunch in both Browser and App Tile).
- **Bonus takeaway:** TV Browser and `hisense://debug` App Tile share the same origin storage/cookie jar on Odin.

---

## 6. `Hisense_*` / VIDAA JavaScript APIs

### Direct Calls & Existence Checks
- `Hisense_GetFirmWareVersion()`: `"V0000.01.00U.M1129"`
- `Hisense_GetChipSetName()`: `"NT72671D"`
- `Hisense_GetCountryCode()`: `"NGA"`
- `Hisense_GetModelName()`: `"50A66GAVT_0002"`
- `Hisense_GetOSVersion()`: `"U5.1"`
- `Hisense_GetApiVersion()`: `"2.0"`
- `Hisense_GetCurrentBrowser()`: `"odin"`
- `Hisense_GetPanelResolution()`: `"UHD"`
- `Hisense_GetResolution()`: `"0,0,0,0"`
- `Hisense_Get4KSupportState()`: `true`
- `Hisense_GetSupportForAtmos()`: function exists, returned `undefined` (no error)
- `Hisense_GetDeviceID()`: function exists (`[REDACTED]`)
- `Hisense_GetDeviceInfo()`: returned full JSON object (fields listed in §1, IDs redacted)
- `Hisense_installApp`: **`undefined`**
- `Hisense_uninstallApp`: **`undefined`**
- `Hisense_getAppVersion`: **`undefined`**

### Captured `window` Globals Matching `/hisense|vidaa/i` (capped at 60)
`Hisense (object)`, `Hisense_GetApiVersion (function)`, `Hisense_GetDeviceInfo (function)`, `Hisense_GetCurrentBrowser (function)`, `Hisense_GetDeviceID (function)`, `Hisense_GetFirmWareVersion (function)`, `Hisense_GetDeviceCode (function)`, `Hisense_GetVersionStatus (function)`, `Hisense_GetSupportForAtmos (function)`, `Hisense_GetChipSetName (function)`, `Hisense_GetSerialType (function)`, `Hisense_GetAdsID (function)`, `Hisense_GetCustomerID (function)`, `Hisense_GetEulaAdEnable (function)`, `Hisense_GetAdTargetEnable (function)`, `Hisense_GetOSVersion (function)`, `Hisense_GetCountryCode (function)`, `Hisense_Get4KSupportState (function)`, `Hisense_GetNetStatus (function)`, `Hisense_GetNetType (function)`, `Hisense_GetRegion (function)`, `Hisense_GetPanelResolution (function)`, `Hisense_GetVolume (function)`, `Hisense_GetMute (function)`, `Hisense_GetPictureMode (function)`, `Hisense_GetResolution (function)`, `Hisense_GetMenuLanguageCode (function)`, `Hisense_GetLocaleLanguage (function)`, `Hisense_GetCCModeStatus (function)`, `Hisense_GetHighContrastMenuStatus (function)`, `Hisense_GetFeatureCode (function)`, `Hisense_GetCapabilityCode (function)`, `Hisense_GetIsHotelMode (function)`, `Hisense_RegisterObserver (function)`, `Hisense_UnregisterObserver (function)`, `Hisense_GetBrand (function)`, `Hisense_GetSupportForHDR (function)`, `Hisense_GetSupportForDolbyAtmos (function)`, `Hisense_GetSupportForHDRInfo (function)`, `Hisense_GetPlayerFeatureInfo (function)`, `Hisense_GetModelName (function)`, `Hisense_GetDebugLevelForHisenseUI (function)`, `Hisense_GetTvLogo (function)`, `Hisense_GetTTSEnable (function)`, `Hisense_GetTTSLanguage (function)`, `Hisense_GetTimeZone (function)`, `Hisense_GetPictureModeList (function)`, `Hisense_ShowPasswordDialog (function)`, `Hisense_GetParentalControlEnabled (function)`, `Hisense_GetParentalControlPincode (function)`, `Hisense_GetRatingEnable (function)`, `Hisense_GetTvRating (function)`, `Hisense_GetTvChildrenRating (function)`, `Hisense_GetMovieRating (function)`, `Hisense_GetCanEngRating (function)`, `Hisense_GetCanFreRating (function)`, `Hisense_GetParentControls (function)`, `Hisense_GetVideoDescriptionStatus (function)`, `Hisense_GetAudioMenuPromptStatus (function)`, `Hisense_GetMuteStatus (function)`.

---

## 7. Remote-Control `keyCode` Map (Captured in Installed App Tile)

All **51** `keydown` events captured from `Odin/74.3729.2.10` (27 unique keys):

| `keyCode` / `which` | `event.key` | `event.code` | Count | Likely Physical Button / Notes |
| :---: | :--- | :--- | :---: | :--- |
| `8` | `Backspace` | `Backspace` | 2 | **Back / Return** — confirmed **stayed open** *(sent via `sendBeacon` as `text/plain`)* |
| `13` | `Enter` | `Enter` | 1 | **OK / Select** |
| `19` | `Pause` | `Pause` | 2 | **Pause** |
| `37` | `ArrowLeft` | `ArrowLeft` | 1 | **Left** |
| `38` | `ArrowUp` | `ArrowUp` | 1 | **Up** |
| `39` | `ArrowRight` | `ArrowRight` | 1 | **Right** |
| `40` | `ArrowDown` | `ArrowDown` | 6 | **Down** *(supports key-repeat when held)* |
| `48` | `0` | `Digit0` | 2 | Digit `0` |
| `49` | `1` | `Digit1` | 2 | Digit `1` |
| `50` | `2` | `Digit2` | 2 | Digit `2` |
| `51` | `3` | `Digit3` | 2 | Digit `3` |
| `52` | `4` | `Digit4` | 2 | Digit `4` |
| `53` | `5` | `Digit5` | 2 | Digit `5` |
| `54` | `6` | `Digit6` | 2 | Digit `6` |
| `55` | `7` | `Digit7` | 2 | Digit `7` |
| `56` | `8` | `Digit8` | 1 | Digit `8` |
| `57` | `9` | `Digit9` | 2 | Digit `9` |
| `403` | `Unidentified` | `""` | 2 | **Red** *(standard HbbTV `VK_RED`)* |
| `404` | `Unidentified` | `""` | 2 | **Green** *(standard HbbTV `VK_GREEN`)* |
| `405` | `Unidentified` | `""` | 2 | **Yellow** *(standard HbbTV `VK_YELLOW`)* |
| `406` | `Unidentified` | `""` | 2 | **Blue** *(standard HbbTV `VK_BLUE`)* |
| `412` | `MediaRewind` | `MediaRewind` | 2 | **Rewind** |
| `413` | `MediaStop` | `MediaStop` | 2 | **Stop** |
| `415` | `MediaPlay` | `MediaPlay` | 2 | **Play** |
| `417` | `MediaFastForward` | `MediaFastForward` | 2 | **Fast Forward** |
| `457` | `Unidentified` | `""` | 1 | **INFO** (standard HbbTV `VK_INFO`) |
| `460` | `Unidentified` | `""` | 2 | **SUBTITLE** *(now verified in `logs/probe-events.jsonl`)* |
| `501` | `Unidentified` | `""` | 1 | **CH LIST** |
| *(system)* | — | — | 0 | **Exit** — system-handled; exits `DevProbe` back to the TV Apps launcher |

**Back-key (`keyCode 8` / `Backspace`) & Exit behavior (confirmed):**
- **`Back` (`Backspace`, `keyCode 8`)** **leaves the app open**—it does **not** close `DevProbe`.
- **`Exit`** is the button that closes `DevProbe` and returns to the Apps launcher (no `keydown` event captured before exit).
- In Phase 2, bind `keyCode === 8` (and fallback `461` / `27` / `10009`) explicitly for in-app back navigation (`preventDefault()` when navigating internal views), and let `Exit` behave as the native app-close button.

---

## 8. Debugging, Deployment & Caching Workflow

- **`hisense://debug` (`Quick Deploy`):** Working (`Add Apps` → `*AppName`, `*App Url`, `*Resolution: 720` → `Install`).
- **Dev server:** `node server.mjs` bound to `0.0.0.0:8088` (port `8080` was occupied by local `httpd.exe`). Current Wi-Fi profile (`MichaelHS3 2`, phone hotspot) is `Public`; `node.exe` already has enabled inbound allow rules on `Public`.
- **`DebugOn` / CDP ports (`9226`, `9222`):** **Locked** behind `"Please enter verification code..."` (OK / Close) partner prompt. Ports `9226`/`9222` are **not relied upon**; use `POST /log` (plus on-screen overlay) for runtime debugging.
- **Caching / Live Update Loop:** **Verified working without query-string cache-busting.** With `Cache-Control: no-store, no-cache, must-revalidate` and `Pragma: no-cache`, bumping `v1` → `v2` in `public/index.html` loaded immediately on relaunch in both TV Browser and installed App Tile.
- **Uninstall shortcut (documented for `hisense://debug` apps):** Highlight tile in **My Apps** → press **Red** button (`keyCode 403`).
- **Safety:** Auto Firmware Upgrade should remain disabled on the TV so a silent update doesn't remove `hisense://debug`.

---

## 9. Recommended Target & Build Setup for Phase 2

- **JS target:** **`chrome74`** (Chromium `74.0.3729.108` / Odin `74.3729.2.10`).
  - Safe natively: ES2018 (`const`/`let`, arrow functions, `Promise`, `async`/`await`, `fetch`, `Map`/`Set`, CSS Grid, CSS custom properties, `IntersectionObserver`, `ResizeObserver`).
  - **Transpile if used:** optional chaining (`?.`), nullish coalescing (`??`), `Promise.allSettled`, `Array.prototype.at`, `Object.hasOwn`, class private fields (all post-Chrome 74).
  - For tiny zero-build dev files, ES5 or ES2018 works cleanly; if bundling with Vite/esbuild, set `build.target: 'chrome74'`.
- **Layout sizing:** **Confirmed `*Resolution: 1080` tile** gives **`1280 x 720` CSS px** @ `DPR ≈ 1.5` (`1920 x 1080` backing plane). Always register Phase 2 tiles at `1080` (vs `720` which only gave `853 x 480` CSS px).
- **Streaming:** Prefer **MSE** (`hls.js` if streams are HLS, since `<video>.canPlayType` only reports `"maybe"` for HLS, whereas MSE reports `true` for H.264 Baseline/High, VP9+Opus, and HEVC).
- **Avoid:** Service Workers (`serviceWorker: false`), Chrome-only `window.chrome.*` APIs, and `Hisense_installApp` (`undefined`).
- **Remote input:** Normalize color keys by `keyCode` (`403`-`406`) because `event.key` is `"Unidentified"` and `event.code` is `""`. Support both `MediaPlay` (`415`) and `Pause` (`19`) separately (remote has dedicated keys).
- **Telemetry:** Keep `POST /log` (prefer async `XMLHttpRequest` for normal events, `sendBeacon` + sync XHR fallback for `Backspace`/`keyCode 8`). Note that `sendBeacon` sends `text/plain;charset=UTF-8` unless given a `Blob`, and `server.mjs` already parses JSON safely regardless of `Content-Type`.

---

## 10. Test 3 — Real Playback Benchmark (`public/media-test.html`)

Verified on `Odin/74.3729.2.10` inside the **`*Resolution: 1080` tile** (`1280x720` CSS px @ `DPR ≈ 1.5`, `119` `media_test` telemetry events logged):

| Test | Result | Startup | Resolution / Bitrate | Notes |
| :--- | :---: | :---: | :--- | :--- |
| **`hls.js v1.4.14` (Mux `.m3u8` ABR)** | **PASS (Winner)** | **`2.85s`** | Ramped `L3 (720p)` → **`L4 (1920x1080 @ 6222kbps)`** | Buffered **190s** ahead; fast seeks (0.4s–3s); 1 non-fatal `bufferStalledError` at `t=0` auto-recovered. `<video>` reported `1280x720` even at `L4`. |
| **Native HLS (Mux `.m3u8`)** | PASS *(worse)* | `5.64s` | Stuck at **`848x480`** | `bufferedEnd` stuck at `0`; slow seeks (~8.5s–9.7s). Use only as fallback when CORS blocks `hls.js`. |
| **MP4 (`vjs.zencdn.net/v/oceans.mp4`)** | **PASS** | `1.26s`–`4.47s` | `960x400` | Smooth playback, full `46s` buffer, clean pause/resume/seek. |
| **MP4 (`media.w3.org/.../trailer_hd.mp4`)** | FAIL | — | — | `MediaError code=4` (`NotSupportedError`). `crossorigin="anonymous"` was set on `<video>`—avoid setting `crossorigin` for plain MP4 unless CORS is required. |
| **Fullscreen (`requestFullscreen`)** | **PASS** | — | — | `fullscreenchange` toggled `true` ↔ `false` cleanly while video kept playing seamlessly (`156s → 166s`). |
| **`getVideoPlaybackQuality()`** | N/A | — | — | Returned `null`/`undefined` on `Odin/74` (`droppedFrames`/`totalFrames` unavailable). |
| **Remote Playback Controls** | **PASS** | — | — | `Play (415)`, `Pause (19)`, `RW (412)`, `FF (417)`, `SUBTITLE (460)`, and `Back (8)` (stays open!) all fired and worked cleanly. |

**Bottom-line player architecture for Phase 2:**
- **Tile:** `*Resolution: 1080` (`1280 x 720` CSS px @ `1920x1080` backing UI).
- **Primary engine:** Self-hosted **`hls.js v1.4.14`** over MSE (verified no `?.` / `??`, fast startup, 1080p @ 6.2 Mbps, accurate buffering, snappy seeking).
- **Fallback:** Native `<video src="...">` **without** `crossorigin="anonymous"` for direct MP4 or non-CORS `.m3u8` streams.
- **Avoid:** Relying on `atlantic.bz` directly (renders only background color on `Odin/74`), `getVideoPlaybackQuality()`, or `crossorigin="anonymous"` on non-CORS MP4 URLs.
