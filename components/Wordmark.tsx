import React from 'react';

export const Wordmark: React.FC<{ large?: boolean }> = ({ large }) => (
  <span className={`inline-flex items-center gap-2 font-display font-semibold tracking-tight text-ink ${large ? 'text-3xl' : 'text-lg'}`}>
    <svg viewBox="0 0 24 24" className={large ? 'w-8 h-8' : 'w-5 h-5'} aria-hidden="true">
      <circle cx="12" cy="12" r="11" className="fill-ball" />
      <path d="M5 3.6c4 4.6 4 12.2 0 16.8M19 3.6c-4 4.6-4 12.2 0 16.8" fill="none" strokeWidth="1.8" className="stroke-court" />
    </svg>
    Tennis Mate
  </span>
);
