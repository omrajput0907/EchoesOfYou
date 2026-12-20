import React from 'react';

export function ToastContainer({ toasts }) {
  return (
    <div className="toast-container" aria-live="assertive" aria-atomic="true">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast is-visible${t.isError ? ' toast--error' : ''}`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
