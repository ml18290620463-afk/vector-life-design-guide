import React from 'react';

/**
 * A deliberately quiet foundation for the protected entry flow. Authentication
 * benefits from legibility and calm more than an ambient scene; its depth is
 * made from two stable surface tones instead of texture or motion.
 */
export const MasterLockBackdrop: React.FC = () => (
  <div className="master-lock-backdrop absolute inset-0 pointer-events-none" aria-hidden="true">
    <div className="absolute inset-0 bg-[var(--ds-page)]" />
  </div>
);
