import { Fragment, type ReactNode } from 'react';
import { blockText, parseBlocks, type TextBlock } from '../../../shared/blocks.js';
import type { DiagramItem, DocumentPage } from '../../../shared/types.js';

/** **kalın** ve `kod` biçimlerini React öğelerine çevirir (HTML yok, güvenli). */
export function Inline({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="rounded-[4px] bg-press px-1 py-px font-ui text-[0.86em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export interface TypesetBlock {
  page: number;
  index: number;
  block: TextBlock;
  /** Metindeki şekil işaretine denk geliyorsa şekil */
  figure?: { diagram: DiagramItem; number: number };
}

export interface Heading {
  page: number;
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

/**
 * Belgenin bütün sayfalarını bloklara ayırır, şekil işaretlerini (ör. "[RAG Akış Şeması]")
 * belgenin şekilleriyle eşler ve başlık listesini (fihrist) çıkarır.
 */
export function typesetDocument(pages: DocumentPage[], diagrams: DiagramItem[]) {
  const out: Array<{ page: number; blocks: TypesetBlock[] }> = [];
  const headings: Heading[] = [];
  const used = new Set<string>();
  let figureNo = 0;

  for (const page of pages) {
    const blocks = parseBlocks(page.text).map<TypesetBlock>((block, index) => {
      if (block.kind === 'p') {
        const m = block.text.trim().match(/^\[(.+)\]$/);
        if (m) {
          const title = m[1].trim();
          const diagram =
            diagrams.find((d) => !used.has(d.id) && d.pageNumber === page.page && d.title === title) ??
            diagrams.find((d) => !used.has(d.id) && d.pageNumber === page.page);
          if (diagram) {
            used.add(diagram.id);
            figureNo += 1;
            return { page: page.page, index, block, figure: { diagram, number: figureNo } };
          }
        }
      }
      if (block.kind === 'h1' || block.kind === 'h2' || block.kind === 'h3') {
        headings.push({ page: page.page, index, level: block.kind === 'h1' ? 1 : block.kind === 'h2' ? 2 : 3, text: blockText(block) });
      }
      return { page: page.page, index, block };
    });
    out.push({ page: page.page, blocks });
  }

  // Metinde işareti olmayan şekiller sayfanın sonuna eklenir
  for (const d of diagrams) {
    if (used.has(d.id)) continue;
    const target = out.find((p) => p.page === d.pageNumber) ?? out[out.length - 1];
    if (!target) continue;
    figureNo += 1;
    target.blocks.push({ page: target.page, index: -1 - target.blocks.length, block: { kind: 'p', text: '' }, figure: { diagram: d, number: figureNo } });
  }

  return { pages: out, headings, figureCount: figureNo };
}

export function blockId(page: number, index: number) {
  return `b-${page}-${index}`;
}
