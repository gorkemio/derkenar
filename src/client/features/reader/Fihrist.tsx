import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { blockId, type Heading } from './typeset';

/**
 * Fihrist: sol kenarda başlıklar için kısa çentikler. Üzerine gelince başlık listesi açılır;
 * okunan bölümün çentiği işaret renginde durur. Başlık azsa sayfa çentikleri gösterilir.
 */
export function Fihrist({
  headings,
  pages,
  scrollRoot,
  onJump,
}: {
  headings: Heading[];
  pages: number[];
  scrollRoot: React.RefObject<HTMLElement | null>;
  onJump: (page: number, index: number) => void;
}) {
  const items =
    headings.length >= 2
      ? headings.map((h) => ({ key: `${h.page}:${h.index}`, page: h.page, index: h.index, level: h.level, label: h.text }))
      : pages.length > 1
        ? pages.map((p) => ({ key: `p${p}`, page: p, index: -1, level: 1 as const, label: `Sayfa ${p}` }))
        : [];
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const root = scrollRoot.current;
    if (!root || items.length === 0) return;
    const els = items
      .map((it) => (it.index >= 0 ? document.getElementById(blockId(it.page, it.index)) : root.querySelector(`section[data-page="${it.page}"]`)))
      .filter((el): el is HTMLElement => !!el);
    const onScroll = () => {
      const top = root.getBoundingClientRect().top + 120;
      let current: string | null = items[0]?.key ?? null;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= top) current = items[i].key;
      });
      setActive(current);
    };
    onScroll();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollRoot, items.length]);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Fihrist"
      className="group/fihrist relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <ol className="flex flex-col gap-2 py-2">
        {items.map((it) => (
          <li key={it.key} className="flex h-1.5 items-center">
            <span
              className={cn(
                'block h-px rounded-full transition-[background-color,width] duration-(--dur-2)',
                it.level === 1 ? 'w-5' : it.level === 2 ? 'w-3.5' : 'w-2',
                active === it.key ? 'w-6 bg-mark' : 'bg-ink-4',
              )}
            />
          </li>
        ))}
      </ol>
      <div
        className={cn(
          'absolute top-0 left-0 z-30 w-64 rounded-float border border-float-border bg-float p-1.5 shadow-float backdrop-blur-xl transition-[opacity,transform] duration-(--dur-2) ease-out',
          open ? 'translate-x-0 opacity-100' : 'pointer-events-none -translate-x-1 opacity-0',
        )}
      >
        <p className="px-2 pt-1 pb-1.5 text-meta text-ink-3">Fihrist</p>
        <ol className="max-h-[60vh] overflow-y-auto">
          {items.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                onClick={() => {
                  onJump(it.page, it.index);
                  setOpen(false);
                }}
                className={cn(
                  'block w-full cursor-pointer truncate rounded-[5px] px-2 py-1.5 text-left text-ui transition-colors hover:bg-hover',
                  it.level === 2 && 'pl-5',
                  it.level === 3 && 'pl-8',
                  active === it.key ? 'text-ink' : 'text-ink-2',
                )}
              >
                {it.label}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
