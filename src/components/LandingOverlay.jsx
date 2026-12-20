import React from 'react';
import { MAX_TEXT_LENGTH } from '../core/phrases.js';

export function LandingOverlay({
  userText,
  hasPhoto,
  phraseError,
  inputRef,
  onTextChange,
  onTxtUploadClick,
  onUploadPhotoClick,
  onGenerateClick
}) {
  const len = userText.length;
  const nearLimit = len >= Math.floor(MAX_TEXT_LENGTH * 0.85);

  return (
    <section className="landing-overlay" aria-labelledby="landingTitle">
      <div className="landing-overlay__content">
        <p className="eyebrow landing-stagger">A DIFFERENT KIND OF EXPRESSION</p>
        <h1 className="landing-title landing-stagger" id="landingTitle">
          Every word leads to you.
        </h1>
        <p className="landing-subtitle landing-stagger">
          Upload a photograph and your own short phrase. Your words are translated across
          multiple languages and woven into a recognizable human likeness made purely of
          typography — ready to explore or send as a view-only link.
        </p>

        <div className={`landing-text-box landing-stagger${phraseError ? ' is-error' : ''}`}>
          <label className="sr-only" htmlFor="landingPhraseInput">
            Enter your custom phrase (up to {MAX_TEXT_LENGTH} characters)
          </label>
          <input
            ref={inputRef}
            type="text"
            id="landingPhraseInput"
            className="landing-text-input"
            maxLength={MAX_TEXT_LENGTH}
            autoComplete="off"
            spellCheck
            value={userText}
            onChange={(e) => onTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onGenerateClick();
              }
            }}
            placeholder="Type your phrase (e.g. Always with you)…"
            aria-describedby="landingCharHint"
          />
          <div className="landing-text-meta">
            <span className={`char-counter${nearLimit ? ' is-near-limit' : ''}`}>
              {len} / {MAX_TEXT_LENGTH}
            </span>
            <button
              type="button"
              className="txt-upload-btn"
              onClick={onTxtUploadClick}
              title={`Upload a .txt file (capped at ${MAX_TEXT_LENGTH} characters)`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <polyline points="9 15 12 12 15 15" />
              </svg>
              <span>.txt</span>
            </button>
          </div>
        </div>

        <p className="landing-text-hint landing-stagger" id="landingCharHint">
          Short phrases (max {MAX_TEXT_LENGTH} characters) keep the portrait crisp and uncluttered.
        </p>

        <div className="landing-actions landing-stagger">
          <button type="button" className="btn btn--primary" onClick={onUploadPhotoClick}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <span>{hasPhoto ? 'Change Photograph' : 'Upload Photograph'}</span>
          </button>

          <button type="button" className="btn btn--secondary" onClick={onGenerateClick}>
            <span>Generate Portrait</span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        </div>

        <p className="landing-footnote landing-stagger">
          JPG, JPEG, PNG, or WEBP &middot; Minimum 5,000 repetitions &middot; Share view-only links.
        </p>
      </div>
    </section>
  );
}
