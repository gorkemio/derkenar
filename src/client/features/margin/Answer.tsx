import { Fragment, type ReactNode } from 'react';
import type { SearchHit } from '../../../shared/types.js';
import { citeLetter } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface CiteHandlers {
  onEnter: (c: SearchHit) => void;
  onLeave: () => void;
  onOpen: (c: SearchHit) => void;
}

const CITE_RE = /\[(\d+(?:\s*[,;]\s*\d+)*)\]|\[(?:Kaynak|Sayfa)\s*(\d+)[^\]]*\]/gi;

/** Metindeki atıf numaralarını kaynak sıralarına çevirir ([1] → 0). Eski "[Sayfa 3]" biçimi de okunur. */
function resolve(match: RegExpExecArray, citations: SearchHit[]): number[] {
  if (match[1]) {
    return match[1]
      .split(/[,;]/)
      .map((n) => Number.parseInt(n.trim(), 10) - 1)
      .filter((i) => i >= 0 && i < citations.length);
  }
  const n = Number.parseInt(match[2], 10);
  if (/Kaynak/i.test(match[0])) return n >= 1 && n - 1 < citations.length ? [n - 1] : [];
  const byPage = citations.findIndex((c) => c.pageNumber === n);
  return byPage >= 0 ? [byPage] : [];
}

/** Yanıtta geçen kaynak sıraları (tekrarsız, geçiş sırasıyla). */
export function citedIndexes(text: string, citations: SearchHit[]): number[] {
  const seen: number[] = [];
  for (const m of text.matchAll(CITE_RE)) {
    for (const i of resolve(m as RegExpExecArray, citations)) if (!seen.includes(i)) seen.push(i);
  }
  return seen;
}

function CiteMark({ indexes, citations, h }: { indexes: number[]; citations: SearchHit[]; h: CiteHandlers }) {
  return (
    <span className="whitespace-nowrap">
      {indexes.map((i) => {
        const c = citations[i];
        return (
          <button
            key={i}
            type="button"
            onMouseEnter={() => h.onEnter(c)}
            onMouseLeave={h.onLeave}
            onFocus={() => h.onEnter(c)}
            onBlur={h.onLeave}
            onClick={() => h.onOpen(c)}
            aria-label={`Kaynak ${citeLetter(i)}: sayfa ${c.pageNumber}`}
            className="relative -top-[0.45em] mx-px cursor-pointer rounded-[3px] px-[0.2em] font-ui text-[0.72em] leading-none font-semibold text-mark transition-colors hover:bg-mark-wash"
          >
            {citeLetter(i)}
          </button>
        );
      })}
    </span>
  );
}

function renderInline(text: string, citations: SearchHit[], h: CiteHandlers): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  const pushText = (t: string) => {
    for (const part of t.split(/(\*\*[^*]+\*\*)/g)) {
      if (!part) continue;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        out.push(
          <strong key={key++} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>,
        );
      } else out.push(<Fragment key={key++}>{part}</Fragment>);
    }
  };
  const re = new RegExp(CITE_RE.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // Atıftan önceki boşluğu yut: "bilgi [1]" → "bilgiᵃ"
    pushText(text.slice(last, m.index).replace(/\s+$/, ''));
    const idx = resolve(m, citations);
    if (idx.length) out.push(<CiteMark key={key++} indexes={idx} citations={citations} h={h} />);
    last = m.index + m[0].length;
  }
  pushText(text.slice(last));
  return out;
}

/** Model yanıtı: paragraflar, madde listeleri, kalın vurgu ve harfli atıflar. */
export function Answer({ text, citations, handlers, className }: { text: string; citations: SearchHit[]; handlers: CiteHandlers; className?: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: Array<{ kind: 'p' | 'ul' | 'ol'; items: string[] }> = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ kind: 'p', items: [] });
      continue;
    }
    const ul = line.match(/^[-*•]\s+(.*)$/);
    const ol = line.match(/^\d+[.)]\s+(.*)$/);
    const kind = ul ? 'ul' : ol ? 'ol' : 'p';
    const content = ul?.[1] ?? ol?.[1] ?? line.replace(/^#{1,6}\s+/, '');
    const prev = blocks[blocks.length - 1];
    if (prev && prev.kind === kind && (kind !== 'p' || prev.items.length > 0)) {
      if (kind === 'p') prev.items[prev.items.length - 1] += ` ${content}`;
      else prev.items.push(content);
    } else blocks.push({ kind, items: [content] });
  }

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {blocks
        .filter((b) => b.items.length)
        .map((b, i) =>
          b.kind === 'p' ? (
            <p key={i} className="pretty">
              {renderInline(b.items[0], citations, handlers)}
            </p>
          ) : (
            <ul key={i} className={cn('space-y-1 pl-5 marker:text-ink-3', b.kind === 'ul' ? 'list-disc' : 'list-decimal')}>
              {b.items.map((it, j) => (
                <li key={j} className="pl-1 pretty">
                  {renderInline(it, citations, handlers)}
                </li>
              ))}
            </ul>
          ),
        )}
    </div>
  );
}
