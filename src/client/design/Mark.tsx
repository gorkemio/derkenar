import { cn } from '@/lib/utils';

/**
 * Derkenar işareti: dikey çevrilmiş paragraf işareti (¶). Yazmalarda kenara düşülen bu işaret,
 * baş aşağı çevrilince çift gövdeli bir "d" olur. Gövdeler mürekkep, kâse işaret renginde
 * (Kâğıt'ta sürh, Gece'de altın) — kenara kırmızı mürekkeple düşülen not gibi.
 *
 * Çeşitlemeler (kontrol noktasında seçilecek):
 *  a — geometrik: yarım daire kâse, düz gövdeler
 *  b — kalem: kamış kalem kesimli gövde uçları, damla kâse
 *  c — simge: mürekkep zeminli kare içinde (favicon ve uygulama simgesi için)
 */
export type MarkVariant = 'a' | 'b' | 'c';

export function Mark({ variant = 'a', className, title }: { variant?: MarkVariant; className?: string; title?: string }) {
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const };
  if (variant === 'b') {
    return (
      <svg viewBox="0 0 32 32" className={cn('size-6', className)} {...a11y}>
        <path d="M17.4 12.6C10.6 12.6 5.4 15.5 5.4 20.1c0 4.4 4.1 7.1 9.3 7.1h2.7z" fill="var(--mark)" />
        <path d="M17.4 6.4 20.6 4v23.2h-3.2zM23.6 7.6l3.2-2.4v22h-3.2z" fill="currentColor" />
        <rect x="20.6" y="25.6" width="3" height="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (variant === 'c') {
    return (
      <svg viewBox="0 0 32 32" className={cn('size-6', className)} {...a11y}>
        <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill="var(--ink)" />
        <g transform="translate(16 16) scale(0.74) translate(-16 -15.6)">
          <path d="M17.4 13h-4.8a7.1 7.1 0 0 0 0 14.2h4.8z" fill="var(--mark)" />
          <path d="M17.4 4h3.2v23.2h-3.2zM23.4 4h3.2v23.2h-3.2zM20.6 24.4h2.8v2.8h-2.8z" fill="var(--paper)" />
        </g>
      </svg>
    );
  }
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

export function Lockup({ variant = 'a', className }: { variant?: MarkVariant; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-[0.32em] text-ink', className)}>
      <Mark variant={variant} className="size-[1.25em]" />
      <Wordmark className="text-[1em] leading-none" />
    </span>
  );
}
