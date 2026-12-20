# Technical Documentation — React Multilingual Typographic Portrait & View-Only Sharing

Complete reference for the React 18 + Vite architecture, core image-to-typography engine, multilingual translation pipeline, and privacy-safe view-only sharing system.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Creator vs. Recipient Flow](#2-creator-vs-recipient-flow)
3. [Core Modules (`src/core/`)](#3-core-modules-srccore)
4. [React Components (`src/components/`)](#4-react-components-srccomponents)
5. [Share API & Server (`shareStore.mjs`, `server.mjs`)](#5-share-api--server-sharestoremjs-servermjs)
6. [Core Algorithm Deep Dive](#6-core-algorithm-deep-dive)
7. [Rendering & Performance](#7-rendering--performance)
8. [Limits, Defaults & Security Notes](#8-limits-defaults--security-notes)

---

## 1. Architecture Overview

The UI is built with **React 18 + Vite 6**, while the heavy image processing, layout generation, and 60 FPS Canvas rendering live in pure ES modules under `src/core/` driven via React refs so animations never trigger React re-renders.

```mermaid
flowchart LR
    App["src/App.jsx"] -->|"/?v=... or /#view=..."| Viewer["ViewerShell.jsx (View-Only)"]
    App -->|"Default route"| Studio["CreatorStudio"]
    Studio --> Landing["LandingOverlay"]
    Studio --> Hud["TopHud + CameraDock"]
    Studio --> Drawer["ControlsDrawer"]
    Studio --> Crop["CropModal"]
    Studio --> Share["ShareModal"]
    Share --> Codec["core/shareCodec.js"]
    Codec -->|"Short link"| Api["/api/shares (shareStore.mjs)"]
    Codec -->|"Portable link"| Hash["URL #view= (deflate-raw)"]
    Studio --> Engine["core/typographyEngine.js"]
    Viewer --> Engine
    Viewer --> ImgProc["core/imageProcessor.js"]
    Studio --> ImgProc
    Studio --> Trans["core/translator.js"]
    Engine --> Phrases["core/phrases.js"]
    Renderer["core/canvasRenderer.js"] --> Engine
    Studio --> Renderer
    Viewer --> Renderer
```

---

## 2. Creator vs. Recipient Flow

```mermaid
flowchart TD
    Open["User opens app URL"] --> Check{"detectIncomingShare()"}
    Check -->|"No ?v= or #view="| Creator["CreatorStudio (full editing)"]
    Check -->|"Has ?v=id or #view=token"| Load["loadSharedPortrait()"]
    Load --> Reconstruct["analysisFromLuminanceGrid()"]
    Reconstruct --> GenV["generatePortrait() (deterministic seed)"]
    GenV --> Ded["Opening Dedication Card (For / Note / From)"]
    Ded --> Reveal["Reveal Portrait -> View, Zoom, Pan & Hover ONLY"]

    Creator --> ShareClick["Click Share -> ShareModal"]
    ShareClick --> Pack["buildSharePayload() (70×88 quantized delta-deflate grid)"]
    Pack --> ShortOrPort{"Server /api/shares available?"}
    ShortOrPort -->|"Yes"| Short["/?v=8-char-id"]
    ShortOrPort -->|"No (static host)"| Port["/#view=compressed-token"]
```

---

## 3. Core Modules (`src/core/`)

### `phrases.js`
- `MAX_TEXT_LENGTH = 60`, `MAX_TXT_FILE_BYTES = 64 KB`.
- `LANGUAGES` / `LANGUAGE_MAP`: metadata for `en`, `hi`, `gu`, `fr`, `es`, `ja`, `ko`, `it`, `de`, `ar` including `bcp47`, `fontStack`, `rtl`, `complexScript`, `charLevel`, and `scriptRegex`.
- `detectLanguageCode(text)`: detects source script via Unicode ranges.
- `isRtlText(text, langCode)`: detects RTL scripts.
- `sanitizeUserText(raw, maxLen)`: removes control chars, collapses whitespace, and snaps over-length text to a word boundary.
- `tokenizeText(text, langCode)`: splits on whitespace or chunks spaceless CJK into 2–3 char units.
- `buildPhraseEntry(langCode, rawText, isOriginal)`: produces the phrase entry consumed by `typographyEngine.js`.
- `buildFont(weight, sizePx, langCode, fontStackOverride)`: builds valid Canvas CSS font strings.
- `slugify(text)`: creates safe filenames for PNG downloads.

### `translator.js`
- `readTextFile(file)`: validates `.txt` / `<= 64 KB`, reads UTF-8, and sanitizes to `60` chars.
- `isValidTranslation(...)`: rejects empty strings, URLs/HTML, untranslated echoes, wrong-script matches, and noisy Latin runs inside Indic/CJK/Arabic text.
- `pickBestMyMemoryMatch(...)`: prioritizes neural MT (`MT!`), then `responseData.translatedText`, then highest-similarity valid match fallback.
- `translateOne(text, srcCode, targetCode, signal)`: calls MyMemory with a 7.5 s timeout and retries once with a trailing period + full BCP-47 locales.
- `translateAll(sourceText, sourceLang, targetCodes, opts)`: concurrency-3 batch translator with `AbortController` cancellation, live `onUpdate` callbacks, and `localStorage` caching (`tp_translations_v1`).
- `getCachedTranslations(sourceText, sourceLang)`: synchronous cache read.

### `imageProcessor.js`
- `validateImageFile(file)` / `loadImageFromFile(file)`: validates JPG/JPEG/PNG/WEBP (`<= 25 MB`) and decodes cleanly.
- `createDefaultCrop(w, h, preferredAspect)` / `renderCroppedSource(sourceEl, crop, maxAnalysisSide)`: shared crop/pan/zoom/rotation geometry matching `CropModal`.
- `analyzeImage(sourceEl, crop, options)`: grayscale (ITU-R BT.709), 2%–98.5% auto-levels, dual-scale unsharp mask, Sobel edge magnitude, midtone lift (`0.76` gamma in Chiaroscuro), contrast pivot, elliptical vignette, and smoothed density map.
- `downsampleLuminanceGrid(analysis, maxSide)`: produces a compact `Uint8Array` luminance grid (never includes raw color photo pixels) for sharing.
- `analysisFromLuminanceGrid(w, h, bytes)`: bilinearly upsamples the shared intensity grid back into a full `analysis` object with Sobel edges and density map for deterministic portrait reconstruction.

### `typographyEngine.js`
- `TILE_SIZE = 400`, `WORLD_TARGET_AREA = 9_600_000`.
- `measureAveragePhraseRatio(entries, originalShare)`: measures true width-to-fontSize ratio across active languages so both 1-word phrases and 60-character phrases calibrate accurately.
- `generatePortrait(analysis, config, onProgress)`: binary-searches `baseFontSize` (`2.8`–`44.0 px`) to guarantee `>= targetPhrases` (`5,000`–`12,000`), running up to 3 tightening passes if needed.
- `layoutPortraitPass(...)`: dual-cursor (`xTop`, `xBot`) band packer—larger single rows in light areas, two tightly stacked smaller sub-rows in darker areas, per-character luminance runs for non-complex scripts, unbroken shaping + RTL order for complex scripts, and `400×400` spatial tile indexing.
- `getInkColor(tone, readabilityLift, glowAmount)`: monochrome `rgba()` with zoom-aware shadow readability lift.
- `drawWord(...)`: shared vector rendering primitive used by tile caching, live vector zoom-in, hover redraws, and PNG export.
- `exportPortraitPNG(portrait, exportWidth, onProgress)`: chunked vector rendering to PNG `Blob` at `2400`, `3600`, or `4800` px wide.

### `canvasRenderer.js`
- `PortraitCanvasRenderer`: manages high-DPI canvas sizing (`ResizeObserver`), `fitScale`/`closeUpScale` bounds, smooth camera easing, cursor-anchored wheel/pinch zoom, pan inertia, double-click preset toggle, cached tile blitting, dirty-tile live redraw for zero-ghost hover glow & repulsion, live vector `fillText` switching when `scale * dpr > 1.18`, and demand-driven `requestAnimationFrame` that stops at 0% idle CPU.

### `shareCodec.js`
- `buildSharePayload({ analysis, phrase, sourceLang, translations, enabledLanguages, settings, meta })`: downsamples to max `88 px` side, quantizes to 64 levels, delta-encodes horizontally, compresses with browser `CompressionStream('deflate-raw')`, and encodes URL-safe base64url.
- `createShortShareUrl(payload)`: `POST /api/shares` → `/?v=<8-char-id>`.
- `createPortableShareUrl(payload)`: compresses full payload into `/#view=<base64url>` (zero backend required; ~5.5 KB typical URL).
- `detectIncomingShare()` / `loadSharedPortrait(ref)` / `decodeGridBytes(grid)`: detects and decodes incoming share links cleanly.
- `loadSentShares()` / `saveSentShare()` / `deleteSentShare()`: stores up to 12 recent creator links in `localStorage` (`tp_sent_portraits_v1`).

---

## 4. React Components (`src/components/`)

| Component | Role |
| :--- | :--- |
| `LandingOverlay.jsx` | Pure-black entry screen with 60-char phrase input, live counter, `.txt` upload button, photo upload, and generate CTA. |
| `TopHud.jsx` | Creator navigation bar: home, phrase/language telemetry pill, Upload, Controls, **Share**, Export PNG. |
| `CameraDock.jsx` | Bottom zoom/view bar (`−`, `%`, `+`, `Full Face`, `Close-Up`, `Reset`, optional `Regenerate`). |
| `ControlsDrawer.jsx` | Slide-over studio panel for photo actions, phrase editing, 10-language translation editor (`Translate All` + `Original Language Share`), tone mode, sliders, hover toggle, export width, and stats. |
| `CropModal.jsx` | Interactive grayscale crop preview with drag-pan, scroll/slider zoom, `4:5`/`3:4`/`1:1`/`Original`, and 90° rotation. |
| `ShareModal.jsx` | Creates view-only links (`Short Link` with automatic `Portable` fallback), recipient/sender/dedication inputs, `Allow PNG Download` toggle (default OFF), Copy, Native Share, **Preview as Recipient**, and Sent Links history. |
| `ViewerShell.jsx` | Dedicated locked view-only shell shown for `?v=`, `#view=`, or creator preview: opening dedication card, `View Only` lock pill, hover/zoom/pan ONLY, right-click suppressed when download is off, and optional `Save PNG` solely when explicitly allowed. |
| `GenerationOverlay.jsx` | Translucent progress bar shown during translation, generation, and export. |
| `ToastContainer.jsx` | Non-blocking toast notification stack. |

---

## 5. Share API & Server (`shareStore.mjs`, `server.mjs`)

Used automatically in `npm run dev`, `npm run preview` (via `vite.config.js` middleware), and production `npm start` (`node server.mjs`):

- `GET /api/health` → `{ ok: true, shareApi: true }`
- `POST /api/shares` → validates payload schema (`<= 180 KB`, grid dims `16`–`180`, clipped strings), stores sanitized JSON under `.shares/<8-char-crypto-id>.json`, returns `201 { id }`.
- `GET /api/shares/:id` → validates ID against `/^[A-Za-z0-9_-]{6,24}$/` (prevents path traversal), returns saved payload (`404` if missing).
- SPA fallback in `server.mjs` serves `dist/index.html` for `/?v=<id>` routes.

---

## 6. Core Algorithm Deep Dive

1. **Grayscale, unsharp mask, Sobel & vignette** shape facial contrast while fading distracting backgrounds into pure black.
2. **Dual-cursor packing (`xTop`, `xBot`)** puts larger single-row phrases on bright regions (forehead, cheeks, nose bridge) and two tightly stacked smaller phrases on dark regions (hair, eyes, eyebrows, nostrils, lip crease).
3. **Optical density compensation** keeps luminance smooth across single-row ↔ dual-subrow transitions.
4. **Adaptive per-character runs** draw smooth words in one call and split high-contrast words into kernel-accurate luminance runs (Indic/Arabic remain unbroken per word for proper shaping and RTL order).

---

## 7. Rendering & Performance

- Single HTML5 `<canvas>` with zero DOM word bloat.
- Cached `400×400` offscreen tiles when zoomed out; dirty-tile live redraw prevents hover ghosting.
- Live vector `fillText` automatically engages when `scale * dpr > 1.18` so deep close-ups stay razor sharp.
- `requestAnimationFrame` halts cleanly when camera and hover springs settle.

---

## 8. Limits, Defaults & Security Notes

- **Photo formats:** `JPG`, `JPEG`, `PNG`, `WEBP` (`<= 25 MB`).
- **Phrase limit:** `60` characters (`.txt` files `<= 64 KB`).
- **Repetitions:** `5,000`–`12,000` (default `6,500`).
- **Original share:** `10%`–`100%` (default `25%`, multilingual `ON`).
- **View-only honesty note:** View-only mode removes all editing, uploading, cropping, controls, regeneration, and (by default) PNG download UI, and never sends the original photograph over the link. As with any web page, a recipient can still capture a screenshot of what is displayed on their own screen.
- **XSS safety:** Recipient names, sender names, dedication notes, and translated phrases are rendered exclusively as React text nodes and Canvas `fillText` calls (never `innerHTML` or `dangerouslySetInnerHTML`).
- **Path safety:** Share IDs are strictly regex-validated and path-checked against `.shares/`.
