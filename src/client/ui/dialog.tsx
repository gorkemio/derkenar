import { X } from '@phosphor-icons/react';
import { Dialog as D } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

/**
 * Pencere. Ekranın üst üçte birinde açılır (göz oraya bakar), kâğıt/gece yükselti yüzeyi,
 * kısa bir yükselme hareketi. Esc ve dışarı tıklama kapatır.
 */
export function DialogContent({
  className,
  children,
  title,
  description,
  hideTitle = false,
  showClose = true,
  ...props
}: React.ComponentProps<typeof D.Content> & {
  title: React.ReactNode;
  description?: React.ReactNode;
  hideTitle?: boolean;
  showClose?: boolean;
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-[rgb(10_9_8/0.46)] backdrop-blur-[5px] data-[state=open]:animate-[fade_var(--dur-2)_var(--ease-out)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <D.Content
        className={cn(
          'fixed top-[11vh] left-1/2 z-50 w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2',
          'max-h-[80vh] overflow-y-auto rounded-float border border-float-border bg-raised text-ink shadow-float outline-none',
          'data-[state=open]:animate-[rise_var(--dur-3)_var(--ease-out)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98]',
          className,
        )}
        {...props}
      >
        <D.Title className={cn('font-ui text-body font-semibold text-ink', hideTitle && 'sr-only')}>{title}</D.Title>
        {description ? (
          <D.Description className={cn('text-ui text-ink-2', hideTitle && 'sr-only')}>{description}</D.Description>
        ) : (
          <D.Description className="sr-only">{typeof title === 'string' ? title : ''}</D.Description>
        )}
        {children}
        {showClose ? (
          <D.Close
            aria-label="Kapat"
            className="absolute top-3 right-3 grid size-7 cursor-pointer place-items-center rounded-[5px] text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            <X size={16} />
          </D.Close>
        ) : null}
      </D.Content>
    </D.Portal>
  );
}
