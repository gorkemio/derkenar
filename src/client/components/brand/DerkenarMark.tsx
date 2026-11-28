import { cn } from '@/lib/utils';

/**
 * Derkenar mark — a folded page with text lines and a margin rule; one line (accent) points to a
 * slightly tilted note in the margin ("derkenar": a note written in the margin of a page).
 */
export function DerkenarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn('size-6', className)}>
      <path
        d="M9.5 1H22.6L31 9.4V22.5A8.5 8.5 0 0 1 22.5 31H9.5A8.5 8.5 0 0 1 1 22.5V9.5A8.5 8.5 0 0 1 9.5 1Z"
        className="fill-foreground"
      />
      <path d="M22.6 1V6.4A3 3 0 0 0 25.6 9.4H31Z" className="fill-muted-foreground" />
      <g className="stroke-background" strokeLinecap="round">
        <path d="M7 11.5h8.5" strokeWidth="2" opacity="0.55" />
        <path d="M7 21.5h6" strokeWidth="2" opacity="0.55" />
        <path d="M19.2 13v12" strokeWidth="1.3" opacity="0.3" />
      </g>
      <path d="M7 16.5h8.5" className="stroke-accent" strokeWidth="2" strokeLinecap="round" />
      <circle cx="17.3" cy="16.5" r="0.85" className="fill-accent" />
      <rect x="21.6" y="13.4" width="4.2" height="7.6" rx="2.1" className="fill-accent" transform="rotate(9 23.7 17.2)" />
    </svg>
  );
}
