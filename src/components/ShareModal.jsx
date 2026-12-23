import React, { useState } from 'react';
import {
  buildSharePayload,
  createPortableShareUrl,
  createShortShareUrl,
  loadSentShares,
  saveSentShare,
  deleteSentShare
} from '../core/shareCodec.js';
import { exportCroppedPhotoDataUrl } from '../core/imageProcessor.js';

export function ShareModal({
  isOpen,
  analysis,
  sourceEl,
  crop,
  userText,
  sourceLang,
  translations,
  enabledLanguages,
  settings,
  seed,
  onClose,
  onPreviewPayload,
  onNotify
}) {
  const [toName, setToName] = useState('');
  const [fromName, setFromName] = useState('');
  const [note, setNote] = useState('');
  const [allowDownload, setAllowDownload] = useState(false);
  const [savePhotoCopy, setSavePhotoCopy] = useState(false);
  const [linkType, setLinkType] = useState('auto'); // 'auto' (short w/ portable fallback) | 'portable'
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState(null); // { url, mode, payload, note? }
  const [history, setHistory] = useState(() => loadSentShares());

  if (!isOpen) return null;

  const handleCreate = async () => {
    if (!analysis || !userText) {
      onNotify('Generate a portrait first before creating a share link.', true);
      return;
    }
    setCreating(true);
    setResult(null);
    try {
      const payload = await buildSharePayload({
        analysis,
        phrase: userText,
        sourceLang,
        translations,
        enabledLanguages,
        settings: { ...settings, seed },
        meta: { to: toName, from: fromName, note, allowDownload }
      });

      let shareOut;
      let fallbackNotice = '';
      if (linkType === 'portable') {
        shareOut = await createPortableShareUrl(payload);
      } else {
        try {
          const sourceImageDataUrl = savePhotoCopy && sourceEl && crop
            ? exportCroppedPhotoDataUrl(sourceEl, crop, 960, 0.78)
            : null;
          shareOut = await createShortShareUrl(payload, {
            consentSavePhoto: savePhotoCopy,
            sourceImageDataUrl
          });
        } catch (_err) {
          shareOut = await createPortableShareUrl(payload);
          fallbackNotice = 'Short link database unavailable — created a portable self-contained link instead.';
        }
      }

      setResult({ ...shareOut, payload, fallbackNotice });
      const entry = {
        url: shareOut.url,
        mode: shareOut.mode,
        to: toName.trim(),
        phrase: userText.trim(),
        allowDownload,
        createdAt: new Date().toISOString()
      };
      setHistory(saveSentShare(entry));
      onNotify(
        shareOut.mode === 'short'
          ? 'Short view-only link created!'
          : 'Portable view-only link created!'
      );
    } catch (err) {
      onNotify(err.message || 'Could not create share link.', true);
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Share link copied to clipboard.');
    } catch (_err) {
      // Clipboard fallback
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onNotify('Share link copied to clipboard.');
      } catch (_err2) {
        onNotify('Select the link text and copy manually.', true);
      }
      ta.remove();
    }
  };

  const handleNativeShare = async (url) => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: toName.trim() ? `A portrait for ${toName.trim()}` : 'Every word leads to you.',
        text: note.trim() || 'Open this link to zoom, pan, and hover through a typographic portrait.',
        url
      });
    } catch (_err) {
      // User dismissed share sheet
    }
  };

  const handleDeleteHistory = (url) => {
    setHistory(deleteSentShare(url));
  };

  return (
    <div
      className="modal-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shareModalTitle"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal modal--share">
        <div className="modal__header">
          <div>
            <span className="eyebrow">SEND A PORTRAIT</span>
            <h2 className="modal__title" id="shareModalTitle">Create View-Only Link</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close share dialog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="share-body">
          <div className="share-grid">
            <div className="share-field">
              <label className="control-label" htmlFor="shareToInput">Recipient (Optional)</label>
              <input
                id="shareToInput"
                type="text"
                className="text-field"
                maxLength={40}
                placeholder="e.g. Ananya"
                value={toName}
                onChange={(e) => setToName(e.target.value)}
              />
            </div>

            <div className="share-field">
              <label className="control-label" htmlFor="shareFromInput">From (Optional)</label>
              <input
                id="shareFromInput"
                type="text"
                className="text-field"
                maxLength={40}
                placeholder="Your name"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
              />
            </div>
          </div>

          <div className="share-field">
            <div className="slider-row__head">
              <label className="control-label" htmlFor="shareNoteInput">Dedication Note (Optional)</label>
              <span className="control-meta char-counter">{note.length} / 140</span>
            </div>
            <input
              id="shareNoteInput"
              type="text"
              className="text-field"
              maxLength={140}
              placeholder="A short message shown before they reveal the portrait…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="share-options">
            <div className="share-field">
              <span className="control-label">Link Format</span>
              <div className="segmented segmented--two" role="radiogroup" aria-label="Share link format">
                <button
                  type="button"
                  className={`segmented__btn${linkType === 'auto' ? ' is-active' : ''}`}
                  role="radio"
                  aria-checked={linkType === 'auto'}
                  onClick={() => setLinkType('auto')}
                >
                  Short Link
                </button>
                <button
                  type="button"
                  className={`segmented__btn${linkType === 'portable' ? ' is-active' : ''}`}
                  role="radio"
                  aria-checked={linkType === 'portable'}
                  onClick={() => setLinkType('portable')}
                >
                  Portable (No Server)
                </button>
              </div>
              <p className="control-note">
                {linkType === 'auto'
                  ? 'Uses /api/shares for a short URL; automatically falls back to a portable #view link on static hosts.'
                  : 'Packs everything into the URL hash so it works on any static website without a database.'}
              </p>
            </div>

            <div className="toggle-row share-toggle-box">
              <div>
                <span className="control-label">Allow PNG Download</span>
                <p className="control-note">Off = recipient can strictly view, zoom, pan, and hover only.</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                />
                <span className="switch__track" />
              </label>
            </div>

            {linkType !== 'portable' && (
              <div className="toggle-row share-toggle-box">
                <div>
                  <span className="control-label">Save Cropped Photo Backup</span>
                  <p className="control-note">Stores a copy of the cropped photo in private server storage (never shown to recipients).</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={savePhotoCopy}
                    onChange={(e) => setSavePhotoCopy(e.target.checked)}
                  />
                  <span className="switch__track" />
                </label>
              </div>
            )}
          </div>

          <div className="crop-privacy-note">
            Privacy &amp; view-only guarantee: {linkType === 'portable'
              ? <>Portable links keep everything inside the URL hash with no server storage.</>
              : <>Short links save your phrase, translations, dedication note, and compact low-res color map in our database (plus a private photo copy only if toggled above).</>} Recipients <strong>never</strong> receive your original photograph or any editing tools.
          </div>

          {result && (
            <div className="share-result">
              <div className="share-result__head">
                <span className="eyebrow">
                  {result.mode === 'short' ? 'SHORT VIEW-ONLY LINK READY' : 'PORTABLE VIEW-ONLY LINK READY'}
                </span>
                <span className="control-meta">
                  {result.mode === 'portable'
                    ? `${Math.round(result.url.length / 1024 * 10) / 10} KB URL`
                    : `${result.url.length} chars`}
                </span>
              </div>
              {result.fallbackNotice && (
                <p className="control-note share-fallback-note">{result.fallbackNotice}</p>
              )}
              <div className="share-url-row">
                <input
                  type="text"
                  className="text-field share-url-input"
                  readOnly
                  value={result.url}
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" className="btn btn--primary btn--sm" onClick={() => handleCopy(result.url)}>
                  Copy Link
                </button>
              </div>
              <div className="share-result__actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onPreviewPayload(result.payload)}
                >
                  Preview as Recipient
                </button>
                <a className="btn btn--ghost btn--sm" href={result.url} target="_blank" rel="noopener noreferrer">
                  Open in New Tab
                </a>
                {typeof navigator !== 'undefined' && navigator.share && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => handleNativeShare(result.url)}>
                    Share…
                  </button>
                )}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="share-history">
              <span className="control-label">Recent Sent Links (This Browser)</span>
              <div className="share-history__list">
                {history.map((item) => (
                  <div key={item.url} className="share-history__item">
                    <div className="share-history__info">
                      <span className="share-history__title">
                        {item.to ? `For ${item.to}` : 'Shared Portrait'} &middot; “{item.phrase}”
                      </span>
                      <span className="control-meta">
                        {item.mode === 'short' ? 'Short link' : 'Portable link'} &middot; {item.allowDownload ? 'Download enabled' : 'View & hover only'}
                      </span>
                    </div>
                    <div className="share-history__btns">
                      <button type="button" className="btn btn--ghost btn--xs" onClick={() => handleCopy(item.url)}>Copy</button>
                      <button type="button" className="btn btn--ghost btn--xs" onClick={() => handleDeleteHistory(item.url)} aria-label="Remove saved link">×</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
          <button type="button" className="btn btn--primary" onClick={handleCreate} disabled={creating}>
            {creating ? 'Creating Link…' : (result ? 'Update Link' : 'Generate Share Link')}
          </button>
        </div>
      </div>
    </div>
  );
}
