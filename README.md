# Every Word Leads to You — Interactive Multilingual Typographic Portrait

A **React 18 + Vite** interactive web application powered by the HTML5 Canvas API that transforms any uploaded photograph into a recognizable human portrait constructed **entirely from repeated, multilingual typography** — and lets you **send a view-only link** to someone else so they can only view, zoom, pan, and hover over the portrait.

---

## Key Features

- **Pure Typography Portrait Engine** — Converts uploaded photos into numerical brightness, contrast, and edge-magnitude maps. The original photo is never displayed behind the text or included in share links.
- **Custom Phrase & `.txt` Upload (60-character limit)** — Type your own short phrase or upload/drop a `.txt` file (`<= 64 KB`, trimmed cleanly to `60` characters at a word boundary).
- **Multilingual Translation (10 Languages)** — Translates your exact phrase across **English, Hindi, Gujarati, French, Spanish, Japanese, Korean, Italian, German, and Arabic** using the free, keyless MyMemory API, with Unicode script validation, `localStorage` caching, and editable per-language fields.
- **View-Only Shareable Links (`Share` Modal)**
  - Add an optional **recipient name**, **sender name**, and **dedication note** shown on the opening reveal card.
  - **Short Link (`/?v=<id>`)** powered by the built-in `/api/shares` endpoint (Vite dev/preview and `npm start`).
  - **Portable Link (`/#view=<payload>`)** compressed directly into the URL hash using delta-filtered `deflate-raw` — works on any static host with zero backend (automatic fallback if no share server is available).
  - **View & Hover Only by default** — Recipients cannot upload, edit text, crop, open controls, or regenerate; PNG download is **OFF** unless explicitly enabled.
  - **Privacy-safe** — Only a compact quantized grayscale intensity map (`70×88`), phrase, translations, and settings are shared — **never** the original photograph.
  - Includes **Copy Link**, **Native Share**, **Preview as Recipient**, and **Recent Sent Links** history.
- **Guaranteed `5,000+` Repetitions & Dual-Density Packing** — Auto-calibrates font size for any phrase length (1 word to 60 characters), supports up to `12,000` repetitions, and bifurcates darker facial regions into two tightly stacked smaller sub-rows.
- **Smooth Camera & Hover Interactions** — Close-up reveal transitioning smoothly to the full face, cursor-anchored wheel/pinch zoom, drag-pan with inertia, double-click zoom toggle, spring-damped hover glow & repulsion, and zoom-aware shadow readability lift.
- **High-Resolution PNG Export** — Pure vector canvas export at `2400 px`, `3600 px`, or `4800 px` wide.

---

## Quick Start

```bash
npm install
npm run dev
```

For production with short share links (`/api/shares`):

```bash
npm run build
npm start
```

Open `http://127.0.0.1:4173/`.

> Deploying purely statically (GitHub Pages, Netlify, Vercel)? Run `npm run build` and deploy `dist/`. Share links automatically fall back to **Portable `#view=` links** with zero backend needed.

---

## How to Use

### Creator Mode
1. Enter your phrase (up to **60 characters**) or upload/drop a `.txt` file.
2. Upload/drop a photograph (`JPG`, `JPEG`, `PNG`, or `WEBP`, max `25 MB`).
3. Crop, zoom, rotate, and pick an aspect ratio, then click **Generate Portrait**.
4. Zoom, pan, hover, and refine settings in **Controls** (languages, translations, tone mode, repetitions, density, font size, contrast, sharpness, vignette).
5. Click **Share** to generate a **view-only link** (or **Export PNG** to download).

### Recipient Mode (Shared Link)
1. Open the received `/?v=<id>` or `/#view=<payload>` link.
2. View the dedication card and click **Reveal Portrait**.
3. Hover over words to illuminate them and reveal their language/translation; zoom out to see the full face. Editing, uploading, and controls are completely removed.

### Keyboard Shortcuts

| Key | Creator Mode | View-Only Mode |
| :--- | :--- | :--- |
| `+` / `=` | Zoom in | Zoom in |
| `-` / `_` | Zoom out | Zoom out |
| `0` | Fit full face | Fit full face |
| `1` | Zoom to close-up | Zoom to close-up |
| `R` | Regenerate portrait | Disabled |
| `Esc` | Close modal / drawer | Exit creator preview (if previewing) |

---

## Project Structure

```text
.
├── index.html                    # Vite HTML entry + Google Fonts
├── package.json                  # React 18 + Vite 6 scripts & dependencies
├── vite.config.js                # Vite config + /api/shares dev/preview middleware
├── shareStore.mjs                # File-backed privacy-safe share API handler
├── server.mjs                    # Production HTTP server serving dist/ + /api/shares
├── src/
│   ├── main.jsx                  # React root mount
│   ├── App.jsx                   # CreatorStudio + automatic shared-link routing
│   ├── styles.css                # Monochrome design system, ShareModal & ViewerShell styles
│   ├── core/
│   │   ├── phrases.js            # Language registry, 60-char sanitizer & tokenizer
│   │   ├── translator.js         # .txt loader, MyMemory API client, validation & cache
│   │   ├── imageProcessor.js     # Image analysis + luminance grid downsample/reconstruct
│   │   ├── typographyEngine.js   # Dynamic calibration, dual-cursor packing & PNG export
│   │   ├── canvasRenderer.js     # High-DPI tiled + live-vector Canvas renderer
│   │   └── shareCodec.js         # Delta+deflate share encoder, URL detector & history
│   └── components/
│       ├── LandingOverlay.jsx
│       ├── TopHud.jsx
│       ├── CameraDock.jsx
│       ├── ControlsDrawer.jsx
│       ├── CropModal.jsx
│       ├── ShareModal.jsx        # Create, copy, preview & manage view-only links
│       ├── ViewerShell.jsx       # Locked recipient view-and-hover-only experience
│       ├── GenerationOverlay.jsx
│       └── ToastContainer.jsx
├── README.md
└── DOCUMENTATION.md              # Full technical reference
```

---

## Supported Languages

English, Hindi (`hi`), Gujarati (`gu`), French (`fr`), Spanish (`es`), Japanese (`ja`), Korean (`ko`), Italian (`it`), German (`de`), and Arabic (`ar`, RTL).

> **Note:** Auto-translation uses the free public MyMemory API (no API key). If any language returns an awkward crowdsourced match, you can edit it directly in **Controls → Translate Across Languages** before regenerating or sharing.

For full architectural details and function-by-function documentation, see **[DOCUMENTATION.md](DOCUMENTATION.md)**.
