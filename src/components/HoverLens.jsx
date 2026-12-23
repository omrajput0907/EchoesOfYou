import React from 'react';

/**
 * Zero-lag floating big-font word magnifier card positioned imperatively via `ref`
 * (zero React re-renders per mouse move). Shows the hovered word large & crisp in its
 * native script, font, RTL direction, and photo-matched color without needing to zoom in.
 */
export const HoverLens = React.forwardRef(function HoverLens(_props, ref) {
  return (
    <div ref={ref} className="hover-lens" aria-hidden="true">
      <div className="hover-lens__word" />
      <div className="hover-lens__meta" />
    </div>
  );
});

/**
 * Imperatively update HoverLens DOM node for silky-smooth 60 FPS cursor tracking.
 */
export function updateHoverLensNode(node, info, screenX, screenY) {
  if (!node) return;
  if (!info) {
    node.classList.remove('is-visible');
    return;
  }

  const wordEl = node.firstElementChild;
  const metaEl = node.lastElementChild;

  if (wordEl && wordEl.textContent !== info.text) {
    wordEl.textContent = info.text;
    wordEl.dir = info.rtl ? 'rtl' : 'ltr';
    wordEl.style.fontFamily = info.fontStack || 'inherit';
    wordEl.style.fontStyle = info.fontStyle || 'normal';
    wordEl.style.color = info.color || '#f8f6f2';
  }
  if (metaEl && metaEl.textContent !== info.meta) {
    metaEl.textContent = info.meta;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const estW = Math.min(340, Math.max(150, node.offsetWidth || 200));
  const estH = Math.max(72, node.offsetHeight || 86);
  const gap = 22;

  let tx = screenX + gap;
  let ty = screenY - estH - 14;
  if (tx + estW > vw - 14) tx = screenX - estW - gap;
  if (tx < 12) tx = 12;
  if (ty < 14) ty = screenY + gap;
  if (ty + estH > vh - 14) ty = Math.max(14, vh - estH - 14);

  node.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
  node.classList.add('is-visible');
}

export function buildHoverLensInfo(wd, portrait, languageMap) {
  if (!wd || !portrait) return null;
  const metaEntry = portrait.phraseTextsById[wd.phraseId];
  const lang = languageMap[wd.lang];
  const useColor = wd.r !== undefined && wd.g !== undefined && wd.b !== undefined;
  let color = '#f8f6f2';
  if (useColor) {
    const maxCh = Math.max(1, wd.r, wd.g, wd.b);
    const boost = maxCh < 175 ? Math.min(2.6, 232 / maxCh) : 1.06;
    const r = Math.min(255, Math.round(wd.r * boost));
    const g = Math.min(255, Math.round(wd.g * boost));
    const b = Math.min(255, Math.round(wd.b * boost));
    color = `rgb(${r}, ${g}, ${b})`;
  }
  const metaLabel = lang
    ? `${lang.name}${lang.nativeName && lang.nativeName !== lang.name ? ` · ${lang.nativeName}` : ''}`
    : (wd.lang || '').toUpperCase();

  return {
    text: metaEntry ? metaEntry.text : wd.text,
    meta: metaLabel,
    fontStack: wd.fontStack,
    fontStyle: wd.fontStyle || 'normal',
    rtl: Boolean(wd.rtl),
    color
  };
}
