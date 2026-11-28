import { Tooltip as T } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Kbd } from './kbd';

export const TooltipProvider = ({ children }: { children: React.ReactNode }) => (
  <T.Provider delayDuration={450} skipDelayDuration={250}>
    {children}
  </T.Provider>
);

/**
 * İpucu: ters renkli küçük etiket. İlk ipucu gecikmeyle, yanındakiler gecikmesiz açılır.
 * `keys` verilirse kısayol gösterilir.
 */
export function Tip({
  label,
  keys,
  side = 'top',
  children,
}: {
  label: React.ReactNode;
  keys?: string[];
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: React.ReactElement;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={7}
          className={cn(
            'z-50 flex items-center gap-2 rounded-[5px] bg-ink px-2 py-1 text-meta font-medium text-paper shadow-float',
            'data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          )}
        >
          {label}
          {keys?.length ? (
            <span className="flex gap-0.5">
              {keys.map((k) => (
                <Kbd key={k} inverted>
                  {k}
                </Kbd>
              ))}
            </span>
          ) : null}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
