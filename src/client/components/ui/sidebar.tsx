'use client';

/**
 * Adapted from 21st.dev `wensity/sidebar` (id: 31454)
 * Collapsible desktop rail (264px <-> 64px) with spring-gliding active pill & fading labels.
 */

import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

interface SidebarContextValue {
  collapsed: boolean;
  toggleCollapsed: () => void;
  navId: string;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const ctx = React.useContext(SidebarContext);
  if (!ctx) throw new Error('Sidebar components must be rendered inside <Sidebar>.');
  return ctx;
}

export interface SidebarRootProps extends React.HTMLAttributes<HTMLElement> {
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  width?: number;
  collapsedWidth?: number;
}

export function SidebarRoot({
  collapsed: controlled,
  defaultCollapsed = false,
  onCollapsedChange,
  width = 264,
  collapsedWidth = 64,
  className,
  style,
  children,
  ...props
}: SidebarRootProps) {
  const reactId = React.useId();
  const reduce = useReducedMotion() ?? false;
  const [internal, setInternal] = React.useState(defaultCollapsed);
  const isControlled = controlled !== undefined;
  const collapsed = isControlled ? controlled : internal;

  const toggleCollapsed = React.useCallback(() => {
    const next = !collapsed;
    if (!isControlled) setInternal(next);
    onCollapsedChange?.(next);
  }, [collapsed, isControlled, onCollapsedChange]);

  const ctx = React.useMemo(
    () => ({ collapsed, toggleCollapsed, navId: `studio-sidebar-${reactId}` }),
    [collapsed, toggleCollapsed, reactId],
  );

  return (
    <SidebarContext.Provider value={ctx}>
      <aside
        data-slot="sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        style={{
          ...style,
          width: collapsed ? collapsedWidth : width,
          transition: reduce ? 'none' : 'width 220ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
        className={cn(
          'relative isolate flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-sidebar text-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </aside>
    </SidebarContext.Provider>
  );
}

export function SidebarFadingLabel({
  show,
  className,
  children,
}: {
  show: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.12, ease: EASE_OUT }}
          className={className}
        >
          {children}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

export function SidebarHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { collapsed } = useSidebar();
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        'flex h-13 shrink-0 items-center',
        collapsed ? 'justify-center px-2' : 'justify-between gap-2 pr-2.5 pl-4',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function SidebarToggle({ className }: { className?: string }) {
  const { collapsed, toggleCollapsed } = useSidebar();
  return (
    <button
      type="button"
      onClick={toggleCollapsed}
      aria-label={collapsed ? 'Kütüphaneyi genişlet' : 'Kütüphaneyi daralt'}
      aria-expanded={!collapsed}
      title={collapsed ? 'Kütüphaneyi genişlet' : 'Kütüphaneyi daralt'}
      className={cn(
        'flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring',
        className,
      )}
    >
      {collapsed ? (
        <PanelLeftOpen className="size-4" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function SidebarNav({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { navId } = useSidebar();
  return (
    <div
      id={navId}
      data-slot="sidebar-nav"
      className={cn('studio-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-2', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function SidebarSection({
  label,
  trailing,
  className,
  children,
}: {
  label?: string;
  trailing?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const { collapsed } = useSidebar();
  return (
    <div role="group" aria-label={label} className={cn('py-1', className)}>
      {label ? (
        <div
          className={cn(
            'flex items-center justify-between px-4 pb-1.5 pt-2',
            collapsed && 'hidden',
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
          {trailing}
        </div>
      ) : null}
      <div className="flex flex-col gap-0.5 px-2">{children}</div>
    </div>
  );
}

export function SidebarItemRow({
  active = false,
  icon,
  title,
  subtitle,
  action,
  onClick,
}: {
  active?: boolean;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  onClick: () => void;
}) {
  const { collapsed, navId } = useSidebar();
  const reduce = useReducedMotion() ?? false;

  return (
    <div
      className={cn(
        'group/row relative flex items-center rounded-lg transition-colors',
        collapsed ? 'justify-center' : 'pr-1',
      )}
    >
      {active ? (
        reduce ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-lg bg-card shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)] dark:bg-foreground/[0.07] dark:shadow-none"
          />
        ) : (
          <motion.span
            layoutId={`${navId}-active-pill`}
            aria-hidden="true"
            transition={{ type: 'spring', stiffness: 520, damping: 40 }}
            className="pointer-events-none absolute inset-0 rounded-lg bg-card shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)] dark:bg-foreground/[0.07] dark:shadow-none"
          />
        )
      ) : null}

      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'true' : undefined}
        title={collapsed ? title : undefined}
        className={cn(
          'relative z-10 flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring',
          collapsed && 'justify-center px-0',
          active
            ? 'text-foreground'
            : 'text-foreground/80 hover:bg-foreground/[0.045] hover:text-foreground',
        )}
      >
        <span className="shrink-0">{icon}</span>
        {!collapsed ? (
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block truncate text-[13px] leading-5 text-foreground',
                active ? 'font-medium' : 'font-normal',
              )}
            >
              {title}
            </span>
            {subtitle ? (
              <span className="block truncate font-mono text-2xs text-muted-foreground">
                {subtitle}
              </span>
            ) : null}
          </span>
        ) : null}
      </button>

      {!collapsed && action ? (
        <div className="relative z-10 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function SidebarFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { collapsed } = useSidebar();
  return (
    <div
      data-slot="sidebar-footer"
      className={cn(
        'shrink-0 p-2.5',
        collapsed && 'flex flex-col items-center gap-2 px-2',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
