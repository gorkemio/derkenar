import { ChatCircleText, Copy, NotePencil, Sparkle } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { NoteAnchor } from '../../../shared/types.js';
import { cn } from '@/lib/utils';
import { floatSurface } from '@/ui/popover';
import { useDoc } from './DocContext';

interface SelState {
  text: string;
  anchor: NoteAnchor;
  x: number;
  y: number;
  below: boolean;
}

/**
 * Okuyucuda metin seçilince seçimin üstünde beliren çubuk.
 * Açıkla: seçili pasajı kenarda açıklatır · Sor: soru alanına pasajı ekler ·
 * Not düş: kişisel not · Kopyala.
 */
export function SelectionBar({ containerRef }: { containerRef: React.RefObject<HTMLElement | null> }) {
  const { ask, setDraft } = useDoc();
  const [sel, setSel] = useState<SelState | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const read = () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || s.rangeCount === 0) return setSel(null);
      const range = s.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return setSel(null);
      const text = s.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 3) return setSel(null);
      const startEl = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement) as Element | null;
      const blockEl = startEl?.closest<HTMLElement>('[data-block]');
      if (!blockEl) return setSel(null);
      const rect = range.getBoundingClientRect();
      const below = rect.top < 120;
      setSel({
        text: text.slice(0, 1200),
        anchor: { page: Number(blockEl.dataset.page), block: Number(blockEl.dataset.block) },
        x: rect.left + rect.width / 2,
        y: below ? rect.bottom + 10 : rect.top - 10,
        below,
      });
    };

    const onUp = (e: MouseEvent | KeyboardEvent) => {
      if (barRef.current?.contains(e.target as Node)) return;
      window.setTimeout(read, 0);
    };
    const onDown = (e: MouseEvent) => {
      if (barRef.current?.contains(e.target as Node)) return;
      setSel(null);
    };
    const onScroll = () => setSel(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSel(null);
      else if (e.shiftKey) onUp(e);
    };

    document.addEventListener('mouseup', onUp);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keyup', onKey);
    root.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keyup', onKey);
      root.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [containerRef]);

  if (!sel) return null;

  const done = () => {
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  const actions = [
    {
      label: 'Açıkla',
      icon: Sparkle,
      run: () => {
        void ask({ query: '', kind: 'explain', quote: sel.text, anchor: sel.anchor });
        done();
      },
    },
    {
      label: 'Sor',
      icon: ChatCircleText,
      run: () => {
        setDraft({ mode: 'ask', quote: sel.text, anchor: sel.anchor });
        done();
      },
    },
    {
      label: 'Not düş',
      icon: NotePencil,
      run: () => {
        setDraft({ mode: 'note', quote: sel.text, anchor: sel.anchor });
        done();
      },
    },
    {
      label: 'Kopyala',
      icon: Copy,
      run: () => {
        void navigator.clipboard?.writeText(sel.text);
        toast('Kopyalandı');
        done();
      },
    },
  ];

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Seçili metin"
      className={cn(floatSurface, 'fixed z-40 flex -translate-x-1/2 items-center gap-0.5 p-1 animate-[rise_var(--dur-2)_var(--ease-out)]', !sel.below && '-translate-y-full')}
      style={{ left: Math.max(150, Math.min(window.innerWidth - 150, sel.x)), top: sel.y }}
    >
      {actions.map((a, i) => (
        <button
          key={a.label}
          type="button"
          onClick={a.run}
          className={cn(
            'flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[6px] px-2.5 text-ui font-medium transition-colors hover:bg-hover',
            i === 0 ? 'text-mark' : 'text-ink-2 hover:text-ink',
          )}
        >
          <a.icon size={15} weight={i === 0 ? 'fill' : 'regular'} />
          {a.label}
        </button>
      ))}
    </div>
  );
}
