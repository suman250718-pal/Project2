'use client';

import type { ThemeMode } from '@/lib/types';

interface ThemeIconButtonProps {
  theme: ThemeMode;
  onToggle: () => void;
  compact?: boolean;
}

export function ThemeIconButton({
  theme,
  onToggle,
  compact = false,
}: ThemeIconButtonProps) {
  const isDark = theme === 'black';

  return (
    <button
      type="button"
      className="theme-icon-btn"
      aria-pressed={isDark}
      aria-label={
        isDark
          ? 'Switch to bright white theme (Sun)'
          : 'Switch to dark black theme (Moon)'
      }
      title={isDark ? 'Bright White Theme (Sun)' : 'Dark Black Theme (Moon)'}
      onClick={onToggle}
    >
      {isDark ? (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="theme-sun-icon"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      ) : (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="theme-moon-icon"
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      )}
      {!compact && <span>{isDark ? 'Bright' : 'Dark'}</span>}
    </button>
  );
}
