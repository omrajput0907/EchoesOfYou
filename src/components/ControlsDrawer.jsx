import React, { useState, useMemo } from 'react';
import { LANGUAGES, MAX_TEXT_LENGTH } from '../core/phrases.js';

export function ControlsDrawer({
  isOpen,
  sourceStatusLabel,
  userText,
  sourceLang,
  translations,
  langStatus,
  enabledLanguages,
  translationSummary,
  settings,
  stats,
  drawerPhraseInputRef,
  onClose,
  onUploadPhoto,
  onOpenCrop,
  onTextChange,
  onTxtUpload,
  onToggleLanguage,
  onSetLanguageCount,
  onSetLanguagePreset,
  onEditTranslation,
  onTranslateAll,
  onSettingChange,
  onRegenerate,
  onOpenShare,
  onExport
}) {
  const [langFilter, setLangFilter] = useState('');
  const [showAllLangs, setShowAllLangs] = useState(false);
  const len = userText.length;
  const nearLimit = len >= Math.floor(MAX_TEXT_LENGTH * 0.85);

  const filteredLanguages = useMemo(() => {
    const q = langFilter.trim().toLowerCase();
    if (!q) return showAllLangs ? LANGUAGES : LANGUAGES.slice(0, 32);
    return LANGUAGES.filter((l) =>
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q) ||
      (l.script && l.script.toLowerCase().includes(q))
    );
  }, [langFilter, showAllLangs]);

  const renderStatus = (code) => {
    const isSrc = code === sourceLang;
    const st = isSrc ? 'original' : (langStatus[code] || 'idle');
    if (st === 'original') return { text: 'Source', cls: 'is-ok' };
    if (st === 'loading') return { text: 'Translating…', cls: 'is-loading' };
    if (st === 'ok' || st === 'cached') return { text: 'Translated', cls: 'is-ok' };
    if (st === 'manual') return { text: 'Edited', cls: 'is-ok' };
    if (st === 'missing') return { text: 'Needs text', cls: 'is-missing' };
    return { text: 'Waiting', cls: '' };
  };

  return (
    <aside
      className={`controls-drawer${isOpen ? ' is-open' : ''}`}
      id="controlsDrawer"
      aria-label="Portrait settings"
      aria-hidden={!isOpen}
    >
      <div className="drawer-header">
        <div>
          <span className="eyebrow">STUDIO CONTROLS</span>
          <h2 className="drawer-title">Typography Engine</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close controls drawer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="drawer-body">
        <section className="control-group">
          <div className="control-group__header">
            <span className="control-label">Source Reference</span>
            <span className="control-meta">{sourceStatusLabel}</span>
          </div>
          <div className="source-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={onUploadPhoto}>Upload Photo</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenCrop}>Crop &amp; Frame</button>
          </div>
          <p className="control-note">Used solely as a pixel-intensity map. Never rendered behind the typography.</p>
        </section>

        <section className="control-group">
          <div className="control-group__header">
            <label className="control-label" htmlFor="drawerPhraseInput">Your Phrase</label>
            <span className={`control-meta char-counter${nearLimit ? ' is-near-limit' : ''}`}>
              {len} / {MAX_TEXT_LENGTH}
            </span>
          </div>
          <div className="drawer-text-row">
            <input
              ref={drawerPhraseInputRef}
              type="text"
              id="drawerPhraseInput"
              className="text-field"
              maxLength={MAX_TEXT_LENGTH}
              autoComplete="off"
              value={userText}
              onChange={(e) => onTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onRegenerate();
                }
              }}
              placeholder={`Enter phrase (max ${MAX_TEXT_LENGTH} chars)…`}
            />
            <button type="button" className="btn btn--ghost btn--sm" onClick={onTxtUpload} title={`Upload .txt file (max ${MAX_TEXT_LENGTH} chars)`}>
              .txt
            </button>
          </div>
          <p className="control-note">Limited to {MAX_TEXT_LENGTH} characters so every translated line stays readable without cluttering the portrait.</p>
        </section>

        <section className="control-group">
          <div className="toggle-row">
            <div>
              <span className="control-label">Translate Across Languages</span>
              <p className="control-note">Same words translated into different languages</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.multilingual}
                onChange={(e) => onSettingChange('multilingual', e.target.checked)}
              />
              <span className="switch__track" />
            </label>
          </div>

          {settings.multilingual && (
            <div className="multilingual-panel">
              <div className="slider-row">
                <div className="slider-row__head">
                  <label className="control-label" htmlFor="languageCountSlider">Number of Languages</label>
                  <span className="slider-value">{enabledLanguages.length} / {LANGUAGES.length}</span>
                </div>
                <input
                  type="range"
                  id="languageCountSlider"
                  min={1}
                  max={LANGUAGES.length}
                  step={1}
                  value={Math.max(1, Math.min(LANGUAGES.length, enabledLanguages.length))}
                  onChange={(e) => onSetLanguageCount?.(parseInt(e.target.value, 10))}
                />
                <div className="source-actions" style={{ marginTop: '0.45rem', flexWrap: 'wrap', gap: '0.3rem' }}>
                  {[1, 5, 12, 32, 64, LANGUAGES.length].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`btn btn--ghost btn--xs${enabledLanguages.length === n ? ' is-active' : ''}`}
                      onClick={() => onSetLanguageCount?.(n)}
                    >
                      {n === LANGUAGES.length ? `All ${n}` : n}
                    </button>
                  ))}
                </div>
                <p className="control-note">Detail stays locked at the same crisp resolution regardless of how many languages you choose.</p>
              </div>

              <div className="slider-row">
                <div className="slider-row__head">
                  <label className="control-label" htmlFor="originalShareSlider">Original Language Share</label>
                  <span className="slider-value">{Math.round(settings.originalShare * 100)}%</span>
                </div>
                <input
                  type="range"
                  id="originalShareSlider"
                  min={5}
                  max={100}
                  step={5}
                  value={Math.round(settings.originalShare * 100)}
                  onChange={(e) => onSettingChange('originalShare', parseInt(e.target.value, 10) / 100)}
                />
                <div className="slider-scale">
                  <span>Mostly translations</span>
                  <span>Original only</span>
                </div>
              </div>

              <div className="lang-toolbar">
                <span className="control-meta">{translationSummary}</span>
                <button type="button" className="btn btn--ghost btn--xs" onClick={onTranslateAll}>
                  Translate All
                </button>
              </div>

              <div className="source-actions" style={{ marginBottom: '0.45rem' }}>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => onSetLanguagePreset?.('core')}>Core 32</button>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => onSetLanguagePreset?.('all')}>All {LANGUAGES.length}</button>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => onSetLanguagePreset?.('clear')}>Clear</button>
              </div>

              <input
                type="text"
                className="text-field"
                style={{ marginBottom: '0.5rem', fontSize: '0.76rem', padding: '0.38rem 0.6rem' }}
                placeholder={`Filter ${LANGUAGES.length} languages or scripts (e.g. arabic, tamil, cyrillic)…`}
                value={langFilter}
                onChange={(e) => setLangFilter(e.target.value)}
              />

              <div className="lang-editor-list" aria-label="Edit and toggle language translations">
                {filteredLanguages.map((lang) => {
                  const isSrc = lang.code === sourceLang;
                  const checked = isSrc || enabledLanguages.includes(lang.code);
                  const st = renderStatus(lang.code);
                  const value = isSrc ? userText : (translations[lang.code] || '');

                  return (
                    <div
                      key={lang.code}
                      className={`lang-editor-row${checked ? ' is-checked' : ''}${st.cls === 'is-missing' && checked ? ' is-missing' : ''}`}
                    >
                      <div className="lang-editor-head">
                        <label className="lang-editor-toggle">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isSrc}
                            onChange={(e) => onToggleLanguage(lang.code, e.target.checked)}
                          />
                          <span>{lang.name} ({lang.nativeName})</span>
                        </label>
                        <span className={`lang-editor-status ${st.cls}`}>{st.text}</span>
                      </div>
                      <input
                        type="text"
                        className="lang-editor-input"
                        maxLength={MAX_TEXT_LENGTH * 2}
                        placeholder={`Translation in ${lang.name}…`}
                        dir={lang.rtl ? 'rtl' : 'ltr'}
                        style={{ fontFamily: lang.fontStack }}
                        value={value}
                        onChange={(e) => onEditTranslation(lang.code, e.target.value)}
                      />
                    </div>
                  );
                })}
                {!langFilter.trim() && !showAllLangs && LANGUAGES.length > 32 && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    style={{ marginTop: '0.35rem' }}
                    onClick={() => setShowAllLangs(true)}
                  >
                    Show all {LANGUAGES.length} languages…
                  </button>
                )}
              </div>
              <p className="control-note">Built-in 127-language phrasebook for common words + live MyMemory translation for custom phrases. Edit any language directly or uncheck to exclude it.</p>
            </div>
          )}
        </section>

        <section className="control-group">
          <div className="control-group__header">
            <span className="control-label">Color Style</span>
          </div>
          <div className="segmented segmented--two" role="radiogroup" aria-label="Color rendering mode" style={{ marginBottom: '0.85rem' }}>
            {[
              { id: 'color', label: 'Color' },
              { id: 'mono', label: 'Monochrome' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segmented__btn${(settings.colorMode || 'color') === opt.id ? ' is-active' : ''}`}
                role="radio"
                aria-checked={(settings.colorMode || 'color') === opt.id}
                onClick={() => onSettingChange('colorMode', opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="control-group__header">
            <span className="control-label">Tone Mapping</span>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Tone rendering mode">
            {['chiaroscuro', 'relief', 'inverted'].map((mode) => (
              <button
                key={mode}
                type="button"
                className={`segmented__btn${settings.mode === mode ? ' is-active' : ''}`}
                role="radio"
                aria-checked={settings.mode === mode}
                onClick={() => onSettingChange('mode', mode)}
              >
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section className="control-group">
          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="phraseCountSlider">Total Repetitions</label>
              <span className="slider-value">{Math.round(settings.targetPhrases).toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="phraseCountSlider"
              min={5000}
              max={26000}
              step={500}
              value={settings.targetPhrases}
              onChange={(e) => onSettingChange('targetPhrases', parseFloat(e.target.value))}
            />
            <div className="slider-scale"><span>5,000 min</span><span>26,000 ultra-detail</span></div>
          </div>

          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="densitySlider">Text Density</label>
              <span className="slider-value">{settings.density.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              id="densitySlider"
              min={0.7}
              max={1.65}
              step={0.05}
              value={settings.density}
              onChange={(e) => onSettingChange('density', parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="fontSizeSlider">Base Font Size</label>
              <span className="slider-value">{settings.fontSizeScale.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              id="fontSizeSlider"
              min={0.75}
              max={1.35}
              step={0.05}
              value={settings.fontSizeScale}
              onChange={(e) => onSettingChange('fontSizeScale', parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="contrastSlider">Facial Contrast</label>
              <span className="slider-value">{settings.contrast.toFixed(2)}</span>
            </div>
            <input
              type="range"
              id="contrastSlider"
              min={0.8}
              max={2.0}
              step={0.05}
              value={settings.contrast}
              onChange={(e) => onSettingChange('contrast', parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="detailSlider">Feature Sharpness</label>
              <span className="slider-value">{settings.detail.toFixed(2)}</span>
            </div>
            <input
              type="range"
              id="detailSlider"
              min={0}
              max={1.6}
              step={0.05}
              value={settings.detail}
              onChange={(e) => onSettingChange('detail', parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="vignetteSlider">Portrait Vignette</label>
              <span className="slider-value">{Math.round(settings.vignette * 100)}%</span>
            </div>
            <input
              type="range"
              id="vignetteSlider"
              min={0}
              max={0.9}
              step={0.02}
              value={settings.vignette}
              onChange={(e) => onSettingChange('vignette', parseFloat(e.target.value))}
            />
          </div>
        </section>

        <section className="control-group">
          <div className="toggle-row">
            <div>
              <span className="control-label">Hover Glow &amp; Repulsion</span>
              <p className="control-note">Words brighten and drift gently from cursor</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.hoverEnabled}
                onChange={(e) => onSettingChange('hoverEnabled', e.target.checked)}
              />
              <span className="switch__track" />
            </label>
          </div>

          <div className="slider-row export-row">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="exportSizeSelect">Export PNG Width</label>
            </div>
            <select
              id="exportSizeSelect"
              className="select-field"
              value={settings.exportWidth}
              onChange={(e) => onSettingChange('exportWidth', parseInt(e.target.value, 10) || 3600)}
            >
              <option value={2400}>2400 px (Web High-Res)</option>
              <option value={3600}>3600 px (Gallery Print)</option>
              <option value={4800}>4800 px (Ultra Poster)</option>
            </select>
          </div>
        </section>

        <section className="control-group stats-card">
          <div className="stats-grid">
            <div>
              <span className="stats-card__num">{stats ? stats.totalPhraseCount.toLocaleString() : '—'}</span>
              <span className="stats-card__label">Total Phrases</span>
            </div>
            <div>
              <span className="stats-card__num">{stats ? stats.activeLanguageCount : '—'}</span>
              <span className="stats-card__label">Languages Active</span>
            </div>
            <div>
              <span className="stats-card__num">{stats ? stats.wordCount.toLocaleString() : '—'}</span>
              <span className="stats-card__label">Words Rendered</span>
            </div>
            <div>
              <span className="stats-card__num">{stats ? `${stats.worldW}×${stats.worldH}` : '—'}</span>
              <span className="stats-card__label">Canvas Scale</span>
            </div>
          </div>
        </section>
      </div>

      <div className="drawer-footer">
        <button type="button" className="btn btn--primary btn--full" onClick={onRegenerate}>
          Regenerate Portrait
        </button>
        <div className="drawer-footer__row">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenShare}>
            Create Share Link
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onExport}>
            Export PNG
          </button>
        </div>
      </div>
    </aside>
  );
}
