/**
 * Derkenar'a özel çizilmiş oynatma işaretleri. İkon setlerindeki sert üçgen yerine
 * yuvarlatılmış, optik olarak ortalanmış biçimler.
 */
type GlyphProps = { className?: string; size?: number };

export function PlayGlyph({ className, size = 16 }: GlyphProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" className={className}>
      <path
        d="M5.2 2.9c-.6-.37-1.4.06-1.4.77v8.66c0 .71.8 1.14 1.4.77l7.02-4.33a.9.9 0 0 0 0-1.54L5.2 2.9Z"
        fill="currentColor"
        transform="translate(.6 0)"
      />
    </svg>
  );
}

export function PauseGlyph({ className, size = 16 }: GlyphProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" className={className}>
      <rect x="3.6" y="2.8" width="3" height="10.4" rx="1.1" fill="currentColor" />
      <rect x="9.4" y="2.8" width="3" height="10.4" rx="1.1" fill="currentColor" />
    </svg>
  );
}

/** Saniye cinsinden geri/ileri atlama: yay ok ve ortasında sayı. */
export function SkipGlyph({
  className,
  size = 20,
  seconds = 10,
  direction = 'back',
}: GlyphProps & { seconds?: number; direction?: 'back' | 'forward' }) {
  const flip = direction === 'forward';
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className}>
      <g transform={flip ? 'translate(24 0) scale(-1 1)' : undefined} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5.4 8.2A8 8 0 1 1 4 12.6" />
        <path d="M5.2 3.8v4.6h4.6" />
      </g>
      <text
        x="12.4"
        y="15.6"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="650"
        fill="currentColor"
        style={{ fontFamily: 'var(--font-ui)', fontVariantNumeric: 'tabular-nums' }}
      >
        {seconds}
      </text>
    </svg>
  );
}
