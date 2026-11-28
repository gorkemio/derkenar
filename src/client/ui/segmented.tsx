import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Seçici (radyo grubu). Ok tuşlarıyla gezilir; seçili seçenek hafif yükseltiyle ayrılır.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  className,
  size = 'md',
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: React.ReactNode; hint?: string }>;
  onChange: (v: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const idx = options.findIndex((o) => o.value === value);

  const onKeyDown = (e: React.KeyboardEvent) => {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % options.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + options.length) % options.length;
    if (next >= 0) {
      e.preventDefault();
      onChange(options[next].value);
      refs.current[next]?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('flex rounded-[7px] bg-sunken p-[3px]', className)}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex-1 cursor-pointer rounded-[5px] px-2.5 font-ui font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-(--dur-1)',
              size === 'sm' ? 'min-h-6 text-meta' : 'min-h-7 text-ui',
              selected
                ? 'bg-raised text-ink shadow-[0_0_0_1px_var(--rule),0_1px_2px_var(--shadow-color-soft)]'
                : 'text-ink-3 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
