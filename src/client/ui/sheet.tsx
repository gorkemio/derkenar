import { Dialog as D } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const Sheet = D.Root;
export const SheetTrigger = D.Trigger;

/** Yandan (geniş ekran) ya da alttan (dar ekran) açılan panel. */
export function SheetContent({
  className,
  children,
  title,
  ...props
}: React.ComponentProps<typeof D.Content> & { title: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-[rgb(10_9_8/0.4)] backdrop-blur-[3px] data-[state=open]:animate-[fade_var(--dur-2)_var(--ease-out)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <D.Content
        className={cn(
          'fixed z-50 flex flex-col bg-paper shadow-float outline-none',
          'inset-x-0 bottom-0 h-[86dvh] rounded-t-[14px] border-t border-float-border',
          'sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[min(26rem,92vw)] sm:rounded-none sm:border-t-0 sm:border-l',
          'data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom sm:data-[state=open]:slide-in-from-right data-[state=open]:duration-300',
          'data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom sm:data-[state=closed]:slide-out-to-right',
          className,
        )}
        {...props}
      >
        <D.Title className="sr-only">{title}</D.Title>
        <D.Description className="sr-only">{title}</D.Description>
        {children}
      </D.Content>
    </D.Portal>
  );
}
