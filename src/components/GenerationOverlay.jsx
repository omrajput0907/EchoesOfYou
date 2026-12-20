import React from 'react';

export function GenerationOverlay({ visible, progress, label, sub }) {
  return (
    <div
      className={`generation-overlay${visible ? ' is-visible' : ''}`}
      aria-live="polite"
      aria-hidden={!visible}
    >
      <div className="generation-overlay__inner">
        <div className="generation-spinner" aria-hidden="true" />
        <p className="generation-overlay__label">{label}</p>
        <div
          className="generation-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div
            className="generation-progress__fill"
            style={{ width: `${Math.max(2, Math.min(100, progress))}%` }}
          />
        </div>
        <p className="generation-overlay__sub">{sub}</p>
      </div>
    </div>
  );
}
