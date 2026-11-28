import { ArrowRight, AudioLines, FileUp, MessagesSquare, ScanText, Sparkles, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.md,.txt';

const PIPELINE = [
  { icon: FileUp, label: 'Yükle', model: 'PDF · görsel · md' },
  { icon: ScanText, label: 'OCR & şema', model: 'dots-ocr' },
  { icon: Sparkles, label: 'Anlamsal dizin', model: 'qwen3-embedding' },
  { icon: MessagesSquare, label: 'Kaynaklı sohbet', model: 'gemma-4-31b' },
  { icon: AudioLines, label: 'Podcast', model: 'voxcpm2 · 48 kHz' },
] as const;

export function EmptyState({ onUpload }: { onUpload: (file?: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  };

  return (
    <main className="studio-scroll flex flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-14">
        <p className="font-mono text-2xs tracking-wide text-muted-foreground uppercase">
          Araştırma defteri · Ses stüdyosu
        </p>
        <h1 className="mt-3 max-w-xl text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] text-foreground sm:text-[34px]">
          Ders notlarını oku, sorgula, <span className="text-accent">dinle</span>.
        </h1>
        <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
          Bir PDF ya da defter fotoğrafı bırak; metni ve şemaları çıkaralım, sayfa atıflı yanıtlar
          verelim ve iki sunuculu Türkçe bir mini podcast hazırlayalım.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'group relative mt-9 overflow-hidden rounded-2xl border border-dashed transition-colors',
            dragging
              ? 'border-accent bg-accent/[0.06]'
              : 'border-foreground/15 bg-card hover:border-foreground/25 dark:bg-foreground/[0.02]',
          )}
        >
          <div
            aria-hidden="true"
            className={cn(
              'bg-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)] transition-opacity',
              dragging ? 'opacity-100' : 'opacity-60',
            )}
          />
          <div className="relative flex flex-col items-center px-6 py-12 text-center">
            <span
              className={cn(
                'grid size-11 place-items-center rounded-xl border bg-background shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-colors',
                dragging ? 'border-accent/40 text-accent' : 'border-border text-foreground',
              )}
            >
              <Upload className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-medium text-foreground">
              {dragging ? 'Bırak, gerisini biz halledelim' : 'Dosyayı buraya sürükle'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              PDF (en fazla 20 sayfa), PNG / JPG / WEBP, Markdown veya düz metin
            </p>
            <div className="mt-5 flex items-center gap-2">
              <Button size="sm" onClick={() => inputRef.current?.click()}>
                Dosya seç
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onUpload()}>
                Seçeneklerle yükle
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onUpload(file);
              }}
            />
          </div>
        </div>

        <ol className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-5">
          {PIPELINE.map((step, i) => (
            <li key={step.label} className="flex flex-col gap-2 bg-background p-3.5">
              <div className="flex items-center justify-between">
                <step.icon className="size-4 text-foreground" aria-hidden="true" />
                <span className="font-mono text-2xs text-muted-foreground tabular-nums">0{i + 1}</span>
              </div>
              <div>
                <p className="text-[13px] font-medium text-foreground">{step.label}</p>
                <p className="mt-0.5 truncate font-mono text-2xs text-muted-foreground">{step.model}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
