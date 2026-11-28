/**
 * Adapted from 21st.dev `kokonutd/ai-citations` (id 39090, kokonutui, MIT).
 * Answer text with inline source chips; hovering/focusing a chip shows a floating
 * preview card of the cited passage, and a collapsible numbered source list sits below.
 * Changes: sources are document passages (page + score) instead of URLs, chips/rows call
 * `onOpenSource` (jump to page) instead of linking out, Derkenar tokens, Turkish copy.
 */
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Fragment, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface PassageSource {
  id: string;
  /** 1-based position in the retrieved list (what the model calls "Kaynak N"). */
  index: number;
  documentTitle: string;
  pageNumber: number;
  snippet: string;
  /** Reranker relevance 0..1 */
  score?: number;
}

export interface AnswerPart {
  text: string;
  cite?: string[];
}

interface AICitationsProps {
  parts: AnswerPart[];
  sources: PassageSource[];
  onOpenSource?: (source: PassageSource) => void;
  /** Show every retrieved source in the list, not only the cited ones. */
  listAllSources?: boolean;
  className?: string;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const CARD_WIDTH = 320;
const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 90;
const WARM_MS = 400;

interface Preview {
  part: number;
  x: number;
  y: number;
}

function usePreview() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [warm, setWarm] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClosed = useRef(0);

  const clear = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const show = useCallback(
    (next: Preview, immediate = false) => {
      clear();
      const isWarm = preview !== null || Date.now() - lastClosed.current < WARM_MS;
      if (immediate || isWarm) {
        setWarm(preview !== null);
        setPreview(next);
        return;
      }
      openTimer.current = setTimeout(() => {
        setWarm(false);
        setPreview(next);
      }, OPEN_DELAY_MS);
    },
    [preview, clear],
  );

  const hide = useCallback(
    (immediate = false) => {
      clear();
      const close = () => {
        lastClosed.current = Date.now();
        setPreview(null);
      };
      if (immediate) close();
      else closeTimer.current = setTimeout(close, CLOSE_DELAY_MS);
    },
    [clear],
  );

  useEffect(() => clear, [clear]);
  return { preview, warm, show, hide };
}

/** Minimal, HTML-free inline markdown: **bold** and `code`. */
function formatInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code key={i} className="rounded-[5px] bg-foreground/[0.06] px-1 py-0.5 font-mono text-[0.85em]">
          {seg.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{seg}</Fragment>;
  });
}

function IndexBadge({ n, className }: { n: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-4 shrink-0 place-items-center rounded-[4px] bg-foreground/[0.08] font-mono text-[10px] font-medium text-foreground/70 tabular-nums',
        className,
      )}
    >
      {n}
    </span>
  );
}

export function AICitations({ parts, sources, onOpenSource, listAllSources = false, className }: AICitationsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { preview, warm, show, hide } = usePreview();
  const [hoveredSource, setHoveredSource] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const previewId = useId();
  const listId = useId();

  const byId = new Map(sources.map((s) => [s.id, s]));
  const citedIds = new Set(parts.flatMap((p) => p.cite ?? []));
  const listed = listAllSources ? sources : sources.filter((s) => citedIds.has(s.id));

  const place = (index: number, chip: HTMLElement): Preview => {
    const root = rootRef.current?.getBoundingClientRect();
    const rect = chip.getBoundingClientRect();
    const width = Math.min(CARD_WIDTH, root?.width ?? CARD_WIDTH);
    const left = rect.left - (root?.left ?? 0) + rect.width / 2 - width / 2;
    const max = (root?.width ?? width) - width;
    return {
      part: index,
      x: Math.min(Math.max(0, left), Math.max(0, max)),
      y: rect.top - (root?.top ?? 0) - 8,
    };
  };

  const active = preview ? parts[preview.part] : null;
  const activeSources = (active?.cite ?? [])
    .map((id) => byId.get(id))
    .filter((s): s is PassageSource => Boolean(s));

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [preview, hide]);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className={cn('relative w-full', className)}>
        <div className="text-[15px] leading-7 whitespace-pre-wrap text-foreground/90">
          {parts.map((part, index) => {
            const partSources = (part.cite ?? [])
              .map((id) => byId.get(id))
              .filter((s): s is PassageSource => Boolean(s));
            if (partSources.length === 0) {
              return <span key={index}>{formatInline(part.text)}</span>;
            }
            const first = partSources[0];
            const isActive = preview?.part === index;
            const isLinked = partSources.some((s) => s.id === hoveredSource);
            return (
              <span key={index}>
                <span
                  className={cn(
                    'rounded-[3px] decoration-1 underline-offset-4 transition-[background-color,text-decoration-color] duration-150',
                    isActive || isLinked
                      ? 'bg-accent/10 underline decoration-accent/50'
                      : 'bg-transparent underline decoration-transparent',
                  )}
                >
                  {formatInline(part.text)}
                </span>{' '}
                <button
                  type="button"
                  aria-describedby={isActive ? previewId : undefined}
                  aria-label={`Kaynak: ${partSources.map((s) => `sayfa ${s.pageNumber}`).join(', ')}`}
                  className={cn(
                    'inline-flex h-5 translate-y-[-1px] cursor-pointer items-center gap-1 rounded-full py-0 pr-1.5 pl-0.5 align-middle font-mono text-[11px] font-medium whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring',
                    isActive || isLinked
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-foreground/[0.07] text-foreground/75 hover:bg-foreground/[0.12]',
                  )}
                  onBlur={() => hide(true)}
                  onClick={() => onOpenSource?.(first)}
                  onFocus={(e) => show(place(index, e.currentTarget), true)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') show(place(index, e.currentTarget));
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') hide();
                  }}
                >
                  <IndexBadge
                    n={first.index}
                    className={cn('rounded-full', (isActive || isLinked) && 'bg-white/20 text-current')}
                  />
                  s.{first.pageNumber}
                  {partSources.length > 1 ? <span className="opacity-60">+{partSources.length - 1}</span> : null}
                </button>
              </span>
            );
          })}
        </div>

        <AnimatePresence>
          {preview && activeSources.length > 0 ? (
            <motion.div
              id={previewId}
              role="tooltip"
              className="pointer-events-none absolute top-0 left-0 z-20"
              initial={{ opacity: 0, scale: 0.97, x: preview.x, y: preview.y }}
              animate={{ opacity: 1, scale: 1, x: preview.x, y: preview.y }}
              exit={{ opacity: 0, scale: 0.97 }}
              style={{
                transformOrigin: '50% 0%',
                width: Math.min(CARD_WIDTH, rootRef.current?.offsetWidth ?? CARD_WIDTH),
              }}
              transition={{
                opacity: { duration: 0.14, ease: EASE_OUT },
                scale: { duration: 0.14, ease: EASE_OUT },
                x: warm ? { duration: 0.22, ease: EASE_OUT } : { duration: 0 },
                y: warm ? { duration: 0.22, ease: EASE_OUT } : { duration: 0 },
              }}
            >
              <div className="-translate-y-full rounded-xl border border-border bg-popover p-1 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.35)] dark:border-foreground/15 dark:shadow-[0_16px_40px_-8px_rgb(0_0_0/0.7)]">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={preview.part}
                    initial={{ opacity: 0, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, filter: 'blur(2px)' }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                  >
                    {activeSources.map((s) => (
                      <div key={s.id} className="rounded-lg p-2.5">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <IndexBadge n={s.index} />
                          <span className="truncate">{s.documentTitle}</span>
                          <span className="ml-auto shrink-0 font-mono text-2xs tabular-nums">
                            sayfa {s.pageNumber}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed text-foreground/85">{s.snippet}</p>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {listed.length > 0 ? (
          <div className="mt-4">
            <button
              type="button"
              aria-controls={listId}
              aria-expanded={listOpen}
              onClick={() => setListOpen((o) => !o)}
              className="flex cursor-pointer items-center gap-2 rounded-full py-1 pr-2.5 pl-1 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <span className="flex -space-x-1">
                {listed.slice(0, 4).map((s) => (
                  <IndexBadge key={s.id} n={s.index} className="size-5 rounded-full bg-secondary ring-2 ring-background" />
                ))}
              </span>
              {listed.length} kaynak
              <ChevronDown
                aria-hidden="true"
                className={cn('size-3.5 transition-transform duration-200', listOpen && 'rotate-180')}
              />
            </button>
            <AnimatePresence initial={false}>
              {listOpen ? (
                <motion.ol
                  id={listId}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  {listed.map((s) => (
                    <li key={s.id} className="pt-1 first:pt-2">
                      <button
                        type="button"
                        onClick={() => onOpenSource?.(s)}
                        onBlur={() => setHoveredSource(null)}
                        onFocus={() => setHoveredSource(s.id)}
                        onPointerEnter={() => setHoveredSource(s.id)}
                        onPointerLeave={() => setHoveredSource(null)}
                        className="group/source flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-[3px] focus-visible:ring-ring"
                      >
                        <IndexBadge n={s.index} className="mt-0.5" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-xs">
                            <span className="truncate font-medium text-foreground">{s.documentTitle}</span>
                            <span className="shrink-0 font-mono text-2xs text-muted-foreground">s.{s.pageNumber}</span>
                            {typeof s.score === 'number' ? (
                              <span className="ml-auto shrink-0 font-mono text-2xs text-muted-foreground tabular-nums">
                                {s.score.toFixed(3)}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                            {s.snippet}
                          </span>
                        </span>
                        <ArrowUpRight
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover/source:text-foreground"
                        />
                      </button>
                    </li>
                  ))}
                </motion.ol>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}
      </div>
    </MotionConfig>
  );
}
