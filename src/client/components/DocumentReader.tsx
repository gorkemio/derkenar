import { ChevronLeft, ChevronRight, Download, Maximize2, Shapes, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { safeRenderSvg } from '@/sanitize';
import type { DiagramItem, DocumentDetail } from '../../shared/types.js';

function SafeSvgCanvas({ svg, className }: { svg: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    void safeRenderSvg(el, svg);
  }, [svg]);

  return (
    <div
      ref={ref}
      className={cn(
        'svg-diagram-stage flex min-h-40 items-center justify-center overflow-auto rounded-lg bg-white p-4 text-zinc-900 shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.04)] dark:bg-zinc-100',
        className,
      )}
    />
  );
}

function renderInlineFormatting(text: string, onDiagramClick?: () => void): ReactNode[] {
  // Pure React formatting for **bold**, `code`, and [Diyagram #...] markers (zero unsafe HTML)
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-[5px] bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\[(?:Diyagram|RAG|Şema|Şekil|Tablo)[^\]]*\]$/i.test(part)) {
      const label = part.slice(1, -1);
      const chipClass =
        'mx-0.5 inline-flex translate-y-[-1px] items-center gap-1 rounded-md bg-accent/[0.09] px-1.5 py-0.5 align-middle text-xs font-medium text-accent';
      return onDiagramClick ? (
        <button
          key={idx}
          type="button"
          onClick={onDiagramClick}
          className={cn(chipClass, 'cursor-pointer transition-colors hover:bg-accent/[0.16] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring')}
        >
          <Shapes className="size-3" aria-hidden="true" />
          {label}
        </button>
      ) : (
        <span key={idx} className={chipClass}>
          <Shapes className="size-3" aria-hidden="true" />
          {label}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

type ProseBlock =
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'p'; text: string };

function parseEditorialBlocks(raw: string): ProseBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ProseBlock[] = [];
  let paraBuf: string[] = [];

  const flushParagraph = () => {
    if (paraBuf.length === 0) return;
    blocks.push({ kind: 'p', text: paraBuf.join(' ').trim() });
    paraBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      flushParagraph();
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushParagraph();
      blocks.push({ kind: 'h3', text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushParagraph();
      blocks.push({ kind: 'h2', text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushParagraph();
      blocks.push({ kind: 'h1', text: trimmed.slice(2).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph();
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    paraBuf.push(trimmed);
    i += 1;
  }

  flushParagraph();
  return blocks;
}

function EditorialProse({ text, onDiagramClick }: { text: string; onDiagramClick?: () => void }) {
  const blocks = parseEditorialBlocks(text);
  const fmt = (t: string) => renderInlineFormatting(t, onDiagramClick);

  return (
    <div className="flex flex-col gap-5 text-[16px] leading-[1.72] text-foreground/88">
      {blocks.map((block, i) => {
        if (block.kind === 'h1') {
          return (
            <h1 key={i} className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-foreground text-balance">
              {block.text}
            </h1>
          );
        }
        if (block.kind === 'h2') {
          return (
            <h2 key={i} className="mt-4 text-[19px] leading-snug font-semibold tracking-[-0.015em] text-foreground">
              {block.text}
            </h2>
          );
        }
        if (block.kind === 'h3') {
          return (
            <h3 key={i} className="mt-2 text-[16px] font-semibold tracking-[-0.01em] text-foreground">
              {block.text}
            </h3>
          );
        }
        if (block.kind === 'quote') {
          return (
            <blockquote key={i} className="border-l-2 border-accent/60 pl-4 text-foreground/75">
              {fmt(block.text)}
            </blockquote>
          );
        }
        if (block.kind === 'ul') {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
              {block.items.map((item, li) => (
                <li key={li} className="pl-1">{fmt(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'ol') {
          return (
            <ol key={i} className="list-decimal space-y-1.5 pl-5 marker:font-mono marker:text-[13px] marker:text-muted-foreground">
              {block.items.map((item, li) => (
                <li key={li} className="pl-1">{fmt(item)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i} className="text-pretty">
            {fmt(block.text)}
          </p>
        );
      })}
    </div>
  );
}

function downloadSvgFile(diagram: DiagramItem) {
  const blob = new Blob([diagram.svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement('a');
  a.href = url;
  a.download = `${diagram.title.toLowerCase().replace(/[^a-z0-9ğüşıöç-]+/gi, '-')}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export function DocumentReader({
  document: doc,
  activePage,
  onPageChange,
  onOpenDiagrams,
  view = 'reader',
}: {
  document: DocumentDetail;
  activePage: number;
  onPageChange: (page: number) => void;
  onOpenDiagrams?: () => void;
  view?: 'reader' | 'diagrams';
}) {
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const [zoomedDiagram, setZoomedDiagram] = useState<DiagramItem | null>(null);

  useEffect(() => {
    const dialog = lightboxRef.current;
    if (!dialog) return;
    if (zoomedDiagram && !dialog.open) dialog.showModal();
  }, [zoomedDiagram]);

  const currentPage = doc.pages.find((p) => p.page === activePage) ?? doc.pages[0];
  const pageIdx = currentPage ? doc.pages.indexOf(currentPage) : 0;

  if (view === 'diagrams') {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8 sm:px-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-foreground">Diyagramlar</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Belgeden çıkarılan ve güvenli şekilde temizlenen vektörel şemalar.
            </p>
          </div>
          <span className="font-mono text-2xs tabular-nums text-muted-foreground">
            {doc.diagrams.length} SVG
          </span>
        </div>

        {doc.diagrams.length === 0 ? (
          <div className="relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border border-dashed border-foreground/15 px-6 py-16 text-center">
            <div aria-hidden="true" className="bg-dots absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
            <span className="relative grid size-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground">
              <Shapes className="size-5" aria-hidden="true" />
            </span>
            <p className="relative text-sm font-medium text-foreground">Bu belgede diyagram bulunamadı</p>
            <p className="relative max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Grafik veya akış şeması içeren PDF ve görselleri{' '}
              <code className="font-mono text-foreground">dots-ocr</code> ile yüklediğinizde şemalar
              burada SVG olarak toplanır.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {doc.diagrams.map((diagram) => (
              <article
                key={diagram.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-[0_8px_24px_-12px_rgb(0_0_0/0.18)]"
              >
                <button
                  type="button"
                  onClick={() => setZoomedDiagram(diagram)}
                  aria-label={`${diagram.title} diyagramını büyüt`}
                  className="bg-dots relative cursor-zoom-in p-5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <SafeSvgCanvas svg={diagram.svgContent} className="pointer-events-none min-h-44" />
                  <span className="absolute top-3 right-3 grid size-7 place-items-center rounded-md border border-border bg-card text-muted-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                    <Maximize2 className="size-3.5" aria-hidden="true" />
                  </span>
                </button>
                <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-medium text-foreground">{diagram.title}</h3>
                    <p className="font-mono text-2xs text-muted-foreground">Sayfa {diagram.pageNumber}</p>
                  </div>
                  <Button variant="ghost" size="xs" onClick={() => downloadSvgFile(diagram)}>
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>SVG</span>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <dialog
          ref={lightboxRef}
          className="studio-dialog w-[min(920px,calc(100vw-2rem))]"
          aria-labelledby="diagram-zoom-title"
          onClose={() => {
            if (lightboxRef.current) lightboxRef.current.returnValue = '';
            setZoomedDiagram(null);
          }}
          {...({ closedby: 'any' } as Record<string, string>)}
        >
          {zoomedDiagram ? (
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
                <h1 id="diagram-zoom-title" className="flex min-w-0 items-baseline gap-2 text-sm font-semibold">
                  <span className="truncate">{zoomedDiagram.title}</span>
                  <span className="shrink-0 font-mono text-2xs font-normal text-muted-foreground">
                    Sayfa {zoomedDiagram.pageNumber}
                  </span>
                </h1>
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => downloadSvgFile(zoomedDiagram)}>
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>SVG indir</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Kapat"
                    onClick={() => lightboxRef.current?.close()}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div className="bg-dots p-6">
                <SafeSvgCanvas svg={zoomedDiagram.svgContent} className="min-h-[360px]" />
              </div>
            </div>
          ) : null}
        </dialog>
      </div>
    );
  }

  const pageDiagrams = doc.diagrams.filter((d) => d.pageNumber === currentPage?.page);
  const multiPage = doc.pages.length > 1;

  return (
    <div className="mx-auto flex w-full max-w-[920px] gap-8 px-6 py-10 sm:px-10">
      {multiPage ? (
        <nav aria-label="Sayfalar" className="sticky top-10 hidden h-fit w-14 shrink-0 flex-col gap-0.5 lg:flex">
          <span className="mb-1.5 px-2 font-mono text-2xs text-muted-foreground uppercase">Sayfa</span>
          {doc.pages.map((p) => {
            const selected = p.page === currentPage?.page;
            return (
              <button
                key={p.page}
                type="button"
                onClick={() => onPageChange(p.page)}
                aria-current={selected ? 'page' : undefined}
                className={cn(
                  'relative h-7 cursor-pointer rounded-md px-2 text-left font-mono text-xs tabular-nums transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  selected
                    ? 'bg-foreground/[0.06] font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {selected ? <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" aria-hidden="true" /> : null}
                {String(p.page).padStart(2, '0')}
              </button>
            );
          })}
        </nav>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="mb-6 flex items-center justify-between gap-3 border-b border-border pb-3">
          <p className="font-mono text-2xs text-muted-foreground">
            {doc.filename}
            {currentPage ? ` · sayfa ${currentPage.page}/${doc.pages.length}` : ''}
          </p>
          {multiPage ? (
            <div className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Önceki sayfa"
                disabled={pageIdx <= 0}
                onClick={() => onPageChange(doc.pages[pageIdx - 1].page)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Sonraki sayfa"
                disabled={pageIdx >= doc.pages.length - 1}
                onClick={() => onPageChange(doc.pages[pageIdx + 1].page)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>

        <article className="max-w-[68ch]">
          <EditorialProse
            text={currentPage?.text || doc.rawText || 'Bu sayfada çıkarılmış metin bulunmuyor.'}
            onDiagramClick={doc.diagrams.length > 0 ? onOpenDiagrams : undefined}
          />
        </article>

        {pageDiagrams.length > 0 ? (
          <section className="mt-10 flex max-w-[68ch] flex-col gap-3">
            <h2 className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
              <Shapes className="size-3.5" aria-hidden="true" />
              Bu sayfadaki şemalar
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {pageDiagrams.map((diagram) => (
                <figure key={diagram.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
                  <div className="bg-dots p-4">
                    <SafeSvgCanvas svg={diagram.svgContent} className="min-h-32 p-3" />
                  </div>
                  <figcaption className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                    <span className="truncate text-xs font-medium text-foreground">{diagram.title}</span>
                    <Button variant="ghost" size="xs" onClick={() => downloadSvgFile(diagram)}>
                      <Download className="size-3" aria-hidden="true" />
                      SVG
                    </Button>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
