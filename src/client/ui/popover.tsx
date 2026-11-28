import { Popover as P } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

/** Yüzen katman: Gece'de buzlu cam, Kâğıt'ta düz kâğıt beyazı. */
export const floatSurface =
  'rounded-float border border-float-border bg-float text-ink shadow-float backdrop-blur-xl backdrop-saturate-150';

export function PopoverContent({
  className,
  align = 'center',
  sideOffset = 8,
  ...props
}: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          floatSurface,
          'z-50 outline-none',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97]',
          'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
          'origin-(--radix-popover-content-transform-origin)',
          className,
        )}
        {...props}
      />
    </P.Portal>
  );
}
