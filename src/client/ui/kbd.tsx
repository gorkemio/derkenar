import type * as React from 'react';
import { cn } from '@/lib/utils';

export function Kbd({
  children,
  inverted = false,
  className,
}: {
  children: React.ReactNode;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        'inline-grid min-w-[1.15rem] place-items-center rounded-[4px] px-1 font-ui text-[0.6875rem] leading-[1.05rem] font-medium',
        inverted ? 'bg-paper/15 text-paper' : 'border border-rule text-ink-3',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
