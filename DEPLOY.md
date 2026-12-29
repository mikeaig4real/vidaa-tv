# Deployment & Backend Setup (`VIDAA TV`)

## 1. Free TMDB v3 API Key (60 seconds)
1. Sign up / log in at `https://www.themoviedb.org/signup`.
2. Go to **Settings → API** (`https://www.themoviedb.org/settings/api`).
3. Request a **Developer** API key (personal/non-commercial use).
4. Copy the **API Key (v3 auth)** string.
5. **Do not commit it to git.** Either:
   - Enter it inside the TV app under **Settings → TMDB v3 API key** (stored only in TV `localStorage`), **OR**
   - For local dev only, copy `.env.example` → `.env.local` and paste `VITE_TMDB_API_KEY=<key>`.

---

## 2. Dual Media Backends (Switchable in Settings & Player Drawer)

### Option A — Local `media/` Folder (`server.mjs`)
- Drop `.mp4`, `.webm`, `.mkv`, `.mov`, or `.m3u8` files into **`media/`** (git-ignored).
- `server.mjs` exposes:
  - `GET /api/media` — JSON list of local files.
  - `GET /media/<filename>` — HTTP **Range (`206 Partial Content`)** seeking stream.
- In **Settings → Default playback backend**, choose **`Local server.mjs (media/)`** (or switch live per title inside Player → **Settings → Source / Server**).

### Option B — Jellyfin Server
- In **Settings**, enter:
  - **Jellyfin server URL** (e.g. `http://192.168.1.50:8096`)
  - **Jellyfin API key** (optional; stored only in TV `localStorage`)
- Switch **Catalog source** to **`Auto`** or **`Jellyfin`**.
- Movies automatically expose **two** playback options inside **Source / Server**:
  - `Jellyfin (HLS Transcode)` (`hls.js` adaptive)
  - `Jellyfin (Direct Play)` (original file stream)

*(Note: when hosting `dist/` on HTTPS Cloudflare/GitHub Pages, browsers/Odin may block `http://` LAN Jellyfin calls as mixed content unless your Jellyfin server uses HTTPS/reverse proxy or the app itself is loaded over HTTP from `server.mjs`.)*

---

## 3. Redundant Free Static Hosting (TV works when laptop is off)

### Cloudflare Pages (Primary)
1. Push this repo to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. `public/_headers` is automatically picked up (`no-store` on `/index.html`, immutable cache on `/assets/*`).
5. Register your Cloudflare Pages URL in `hisense://debug` with **`*Resolution: 1080`**.

### GitHub Pages (Redundant Mirror)
1. In your GitHub repo → **Settings → Pages → Source: GitHub Actions**.
2. Push to `main` — [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds `dist/` with `VITE_BASE=./` and publishes automatically.
3. Keep the GitHub Pages URL as a backup bookmark or secondary `hisense://debug` tile.

> **Security:** Never put private Jellyfin API keys or personal TMDB keys into GitHub Secrets / public `VITE_*` build env vars for public repos — enter them directly inside **Settings** on the TV so they stay strictly in `localStorage`.
