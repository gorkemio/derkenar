/**
 * Adapted from 21st.dev `odysseyui/components-ai-thought-chain` (id 29416).
 * Step-by-step pipeline display with done / active / pending states and collapsible details.
 * Re-themed to Derkenar tokens; Badge + ShimmerText dependencies replaced with local styles.
 */
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import * as React from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

export type ThoughtStatus = 'done' | 'active' | 'pending' | 'error';

interface StepContextValue {
  open: boolean;
  status: ThoughtStatus;
  isLast: boolean;
}

const StepContext = React.createContext<StepContextValue | null>(null);

function useStep() {
  const ctx = React.useContext(StepContext);
  if (!ctx) throw new Error('ThoughtChain parts must be inside <ThoughtChainStep>.');
  return ctx;
}

function StatusIcon({ status }: { status: ThoughtStatus }) {
  if (status === 'done') {
    return (
      <span className="grid size-4 place-items-center rounded-full bg-foreground/[0.08] text-foreground">
        <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  if (status === 'active') {
    return (
      <span className="relative grid size-4 place-items-center" aria-hidden="true">
        <span className="absolute inset-0 animate-spin rounded-full border-[1.5px] border-accent/25 border-t-accent motion-reduce:animate-none" />
        <span className="size-1.5 rounded-full bg-accent" />
      </span>
    );
  }
  if (status === 'error') {
    return <span className="grid size-4 place-items-center rounded-full bg-destructive/15" aria-hidden="true"><span className="size-1.5 rounded-full bg-destructive" /></span>;
  }
  return <span className="grid size-4 place-items-center" aria-hidden="true"><span className="size-1.5 rounded-full bg-foreground/20" /></span>;
}

export function ThoughtChain({ children, className }: { children: React.ReactNode; className?: string }) {
  const steps = React.Children.toArray(children).filter(React.isValidElement);
  return (
    <div className={cn('flex flex-col', className)}>
      {steps.map((step, index) =>
        React.cloneElement(step as React.ReactElement<{ _isLast?: boolean }>, {
          _isLast: index === steps.length - 1,
        }),
      )}
    </div>
  );
}

export function ThoughtChainStep({
  children,
  status = 'pending',
  defaultOpen = false,
  _isLast = false,
}: {
  children: React.ReactNode;
  status?: ThoughtStatus;
  defaultOpen?: boolean;
  _isLast?: boolean;
}) {
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <StepContext.Provider value={{ open, status, isLast: _isLast }}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex gap-2.5">
          <div className="flex shrink-0 flex-col items-center">
            <span className="mt-0.5">
              <StatusIcon status={status} />
            </span>
            {!_isLast ? (
              <span
                className={cn(
                  'mt-1 min-h-3 w-px flex-1',
                  status === 'done' ? 'bg-foreground/15' : 'bg-foreground/[0.08]',
                )}
              />
            ) : null}
          </div>
          <div className={cn('min-w-0 flex-1', !_isLast && 'pb-2.5')}>{children}</div>
        </div>
      </Collapsible>
    </StepContext.Provider>
  );
}

export function ThoughtChainTrigger({
  children,
  meta,
}: {
  children: React.ReactNode;
  /** Right-aligned detail such as a model name. */
  meta?: React.ReactNode;
}) {
  const { open, status } = useStep();
  return (
    <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-1.5 text-left outline-none select-none focus-visible:rounded focus-visible:ring-[3px] focus-visible:ring-ring">
      <span
        className={cn(
          'text-[13px] leading-5',
          status === 'active' && 'text-shimmer font-medium',
          status === 'done' && 'text-foreground/80',
          status === 'pending' && 'text-muted-foreground/70',
          status === 'error' && 'text-destructive',
        )}
      >
        {children}
      </span>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          'size-3.5 text-muted-foreground/60 opacity-0 transition-[transform,opacity] duration-200 group-hover:opacity-100',
          open && 'rotate-180 opacity-100',
        )}
      />
      {meta ? <span className="ml-auto shrink-0 font-mono text-2xs text-muted-foreground">{meta}</span> : null}
    </CollapsibleTrigger>
  );
}

export function ThoughtChainContent({ children }: { children: React.ReactNode }) {
  const { open } = useStep();
  return (
    <CollapsibleContent forceMount>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="content"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-1">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </CollapsibleContent>
  );
}

export function ThoughtChainItem({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 py-0.5">
      <span className="mt-2 size-1 shrink-0 rounded-full bg-foreground/20" aria-hidden="true" />
      <span className="text-xs leading-relaxed text-muted-foreground">{children}</span>
    </div>
  );
}
