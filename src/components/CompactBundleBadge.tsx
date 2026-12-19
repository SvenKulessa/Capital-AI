import type { CSSProperties } from 'react';

// Matches the existing website badges: dark tile, seven Universe lights,
// own identifying glyph and a text label. Decorative next to the product name.
const GLYPHS: Record<string, string> = {
  A: 'M64 34 83 42v19c0 12-10 21-19 27-9-6-19-15-19-27V42z M55 60l6 6 12-13',
  B: 'M43 83V71h10v12z M59 83V55h10v28z M75 83V39h10v44z',
  C: 'M43 60h42 M64 39c-9 10-9 31 0 42 9-11 9-32 0-42z',
  D: 'M41 43h46v31H67L53 85V74H41z M50 59h28',
  E: 'M43 45h42v35H43z M43 56h42 M57 56v24 M71 56v24 M43 68h42',
};
const UNIVERSE_LIGHTS = ['cyan', 'violet', 'gold', 'pink', 'rose', 'blue', 'green'];

export function CompactBundleBadge({ id, accent, className }: { id: string; accent: string; className?: string }) {
  const motif = GLYPHS[id];
  if (!motif) return null;
  return (
    <svg aria-hidden="true" focusable="false" className={className} viewBox="0 0 128 128"
      data-compact-badge={id} style={{ color: `var(--universe-${accent})` } as CSSProperties}>
      <rect x="2" y="2" width="124" height="124" rx="18" fill="#071126" stroke="currentColor" strokeWidth="2" />
      <text x="64" y="20" textAnchor="middle" fill="#f8fafc" fontSize="9" fontWeight="800" letterSpacing="2">CAPITAL-AI</text>
      {UNIVERSE_LIGHTS.map((color, i) => <circle key={color} cx={29 + i * 11.6} cy="29" r="1.8" fill={`var(--universe-${color})`} />)}
      {id === 'C' && <circle cx="64" cy="60" r="21" fill="none" stroke="currentColor" strokeWidth="3" />}
      <path d={motif} stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" fill="none" />
      <path d="M22 96h84" stroke="currentColor" opacity=".6" />
      <text x="64" y="113" fill="#f8fafc" textAnchor="middle" fontSize="11" fontWeight="800" letterSpacing="1.5">COMPACT {id}</text>
    </svg>
  );
}
