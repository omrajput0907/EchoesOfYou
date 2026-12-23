import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_TEXT_LENGTH,
  LANGUAGES,
  LANGUAGE_MAP,
  PRIORITY_LANGUAGE_CODES,
  ALL_LANGUAGE_CODES,
  detectLanguageCode,
  sanitizeUserText,
  buildPhraseEntry,
  slugify
} from './core/phrases.js';
import { readTextFile, translateAll, getCachedTranslations } from './core/translator.js';
import { lookupPhrasebook } from './core/phrasebook.js';
import { loadImageFromFile, createDefaultCrop, analyzeImage } from './core/imageProcessor.js';
import { generatePortrait, exportPortraitPNG } from './core/typographyEngine.js';
import { PortraitCanvasRenderer } from './core/canvasRenderer.js';
import { detectIncomingShare, loadSharedPortrait, decodeGridBytes } from './core/shareCodec.js';
import { LandingOverlay } from './components/LandingOverlay.jsx';
import { TopHud } from './components/TopHud.jsx';
import { CameraDock } from './components/CameraDock.jsx';
import { ControlsDrawer } from './components/ControlsDrawer.jsx';
import { CropModal } from './components/CropModal.jsx';
import { ShareModal } from './components/ShareModal.jsx';
import { ViewerShell } from './components/ViewerShell.jsx';
import { GenerationOverlay } from './components/GenerationOverlay.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { HoverLens, updateHoverLensNode, buildHoverLensInfo } from './components/HoverLens.jsx';

const INITIAL_SETTINGS = {
  mode: 'chiaroscuro',
  colorMode: 'color',
  targetPhrases: 11000,
  density: 1.25,
  fontSizeScale: 1.0,
  contrast: 1.18,
  detail: 1.05,
  vignette: 0.22,
  multilingual: true,
  originalShare: 0.12,
  hoverEnabled: true,
  exportWidth: 3600
};

export function App() {
  // Check immediately if opened as a shared view-only link (`?v=...` or `#view=...`)
  const incomingRef = useMemo(() => detectIncomingShare(), []);

  // Shared recipient viewer state
  const [sharedState, setSharedState] = useState(() => ({
    loading: Boolean(incomingRef),
    payload: null,
    gridBytes: null,
    error: ''
  }));

  // Creator preview-as-recipient state
  const [previewState, setPreviewState] = useState(null);

  // Toast stack
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(1);
  const notify = useCallback((message, isError = false) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4600);
  }, []);

  // Load incoming shared link if present
  useEffect(() => {
    if (!incomingRef) return undefined;
    let cancelled = false;
    loadSharedPortrait(incomingRef)
      .then(({ payload, gridBytes }) => {
        if (!cancelled) {
          setSharedState({ loading: false, payload, gridBytes, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSharedState({
            loading: false,
            payload: null,
            gridBytes: null,
            error: err.message || 'This shared link could not be loaded.'
          });
        }
      });
    return () => { cancelled = true; };
  }, [incomingRef]);

  // If this URL is a shared link, render STRICT view-only ViewerShell exclusively
  if (incomingRef) {
    return (
      <>
        <ViewerShell
          payload={sharedState.payload}
          gridBytes={sharedState.gridBytes}
          loading={sharedState.loading}
          error={sharedState.error}
          onNotify={notify}
        />
        <ToastContainer toasts={toasts} />
      </>
    );
  }

  return (
    <>
      {previewState ? (
        <ViewerShell
          payload={previewState.payload}
          gridBytes={previewState.gridBytes}
          loading={false}
          error=""
          isPreview
          onExitPreview={() => setPreviewState(null)}
          onNotify={notify}
        />
      ) : (
        <CreatorStudio
          notify={notify}
          onPreviewPayload={async (payload) => {
            try {
              const gridBytes = await decodeGridBytes(payload.grid);
              setPreviewState({ payload, gridBytes });
            } catch (err) {
              notify(err.message || 'Could not open recipient preview.', true);
            }
          }}
        />
      )}
      <ToastContainer toasts={toasts} />
    </>
  );
}

function CreatorStudio({ notify, onPreviewPayload }) {
  const canvasRef = useRef(null);
  const rendererRef = useRef(null);
  const fileInputRef = useRef(null);
  const txtInputRef = useRef(null);
  const landingPhraseRef = useRef(null);
  const drawerPhraseRef = useRef(null);
  const translateAbortRef = useRef(null);
  const sourceUrlRef = useRef(null);
  const dismissedHintRef = useRef(false);
  const hoverLensRef = useRef(null);
  const hoverInfoRef = useRef(null);

  const [view, setView] = useState('landing'); // 'landing' | 'explore'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  const [sourceEl, setSourceEl] = useState(null);
  const [sourceStatusLabel, setSourceStatusLabel] = useState('No photo yet');
  const [crop, setCrop] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [portrait, setPortrait] = useState(null);
  const [seed, setSeed] = useState(2026);

  const [userText, setUserText] = useState('');
  const [phraseError, setPhraseError] = useState(false);
  const [sourceLang, setSourceLang] = useState('en');
  const [translations, setTranslations] = useState({});
  const [langStatus, setLangStatus] = useState({});
  const [enabledLanguages, setEnabledLanguages] = useState(() => LANGUAGES.map((l) => l.code));
  const [settings, setSettings] = useState(INITIAL_SETTINGS);

  const [zoomPercent, setZoomPercent] = useState(100);
  const [hintText, setHintText] = useState('Zoom in to explore the words up close.');
  const [hintVisible, setHintVisible] = useState(false);
  const [progress, setProgress] = useState({ visible: false, pct: 0, label: 'Preparing portrait…', sub: '' });
  const isBusyRef = useRef(false);

  // Refs for latest values inside imperative canvas callbacks
  const viewRef = useRef(view);
  viewRef.current = view;
  const translationsRef = useRef(translations);
  translationsRef.current = translations;
  const langStatusRef = useRef(langStatus);
  langStatusRef.current = langStatus;

  // Initialize high-DPI canvas renderer once
  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const renderer = new PortraitCanvasRenderer(canvasRef.current, {
      onCameraChange: (cam) => {
        setZoomPercent(Math.round(cam.zoomRatio * 100));
        if (viewRef.current === 'explore' && !dismissedHintRef.current && cam.zoomRatio > 1.45) {
          dismissedHintRef.current = true;
          setHintVisible(false);
        }
      },
      onHoverWord: (wd, sx, sy) => {
        if (viewRef.current !== 'explore' || !rendererRef.current?.portrait) {
          hoverInfoRef.current = null;
          updateHoverLensNode(hoverLensRef.current, null, 0, 0);
          return;
        }
        if (wd) {
          const info = buildHoverLensInfo(wd, rendererRef.current.portrait, LANGUAGE_MAP);
          hoverInfoRef.current = info;
          updateHoverLensNode(hoverLensRef.current, info, sx, sy);
          const meta = rendererRef.current.portrait.phraseTextsById[wd.phraseId];
          const lang = LANGUAGE_MAP[wd.lang];
          if (meta && lang) {
            setHintText(`${lang.name}: ${meta.text}`);
            setHintVisible(true);
            return;
          }
        } else {
          hoverInfoRef.current = null;
          updateHoverLensNode(hoverLensRef.current, null, 0, 0);
        }
        if (!dismissedHintRef.current && (rendererRef.current?.getZoomRatio() || 1) < 1.35) {
          setHintText('Zoom in to explore the words up close.');
          setHintVisible(true);
        } else {
          setHintVisible(false);
        }
      },
      onHoverMove: (sx, sy) => {
        if (viewRef.current !== 'explore' || !hoverInfoRef.current) return;
        updateHoverLensNode(hoverLensRef.current, hoverInfoRef.current, sx, sy);
      }
    });
    rendererRef.current = renderer;

    // Wait briefly for web fonts to settle (multi-script font pack)
    if (document.fonts && document.fonts.ready) {
      Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2800))]).then(() => {
        renderer.requestRender();
      });
    }

    return () => {
      renderer.destroy();
      rendererRef.current = null;
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      if (translateAbortRef.current) translateAbortRef.current.abort();
    };
  }, []);

  // Re-attach portrait when returning from Preview as Recipient
  useEffect(() => {
    if (portrait && rendererRef.current && !rendererRef.current.portrait) {
      rendererRef.current.setPortrait(portrait, view === 'explore' ? 'preserve' : 'fullface');
    }
  }, [portrait, view]);

  const updateUserText = useCallback((raw) => {
    const nextText = sanitizeUserText(raw, MAX_TEXT_LENGTH).text;
    const changed = nextText.toLowerCase() !== userText.toLowerCase();
    const detected = detectLanguageCode(nextText);

    setUserText(nextText);
    setSourceLang(detected);
    setPhraseError(false);

    if (changed) {
      if (translateAbortRef.current) {
        translateAbortRef.current.abort();
        translateAbortRef.current = null;
      }
      if (!nextText) {
        setTranslations({});
        setLangStatus({});
        return;
      }
      const cached = getCachedTranslations(nextText, detected);
      const nextTrans = { [detected]: nextText };
      const nextStatus = { [detected]: 'original' };
      const pack = lookupPhrasebook(nextText);
      for (const [k, v] of Object.entries(cached)) {
        if (k !== detected && v) {
          nextTrans[k] = v;
          nextStatus[k] = pack && pack[k] ? 'ok' : 'cached';
        }
      }
      setTranslations(nextTrans);
      setLangStatus(nextStatus);
      setEnabledLanguages((prev) => (prev.includes(detected) ? prev : [...prev, detected]));
    }
  }, [userText]);

  const handleUploadedImageFile = useCallback(async (file) => {
    try {
      const loaded = await loadImageFromFile(file);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = loaded.objectUrl;
      setSourceEl(loaded.image);
      setCrop(createDefaultCrop(loaded.image.naturalWidth, loaded.image.naturalHeight, 0.8));
      setSourceStatusLabel(loaded.name.length > 18 ? `${loaded.name.slice(0, 15)}…` : loaded.name);
      setDrawerOpen(false);
      setShareOpen(false);
      setCropOpen(true);
    } catch (err) {
      notify(err.message || 'Could not load that photograph.', true);
    }
  }, [notify]);

  const handleUploadedTxtFile = useCallback(async (file) => {
    try {
      const result = await readTextFile(file);
      updateUserText(result.text);
      if (result.truncated) {
        notify(`Loaded text (trimmed from ${result.originalLength} to ${result.text.length} chars so it stays clean).`);
      } else {
        notify(`Loaded phrase: “${result.text}”`);
      }
    } catch (err) {
      notify(err.message || 'Could not load that text file.', true);
    }
  }, [notify, updateUserText]);

  // Window drag-and-drop for both photos and .txt files
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');

    const onEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDropActive(true);
    };
    const onOver = (e) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onLeave = (e) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDropActive(false);
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDropActive(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (ext === 'txt' || (file.type && file.type.startsWith('text/plain'))) {
        handleUploadedTxtFile(file);
      } else {
        handleUploadedImageFile(file);
      }
    };

    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleUploadedImageFile, handleUploadedTxtFile]);

  const ensureTranslations = useCallback(async (phrase, srcCode, targetCodes, force = false) => {
    const clean = sanitizeUserText(phrase, MAX_TEXT_LENGTH).text;
    if (!clean) return {};
    const pack = lookupPhrasebook(clean);
    const baseTargets = targetCodes.filter((c) => c !== srcCode);
    // When using a built-in phrasebook word (e.g., "hello", "love"), populate ALL 110+ languages instantly.
    // For unknown custom phrases on initial auto-translate, cap to priority 32 diverse-script languages for speed
    // (unless user explicitly clicks "Translate All" which passes force = true).
    const targets = (!force && !pack && baseTargets.length > 36)
      ? baseTargets.filter((c) => PRIORITY_LANGUAGE_CODES.includes(c))
      : baseTargets;

    const currTrans = { ...translationsRef.current };
    const currStatus = { ...langStatusRef.current };

    if (pack) {
      for (const c of baseTargets) {
        if (pack[c] && !currTrans[c] && currStatus[c] !== 'manual') {
          currTrans[c] = pack[c];
          currStatus[c] = 'ok';
        }
      }
      setTranslations((prev) => ({ ...currTrans, ...prev }));
      setLangStatus((prev) => ({ ...currStatus, ...prev }));
      if (!force) return currTrans;
    }

    const needFetch = targets.filter((c) => force || (!currTrans[c] && currStatus[c] !== 'manual'));
    if (needFetch.length === 0) return currTrans;

    if (translateAbortRef.current) translateAbortRef.current.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;

    setLangStatus((prev) => {
      const next = { ...prev };
      for (const c of needFetch) next[c] = 'loading';
      return next;
    });

    let done = 0;
    const { translations: fetched } = await translateAll(clean, srcCode, targets, {
      force,
      signal: controller.signal,
      onUpdate: (code, text, status) => {
        if (controller.signal.aborted) return;
        if (text) {
          if (force || langStatusRef.current[code] !== 'manual') {
            currTrans[code] = text;
            setTranslations((prev) => ({ ...prev, [code]: text }));
            setLangStatus((prev) => ({ ...prev, [code]: status }));
          }
        } else if (langStatusRef.current[code] !== 'manual') {
          delete currTrans[code];
          setTranslations((prev) => {
            const copy = { ...prev };
            delete copy[code];
            return copy;
          });
          setLangStatus((prev) => ({ ...prev, [code]: 'missing' }));
        }
        if (status !== 'original' && status !== 'cached') {
          done++;
          setProgress({
            visible: true,
            pct: Math.min(18, 4 + Math.round((done / Math.max(1, needFetch.length)) * 14)),
            label: `Translating “${clean}”…`,
            sub: `${Math.min(done, needFetch.length)} / ${needFetch.length} languages processed`
          });
        }
      }
    });

    if (controller.signal.aborted) return currTrans;
    const merged = { ...currTrans, ...fetched, [srcCode]: clean };
    const missing = targets.filter((c) => !merged[c]);
    if (missing.length > 0 && missing.length === targets.length) {
      notify('Could not auto-translate online. You can enter translations in Controls → Languages.', true);
    } else if (missing.length > 0) {
      notify(`Missing translation for: ${missing.map((c) => LANGUAGE_MAP[c]?.name || c).join(', ')}. Edit in Controls.`);
    }
    return merged;
  }, [notify]);

  const generatePortraitFlow = useCallback(async ({
    viewMode = 'fullface',
    forceTranslate = false,
    overrideCrop = null,
    overrideSeed = null
  } = {}) => {
    if (isBusyRef.current) return;
    const imgEl = sourceEl;
    const useCrop = overrideCrop || crop;
    const phrase = sanitizeUserText(userText, MAX_TEXT_LENGTH).text;
    if (!imgEl || !useCrop || !phrase) return;

    const useSeed = overrideSeed !== null ? overrideSeed : seed;
    isBusyRef.current = true;
    setProgress({ visible: true, pct: 5, label: 'Preparing your phrase across languages…', sub: 'Validating text and translations' });

    try {
      let transMap = { ...translationsRef.current, [sourceLang]: phrase };
      if (settings.multilingual) {
        transMap = await ensureTranslations(phrase, sourceLang, enabledLanguages, forceTranslate);
      }

      const entries = [];
      const orig = buildPhraseEntry(sourceLang, phrase, true);
      if (orig) entries.push(orig);
      if (settings.multilingual) {
        for (const code of enabledLanguages) {
          if (code === sourceLang) continue;
          const txt = transMap[code];
          if (!txt || !txt.trim()) continue;
          const entry = buildPhraseEntry(code, txt, false);
          if (entry) entries.push(entry);
        }
      }

      setProgress({ visible: true, pct: 20, label: 'Analyzing brightness, edges, and facial structure…', sub: 'Converting photograph into intensity map' });
      const nextAnalysis = analyzeImage(imgEl, useCrop, {
        contrast: settings.contrast,
        detail: settings.detail,
        vignette: settings.vignette,
        mode: settings.mode
      });

      const built = await generatePortrait(
        nextAnalysis,
        {
          phraseEntries: entries,
          originalShare: settings.multilingual ? settings.originalShare : 1.0,
          targetPhrases: settings.targetPhrases,
          density: settings.density,
          fontSizeScale: settings.fontSizeScale,
          mode: settings.mode,
          colorMode: settings.colorMode || 'color',
          seed: useSeed
        },
        (pct, label) => {
          setProgress({
            visible: true,
            pct: Math.max(22, pct),
            label,
            sub: `${entries.length} language${entries.length === 1 ? '' : 's'} active · target ${Math.max(5000, settings.targetPhrases).toLocaleString()}+ phrases`
          });
        }
      );

      setAnalysis(nextAnalysis);
      setPortrait(built);
      rendererRef.current?.setPortrait(built, viewMode);
      return built;
    } catch (err) {
      console.error('Portrait generation failed:', err);
      notify(err.message || 'Generation failed. Please try again.', true);
      return null;
    } finally {
      isBusyRef.current = false;
      setProgress((p) => ({ ...p, visible: false }));
    }
  }, [sourceEl, crop, userText, seed, sourceLang, settings, enabledLanguages, ensureTranslations, notify]);

  const handleRegenerate = useCallback(async () => {
    if (!sourceEl) {
      fileInputRef.current?.click();
      return;
    }
    const clean = sanitizeUserText(userText, MAX_TEXT_LENGTH).text;
    if (!clean) {
      notify(`Enter a phrase (max ${MAX_TEXT_LENGTH} characters) first.`, true);
      setDrawerOpen(true);
      drawerPhraseRef.current?.focus();
      return;
    }
    const nextSeed = (seed + 97) % 1000000;
    setSeed(nextSeed);
    setDrawerOpen(false);
    const built = await generatePortraitFlow({ viewMode: 'preserve', forceTranslate: false, overrideSeed: nextSeed });
    if (built) {
      notify(`Rendered ${built.totalPhraseCount.toLocaleString()} phrases across ${built.activeLanguageCount} language${built.activeLanguageCount === 1 ? '' : 's'}.`);
    }
  }, [sourceEl, userText, seed, generatePortraitFlow, notify]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (shareOpen) setShareOpen(false);
        else if (cropOpen) setCropOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        return;
      }
      if (view !== 'explore' || cropOpen || shareOpen) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); rendererRef.current?.zoomBy(1.3); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); rendererRef.current?.zoomBy(1 / 1.3); }
      else if (e.key === '0') rendererRef.current?.zoomToFullFace(false);
      else if (e.key === '1') rendererRef.current?.zoomToCloseUp(false);
      else if (e.key.toLowerCase() === 'r') handleRegenerate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, cropOpen, shareOpen, drawerOpen, handleRegenerate]);

  const handleExport = async () => {
    if (!portrait || isBusyRef.current) return;
    isBusyRef.current = true;
    const w = settings.exportWidth || 3600;
    setProgress({ visible: true, pct: 5, label: 'Preparing high-resolution PNG export…', sub: `Rendering ${w.toLocaleString()} px wide typography` });
    try {
      const { blob, width, height } = await exportPortraitPNG(portrait, w, (pct, label) => {
        setProgress({ visible: true, pct, label, sub: `${w.toLocaleString()} px gallery export` });
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(userText)}-portrait-${width}x${height}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      notify(`Downloaded ${width}×${height} px PNG (${portrait.totalPhraseCount.toLocaleString()} phrases).`);
    } catch (err) {
      notify(err.message || 'PNG export failed. Try a lower resolution.', true);
    } finally {
      isBusyRef.current = false;
      setProgress((p) => ({ ...p, visible: false }));
    }
  };

  const handleSettingChange = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key === 'hoverEnabled') rendererRef.current?.setHoverEnabled(value);
    if (key === 'colorMode') rendererRef.current?.setColorMode(value);
  };

  const readyLangCount = LANGUAGES.filter((l) => l.code === sourceLang || Boolean(translations[l.code])).length;
  const translationSummary = userText ? `${readyLangCount} / ${LANGUAGES.length} languages ready` : 'Enter a phrase to translate';

  return (
    <div className={`app-root${view === 'explore' ? ' state-explore' : ' state-landing'}`}>
      <main className="stage" aria-label="Interactive typographic portrait stage">
        <canvas
          ref={canvasRef}
          className="portrait-canvas"
          tabIndex={0}
          aria-label="Portrait constructed entirely from repeated multilingual typography"
        />

        <div className={`drop-overlay${dropActive ? ' is-active' : ''}`} aria-hidden="true">
          <div className="drop-overlay__card">
            <span className="eyebrow">DROP FILE</span>
            <p className="drop-overlay__title">Release to load photograph or text</p>
            <p className="drop-overlay__meta">JPG, JPEG, PNG, WEBP, or .TXT (max {MAX_TEXT_LENGTH} chars)</p>
          </div>
        </div>

        <GenerationOverlay
          visible={progress.visible}
          progress={progress.pct}
          label={progress.label}
          sub={progress.sub}
        />
      </main>

      <LandingOverlay
        userText={userText}
        hasPhoto={Boolean(sourceEl)}
        phraseError={phraseError}
        inputRef={landingPhraseRef}
        onTextChange={updateUserText}
        onTxtUploadClick={() => txtInputRef.current?.click()}
        onUploadPhotoClick={() => fileInputRef.current?.click()}
        onGenerateClick={async () => {
          const clean = sanitizeUserText(userText, MAX_TEXT_LENGTH).text;
          if (!clean) {
            setPhraseError(true);
            landingPhraseRef.current?.focus();
            notify(`Enter your phrase or upload a .txt file (max ${MAX_TEXT_LENGTH} characters).`, true);
            return;
          }
          if (!sourceEl) {
            notify('Now upload a photograph to generate your portrait.');
            fileInputRef.current?.click();
            return;
          }
          setView('explore');
          dismissedHintRef.current = false;
          setHintText('Zoom in to explore the words up close.');
          await generatePortraitFlow({ viewMode: 'fullface' });
          setHintVisible(true);
        }}
      />

      <TopHud
        stats={portrait}
        drawerOpen={drawerOpen}
        onHome={() => {
          setView('landing');
          setDrawerOpen(false);
          setHintVisible(false);
          rendererRef.current?.zoomToFullFace(false);
        }}
        onUpload={() => fileInputRef.current?.click()}
        onToggleDrawer={() => setDrawerOpen((o) => !o)}
        onShare={() => {
          if (!portrait || !analysis) {
            notify('Generate a portrait first before creating a share link.', true);
            return;
          }
          setDrawerOpen(false);
          setShareOpen(true);
        }}
        onExport={handleExport}
      />

      <div className={`hint-banner${hintVisible ? ' is-visible' : ''}`} role="status" aria-live="polite">
        <span className="hint-banner__pulse" aria-hidden="true" />
        <span>{hintText}</span>
      </div>

      <HoverLens ref={hoverLensRef} />

      <CameraDock
        zoomPercent={zoomPercent}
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
        onRegenerate={handleRegenerate}
      />

      <ControlsDrawer
        isOpen={drawerOpen}
        sourceStatusLabel={sourceStatusLabel}
        userText={userText}
        sourceLang={sourceLang}
        translations={translations}
        langStatus={langStatus}
        enabledLanguages={enabledLanguages}
        translationSummary={translationSummary}
        settings={settings}
        stats={portrait}
        drawerPhraseInputRef={drawerPhraseRef}
        onClose={() => setDrawerOpen(false)}
        onUploadPhoto={() => fileInputRef.current?.click()}
        onOpenCrop={() => {
          if (!sourceEl) { fileInputRef.current?.click(); return; }
          setDrawerOpen(false);
          setCropOpen(true);
        }}
        onTextChange={updateUserText}
        onTxtUpload={() => txtInputRef.current?.click()}
        onToggleLanguage={(code, checked) => {
          if (code === sourceLang) return;
          setEnabledLanguages((prev) => {
            const set = new Set(prev);
            if (checked) set.add(code); else set.delete(code);
            return Array.from(set);
          });
        }}
        onSetLanguageCount={(count) => {
          const target = Math.max(1, Math.min(LANGUAGES.length, Math.round(count || 1)));
          const ordered = [sourceLang, ...ALL_LANGUAGE_CODES.filter((c) => c !== sourceLang)];
          setEnabledLanguages(ordered.slice(0, target));
        }}
        onSetLanguagePreset={(preset) => {
          if (preset === 'core') {
            setEnabledLanguages(Array.from(new Set([sourceLang, ...PRIORITY_LANGUAGE_CODES])));
          } else if (preset === 'all') {
            setEnabledLanguages(Array.from(new Set([sourceLang, ...ALL_LANGUAGE_CODES])));
          } else if (preset === 'clear') {
            setEnabledLanguages([sourceLang]);
          }
        }}
        onEditTranslation={(code, raw) => {
          if (code === sourceLang) {
            updateUserText(raw);
            return;
          }
          const cleaned = sanitizeUserText(raw, MAX_TEXT_LENGTH * 2).text;
          setTranslations((prev) => {
            const next = { ...prev };
            if (cleaned) next[code] = cleaned; else delete next[code];
            return next;
          });
          setLangStatus((prev) => ({ ...prev, [code]: cleaned ? 'manual' : 'missing' }));
        }}
        onTranslateAll={async () => {
          if (!sanitizeUserText(userText, MAX_TEXT_LENGTH).text) {
            notify('Enter a phrase first before translating.', true);
            drawerPhraseRef.current?.focus();
            return;
          }
          setProgress({ visible: true, pct: 5, label: 'Translating across languages…', sub: 'Refreshing translations' });
          await ensureTranslations(userText, sourceLang, enabledLanguages, true);
          setProgress((p) => ({ ...p, visible: false }));
        }}
        onSettingChange={handleSettingChange}
        onRegenerate={handleRegenerate}
        onOpenShare={() => {
          if (!portrait || !analysis) {
            notify('Generate a portrait first before creating a share link.', true);
            return;
          }
          setDrawerOpen(false);
          setShareOpen(true);
        }}
        onExport={handleExport}
      />

      <CropModal
        isOpen={cropOpen}
        sourceEl={sourceEl}
        initialCrop={crop}
        onCancel={() => setCropOpen(false)}
        onReplace={() => fileInputRef.current?.click()}
        onConfirm={async (confirmedCrop) => {
          setCrop(confirmedCrop);
          setCropOpen(false);
          if (!sanitizeUserText(userText, MAX_TEXT_LENGTH).text) {
            notify('Photo framed. Enter your phrase (or upload a .txt file) and click Generate Portrait.');
            setView('landing');
            landingPhraseRef.current?.focus();
            return;
          }
          setView('explore');
          dismissedHintRef.current = false;
          setHintText('Zoom in to explore the words up close.');
          await generatePortraitFlow({ viewMode: 'fullface', overrideCrop: confirmedCrop });
          setHintVisible(true);
        }}
      />

      <ShareModal
        isOpen={shareOpen}
        analysis={analysis}
        sourceEl={sourceEl}
        crop={crop}
        userText={userText}
        sourceLang={sourceLang}
        translations={translations}
        enabledLanguages={enabledLanguages}
        settings={settings}
        seed={seed}
        onClose={() => setShareOpen(false)}
        onPreviewPayload={(payload) => {
          setShareOpen(false);
          onPreviewPayload(payload);
        }}
        onNotify={notify}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleUploadedImageFile(f);
        }}
      />
      <input
        ref={txtInputRef}
        type="file"
        accept=".txt,text/plain"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleUploadedTxtFile(f);
        }}
      />
    </div>
  );
}

export default App;
