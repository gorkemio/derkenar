import { cn } from '@/lib/utils';

/**
 * Derkenar işareti: dikey çevrilmiş paragraf işareti (¶). Yazmalarda kenara düşülen bu işaret,
 * baş aşağı çevrilince çift gövdeli bir "d" olur. Gövdeler mürekkep, kâse işaret renginde
 * (Kâğıt'ta sürh, Gece'de altın): kenara kırmızı mürekkeple düşülen not gibi.
 */
export function Mark({ className, title }: { className?: string; title?: string }) {
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const };
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} {...a11y}>
      <path d="M17.4 13h-4.8a7.1 7.1 0 0 0 0 14.2h4.8z" fill="var(--mark)" />
      <path d="M17.4 4h3.2v23.2h-3.2zM23.4 4h3.2v23.2h-3.2zM20.6 24.4h2.8v2.8h-2.8z" fill="currentColor" />
    </svg>
  );
}

/** Yazı işareti: "Derkenar", Bricolage Grotesque ile. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn('font-display font-[640] tracking-[-0.03em] text-ink', className)}
      style={{ fontVariationSettings: '"wdth" 96' }}
    >
      Derkenar
    </span>
  );
}

export function Lockup({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-[0.32em] text-ink', className)}>
      <Mark className="size-[1.25em]" />
      <Wordmark className="text-[1em] leading-none" />
    </span>
  );
}
