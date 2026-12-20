import React from 'react';

export function TopHud({
  stats,
  drawerOpen,
  onHome,
  onUpload,
  onToggleDrawer,
  onShare,
  onExport
}) {
  return (
    <header className="hud-top">
      <div className="hud-top__left">
        <button type="button" className="brand-btn" onClick={onHome} title="Return to introduction">
          <span className="brand-btn__dot" aria-hidden="true" />
          <span className="brand-btn__title">Every word leads to you.</span>
        </button>
        <div className="telemetry-pill" title="Total phrases and languages rendered on canvas">
          <span>{stats ? stats.totalPhraseCount.toLocaleString() : '—'}</span>
          <span className="telemetry-pill__label">phrases</span>
          {stats && (
            <>
              <span className="telemetry-pill__sep">&middot;</span>
              <span>
                {stats.activeLanguageCount} language{stats.activeLanguageCount === 1 ? '' : 's'}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="hud-top__right">
        <button type="button" className="hud-btn" onClick={onUpload} title="Upload a photograph">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>Upload</span>
        </button>

        <button
          type="button"
          className="hud-btn"
          aria-expanded={drawerOpen}
          aria-controls="controlsDrawer"
          onClick={onToggleDrawer}
          title="Adjust text, languages, and typography"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
            <circle cx="9" cy="6" r="2" fill="#050505" />
            <circle cx="15" cy="12" r="2" fill="#050505" />
            <circle cx="10" cy="18" r="2" fill="#050505" />
          </svg>
          <span>Controls</span>
        </button>

        <button type="button" className="hud-btn" onClick={onShare} title="Create a view-only link to send to someone">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
          <span>Share</span>
        </button>

        <button type="button" className="hud-btn hud-btn--accent" onClick={onExport} title="Download high-resolution PNG">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Export PNG</span>
        </button>
      </div>
    </header>
  );
}
