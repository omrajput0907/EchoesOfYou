import React from 'react';

export function CameraDock({
  zoomPercent,
  showRegenerate = true,
  onZoomOut,
  onZoomIn,
  onTogglePreset,
  onFullFace,
  onCloseUp,
  onReset,
  onRegenerate
}) {
  return (
    <nav className="hud-dock" aria-label="Canvas zoom and view controls">
      <button type="button" className="dock-btn" onClick={onZoomOut} title="Zoom out (-)" aria-label="Zoom out">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      </button>

      <button
        type="button"
        className="dock-readout"
        onClick={onTogglePreset}
        title="Click to toggle between full face and close-up"
      >
        {zoomPercent}%
      </button>

      <button type="button" className="dock-btn" onClick={onZoomIn} title="Zoom in (+)" aria-label="Zoom in">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      </button>

      <span className="dock-divider" aria-hidden="true" />

      <button type="button" className="dock-text-btn" onClick={onFullFace} title="Smoothly zoom out to fit the full portrait (0)">
        Full Face
      </button>
      <button type="button" className="dock-text-btn" onClick={onCloseUp} title="Zoom in to read individual phrases (1)">
        Close-Up
      </button>
      <button type="button" className="dock-text-btn" onClick={onReset} title="Reset zoom and center portrait">
        Reset
      </button>

      {showRegenerate && (
        <>
          <span className="dock-divider" aria-hidden="true" />
          <button type="button" className="dock-btn" onClick={onRegenerate} title="Regenerate portrait (R)" aria-label="Regenerate portrait">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </>
      )}
    </nav>
  );
}
