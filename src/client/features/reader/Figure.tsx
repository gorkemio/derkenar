import { ArrowsOut, DownloadSimple } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import type { DiagramItem } from '../../../shared/types.js';
import { safeRenderSvg, sanitizeSvgMarkup } from '@/sanitize';
import { Button } from '@/ui/button';
import { Dialog, DialogContent } from '@/ui/dialog';
import { Tip } from '@/ui/tooltip';

function SvgPlate({ svg, className }: { svg: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) void safeRenderSvg(ref.current, svg);
  }, [svg]);
  return <div ref={ref} className={className} />;
}

export async function downloadSvg(diagram: DiagramItem) {
  const markup = await sanitizeSvgMarkup(diagram.svgContent);
  if (!markup) return;
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${diagram.title.toLocaleLowerCase('tr').replace(/[^a-z0-9ğüşıöç]+/gi, '-').replace(/^-|-$/g, '') || 'sekil'}.svg`;
  a.click();
  // Hemen iptal etmek bazı tarayıcılarda indirmeyi yarıda keser
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Metnin içinde, OCR'nin bulduğu yerde duran şekil. Gece'de bile renkleri bozulmasın diye
 * sıcak kâğıt bir levha üzerinde gösterilir (karanlık defterin içine yapıştırılmış bir baskı gibi).
 */
export function Figure({ diagram, number }: { diagram: DiagramItem; number: number }) {
  const [open, setOpen] = useState(false);
  const plate =
    'figure-plate rounded-[8px] bg-[#efeadf] p-5 text-[#1c1a17] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)] [&_svg]:mx-auto';

  return (
    <figure className="group/figure my-2 not-italic">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full cursor-zoom-in rounded-[8px] text-left transition-transform duration-(--dur-2) ease-out hover:-translate-y-px"
        aria-label={`Şekil ${number}: ${diagram.title}. Büyütmek için tıkla.`}
      >
        <SvgPlate svg={diagram.svgContent} className={plate} />
      </button>
      <figcaption className="mt-2.5 flex items-baseline justify-between gap-4 font-ui text-ui text-ink-3">
        <span className="min-w-0">
          <span className="font-medium text-ink-2">Şekil {number}</span>
          <span className="mx-1.5">·</span>
          <span className="font-read italic">{diagram.title}</span>
        </span>
        <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-focus-within/figure:opacity-100 group-hover/figure:opacity-100">
          <Tip label="Büyüt">
            <Button variant="ghost" size="icon-sm" aria-label="Şekli büyüt" onClick={() => setOpen(true)}>
              <ArrowsOut />
            </Button>
          </Tip>
          <Tip label="SVG olarak indir">
            <Button variant="ghost" size="icon-sm" aria-label="SVG olarak indir" onClick={() => void downloadSvg(diagram)}>
              <DownloadSimple />
            </Button>
          </Tip>
        </span>
      </figcaption>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={`Şekil ${number} · ${diagram.title}`}
          description={`Sayfa ${diagram.pageNumber}`}
          className="top-[6vh] w-[min(60rem,calc(100vw-2rem))] p-5"
        >
          <SvgPlate svg={diagram.svgContent} className={`${plate} mt-4 min-h-[50vh] p-8 [&_svg]:max-h-[70vh]`} />
          <div className="mt-4 flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => void downloadSvg(diagram)}>
              <DownloadSimple /> SVG olarak indir
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </figure>
  );
}
