import { MagnifyingGlass } from '@phosphor-icons/react';
import { Command as C } from 'cmdk';
import { Dialog as D } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

/** Komut paleti kabuğu: ekranın üst üçte birinde, yüzen malzemede. */
export function CommandDialog({
  open,
  onOpenChange,
  children,
  label,
  shouldFilter = true,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  children: React.ReactNode;
  label: string;
  shouldFilter?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[rgb(10_9_8/0.4)] backdrop-blur-[3px] data-[state=open]:animate-[fade_var(--dur-2)_var(--ease-out)]" />
        <D.Content
          className="fixed top-[14vh] left-1/2 z-50 w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-[12px] border border-float-border bg-float text-ink shadow-float outline-none backdrop-blur-2xl backdrop-saturate-150 data-[state=open]:animate-[rise_var(--dur-2)_var(--ease-out)]"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">{label}</D.Title>
          <C label={label} shouldFilter={shouldFilter} loop className="flex flex-col">
            {children}
          </C>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function CommandInput(props: React.ComponentProps<typeof C.Input>) {
  return (
    <div className="flex items-center gap-2.5 border-b border-rule px-4">
      <MagnifyingGlass size={17} className="shrink-0 text-ink-3" />
      <C.Input {...props} className="min-h-13 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-ink-3" />
    </div>
  );
}

export const CommandList = ({ className, ...props }: React.ComponentProps<typeof C.List>) => (
  <C.List className={cn('max-h-[min(26rem,58vh)] overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]', className)} {...props} />
);

export const CommandEmpty = (props: React.ComponentProps<typeof C.Empty>) => (
  <C.Empty className="px-3 py-10 text-center text-ui text-ink-3" {...props} />
);

export const CommandGroup = ({ className, ...props }: React.ComponentProps<typeof C.Group>) => (
  <C.Group
    className={cn('[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-meta [&_[cmdk-group-heading]]:text-ink-3', className)}
    {...props}
  />
);

export const CommandItem = ({ className, ...props }: React.ComponentProps<typeof C.Item>) => (
  <C.Item
    className={cn(
      'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-ui text-ink-2 outline-none select-none data-[selected=true]:bg-hover data-[selected=true]:text-ink [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-3',
      className,
    )}
    {...props}
  />
);

export const CommandSeparator = () => <C.Separator className="mx-1 my-1 h-px bg-rule" />;
