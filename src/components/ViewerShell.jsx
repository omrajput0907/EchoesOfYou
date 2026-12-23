import React, { useEffect, useRef, useState } from 'react';
import { buildPhraseEntry, LANGUAGE_MAP, slugify } from '../core/phrases.js';
import { analysisFromLuminanceGrid, analysisFromColorGrid } from '../core/imageProcessor.js';
import { generatePortrait, exportPortraitPNG } from '../core/typographyEngine.js';
import { PortraitCanvasRenderer } from '../core/canvasRenderer.js';
import { CameraDock } from './CameraDock.jsx';
import { GenerationOverlay } from './GenerationOverlay.jsx';
import { HoverLens, updateHoverLensNode, buildHoverLensInfo } from './HoverLens.jsx';

/**
 * Locked View-Only Recipient Experience.
 * Allows viewing, zooming, panning, and hovering ONLY — no upload, edit, crop, or regenerate controls.
 * Optionally exposes PNG export solely if the creator explicitly set `meta.allowDownload = true`.
 */
export function ViewerShell({
  payload,
  gridBytes,
  error,
  loading,
  isPreview = false,
  onExitPreview,
  onNotify
}) {
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);

  const [portrait, setPortrait] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [hintText, setHintText] = useState('Zoom in to explore the words up close.');
  const [hintVisible, setHintVisible] = useState(false);
  const [building, setBuilding] = useState(false);
  const [buildProgress, setBuildProgress] = useState({ pct: 0, label: 'Loading portrait…', sub: '' });
  const dismissedHintRef = useRef(false);
  const hoverLensRef = useRef(null);
  const hoverInfoRef = useRef(null);

  const meta = payload?.meta || {};
  const allowDownload = Boolean(meta.allowDownload);

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const renderer = new PortraitCanvasRenderer(canvasRef.current, {
      onCameraChange: (cam) => {
        setZoomPercent(Math.round(cam.zoomRatio * 100));
        if (!dismissedHintRef.current && cam.zoomRatio > 1.45) {
          dismissedHintRef.current = true;
          setHintVisible(false);
        }
      },
      onHoverWord: (wd, sx, sy) => {
        if (!wd || !rendererRef.current?.portrait) {
          hoverInfoRef.current = null;
          updateHoverLensNode(hoverLensRef.current, null, 0, 0);
          if (!dismissedHintRef.current && (rendererRef.current?.getZoomRatio() || 1) < 1.35) {
            setHintText('Zoom in to explore the words up close.');
            setHintVisible(true);
          } else {
            setHintVisible(false);
          }
          return;
        }
        const info = buildHoverLensInfo(wd, rendererRef.current.portrait, LANGUAGE_MAP);
        hoverInfoRef.current = info;
        updateHoverLensNode(hoverLensRef.current, info, sx, sy);
        const metaEntry = rendererRef.current.portrait.phraseTextsById[wd.phraseId];
        const lang = LANGUAGE_MAP[wd.lang];
        if (metaEntry && lang) {
          setHintText(`${lang.name}: ${metaEntry.text}`);
          setHintVisible(true);
        }
      },
      onHoverMove: (sx, sy) => {
        if (!hoverInfoRef.current) return;
        updateHoverLensNode(hoverLensRef.current, hoverInfoRef.current, sx, sy);
      }
    });
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!payload || !gridBytes || !rendererRef.current) return undefined;
    let cancelled = false;

    const build = async () => {
      setBuilding(true);
      setBuildProgress({ pct: 10, label: 'Composing shared portrait…', sub: 'Weaving typography from light and shadow' });
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
        }
        const isRgb = gridBytes.length === payload.grid.w * payload.grid.h * 3;
        const analysis = isRgb
          ? analysisFromColorGrid(payload.grid.w, payload.grid.h, gridBytes)
          : analysisFromLuminanceGrid(payload.grid.w, payload.grid.h, gridBytes);
        const entries = [];
        const src = payload.sourceLang || 'en';
        const orig = buildPhraseEntry(src, payload.phrase, true);
        if (orig) entries.push(orig);

        if (payload.settings?.multilingual !== false && payload.translations) {
          const allowed = Array.isArray(payload.enabledLanguages) && payload.enabledLanguages.length > 0
            ? payload.enabledLanguages
            : Object.keys(payload.translations);
          for (const code of allowed) {
            if (code === src) continue;
            const txt = payload.translations[code];
            if (!txt) continue;
            const entry = buildPhraseEntry(code, txt, false);
            if (entry) entries.push(entry);
          }
        }

        const built = await generatePortrait(
          analysis,
          {
            phraseEntries: entries,
            originalShare: payload.settings?.multilingual === false ? 1.0 : (payload.settings?.originalShare ?? 0.12),
            targetPhrases: payload.settings?.targetPhrases || 11000,
            density: payload.settings?.density || 1.25,
            fontSizeScale: payload.settings?.fontSizeScale || 1.0,
            mode: payload.settings?.mode || 'chiaroscuro',
            colorMode: isRgb && payload.settings?.colorMode !== 'mono' ? 'color' : 'mono',
            seed: payload.settings?.seed || 2026
          },
          (pct, text) => {
            if (!cancelled) setBuildProgress({ pct, label: text, sub: 'View-only interactive edition' });
          }
        );

        if (cancelled || !rendererRef.current) return;
        setPortrait(built);
        rendererRef.current.setPortrait(built, 'fullface');
      } catch (err) {
        if (!cancelled) onNotify(err.message || 'Could not render this shared portrait.', true);
      } finally {
        if (!cancelled) setBuilding(false);
      }
    };

    build();
    return () => { cancelled = true; };
  }, [payload, gridBytes, onNotify]);

  useEffect(() => {
    const onKey = (e) => {
      if (!revealed || !rendererRef.current) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); rendererRef.current.zoomBy(1.3); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); rendererRef.current.zoomBy(1 / 1.3); }
      else if (e.key === '0') rendererRef.current.zoomToFullFace(false);
      else if (e.key === '1') rendererRef.current.zoomToCloseUp(false);
      else if (e.key === 'Escape' && isPreview && onExitPreview) onExitPreview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, isPreview, onExitPreview]);

  const handleReveal = () => {
    setRevealed(true);
    dismissedHintRef.current = false;
    setHintText('Zoom in to explore the words up close.');
    setHintVisible(true);
    rendererRef.current?.zoomToFullFace(false);
  };

  const handleDownload = async () => {
    if (!allowDownload || !portrait || building) return;
    setBuilding(true);
    setBuildProgress({ pct: 10, label: 'Preparing PNG download…', sub: 'Rendering high-resolution typography' });
    try {
      const { blob, width, height } = await exportPortraitPNG(portrait, 3600, (pct, text) => {
        setBuildProgress({ pct, label: text, sub: '3,600 px gallery export' });
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(payload?.phrase || 'shared')}-portrait-${width}x${height}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`Saved ${width}×${height} px PNG.`);
    } catch (err) {
      onNotify(err.message || 'Download failed.', true);
    } finally {
      setBuilding(false);
    }
  };

  if (error) {
    return (
      <div className="viewer-error-screen">
        <div className="landing-overlay__content">
          <p className="eyebrow">LINK UNAVAILABLE</p>
          <h1 className="landing-title">Unable to open portrait.</h1>
          <p className="landing-subtitle">{error}</p>
          <a className="btn btn--primary" href={window.location.pathname}>Create Your Own</a>
        </div>
      </div>
    );
  }

  return (
    <div className={`viewer-root${revealed ? ' state-explore' : ' state-landing'}`}>
      <main className="stage" aria-label="Shared view-only typographic portrait">
        <canvas
          ref={canvasRef}
          className="portrait-canvas"
          tabIndex={0}
          aria-label="Interactive shared typographic portrait — hover, zoom, and pan to explore"
          onContextMenu={(e) => {
            if (!allowDownload) e.preventDefault();
          }}
        />
        <GenerationOverlay
          visible={loading || building}
          progress={loading ? 30 : buildProgress.pct}
          label={loading ? 'Opening shared portrait…' : buildProgress.label}
          sub={loading ? 'Decoding view-only payload' : buildProgress.sub}
        />
      </main>

      {!revealed && !loading && !building && portrait && (
        <section className="landing-overlay viewer-dedication">
          <div className="landing-overlay__scrim" aria-hidden="true" />
          <div className="landing-overlay__content">
            <p className="eyebrow landing-stagger">
              {meta.to ? `FOR ${meta.to.toUpperCase()}` : 'SHARED PORTRAIT'}
            </p>
            <h1 className="landing-title landing-stagger">
              {payload?.phrase ? `“${payload.phrase}”` : 'Every word leads to you.'}
            </h1>
            {meta.note && (
              <p className="landing-subtitle viewer-note landing-stagger">{meta.note}</p>
            )}
            {meta.from && (
              <p className="viewer-from landing-stagger">— {meta.from}</p>
            )}
            <div className="landing-actions landing-stagger">
              <button type="button" className="btn btn--primary" onClick={handleReveal}>
                <span>Reveal Portrait</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>
            <p className="landing-footnote landing-stagger">
              View &amp; hover only &middot; Hover words to illuminate &middot; Zoom in to explore every word
            </p>
          </div>
        </section>
      )}

      <header className="hud-top">
        <div className="hud-top__left">
          <div className="brand-btn viewer-brand">
            <span className="brand-btn__dot" aria-hidden="true" />
            <span className="brand-btn__title">
              {meta.to ? `For ${meta.to}` : 'Shared Portrait'}
            </span>
          </div>
          {portrait && (
            <div className="telemetry-pill">
              <span>{portrait.totalPhraseCount.toLocaleString()}</span>
              <span className="telemetry-pill__label">phrases</span>
              <span className="telemetry-pill__sep">&middot;</span>
              <span>{portrait.activeLanguageCount} lang{portrait.activeLanguageCount === 1 ? '' : 's'}</span>
            </div>
          )}
        </div>

        <div className="hud-top__right">
          {isPreview && (
            <button type="button" className="hud-btn" onClick={onExitPreview}>
              <span>Exit Preview</span>
            </button>
          )}
          <div className="view-only-pill" title="This link is view, zoom, pan, and hover only">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>View Only</span>
          </div>
          {allowDownload && (
            <button type="button" className="hud-btn hud-btn--accent" onClick={handleDownload}>
              <span>Save PNG</span>
            </button>
          )}
        </div>
      </header>

      <div className={`hint-banner${hintVisible ? ' is-visible' : ''}`} role="status" aria-live="polite">
        <span className="hint-banner__pulse" aria-hidden="true" />
        <span>{hintText}</span>
      </div>

      <HoverLens ref={hoverLensRef} />

      <CameraDock
        zoomPercent={zoomPercent}
        showRegenerate={false}
        onZoomOut={() => rendererRef.current?.zoomBy(1 / 1.32)}
        onZoomIn={() => rendererRef.current?.zoomBy(1.32)}
        onTogglePreset={() => rendererRef.current?.toggleZoomPreset()}
        onFullFace={() => {
          dismissedHintRef.current = true;
          setHintVisible(false);
          rendererRef.current?.zoomToFullFace(false);
        }}
        onCloseUp={() => rendererRef.current?.zoomToCloseUp(false)}
        onReset={() => rendererRef.current?.resetView()}
      />
    </div>
  );
}
