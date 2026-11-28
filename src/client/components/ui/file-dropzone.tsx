'use client';

/**
 * Adapted from 21st.dev `amankaushik481/file-dropzone` (id: 47199)
 * Hairline marching SVG dashed border, accept/reject drag states, validation & Turkish labels.
 */

import * as React from 'react';
import { ArrowUp, Check, FileText, RotateCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type UploadStatus = 'ready' | 'uploading' | 'done' | 'error';

export interface QueuedFile {
  id: string;
  file: File;
  status: UploadStatus;
  error?: string;
  invalid?: boolean;
  preview?: string;
}

export interface FileDropzoneProps {
  onFileSelected: (file: File | null) => void;
  /** Pre-queues a file (e.g. one dropped on the empty state) when the dropzone mounts. */
  initialFile?: File | null;
  accept?: string;
  maxSize?: number;
  disabled?: boolean;
  uploading?: boolean;
  label?: string;
  hint?: string;
  className?: string;
}

const fmtBytes = (b: number) =>
  b < 1024
    ? `${b} B`
    : b < 1024 ** 2
      ? `${(b / 1024).toFixed(0)} KB`
      : `${(b / 1024 ** 2).toFixed(1)} MB`;

function matchesAccept(accept: string | undefined, type: string, name = '') {
  if (!accept) return true;
  return accept.split(',').some((raw) => {
    const a = raw.trim().toLowerCase();
    if (!a) return false;
    if (a.startsWith('.')) return name.toLowerCase().endsWith(a);
    if (a.endsWith('/*')) return type.toLowerCase().startsWith(a.slice(0, -1));
    return type.toLowerCase() === a;
  });
}

function extOf(name: string) {
  const e = name.split('.').pop();
  return e && e !== name ? e.slice(0, 4).toUpperCase() : 'BELGE';
}

export function FileDropzone({
  onFileSelected,
  initialFile = null,
  accept = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md',
  maxSize = 25 * 1024 * 1024,
  disabled = false,
  uploading = false,
  label = 'Belge veya ders notunu buraya bırakın',
  hint = 'PDF (≤20 sayfa), PNG, JPG, WebP, TXT veya MD · en fazla 25 MB',
  className,
}: FileDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const depth = React.useRef(0);
  const [drag, setDrag] = React.useState<'idle' | 'accept' | 'reject'>('idle');
  const [queued, setQueued] = React.useState<QueuedFile | null>(null);
  const [announce, setAnnounce] = React.useState('');
  const id = React.useId();

  React.useEffect(() => {
    return () => {
      if (queued?.preview) URL.revokeObjectURL(queued.preview);
    };
  }, [queued]);

  const selectFile = (fileList: FileList | File[]) => {
    const file = Array.from(fileList)[0];
    if (!file) return;

    if (queued?.preview) URL.revokeObjectURL(queued.preview);

    const bad = !matchesAccept(accept, file.type, file.name)
      ? `${extOf(file.name)} dosya türü desteklenmiyor`
      : maxSize && file.size > maxSize
        ? `${fmtBytes(maxSize)} sınırını aşıyor`
        : undefined;

    const next: QueuedFile = {
      id: `${file.name}-${file.size}-${Date.now()}`,
      file,
      status: bad ? 'error' : 'ready',
      error: bad,
      invalid: Boolean(bad),
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    };

    setQueued(next);
    setAnnounce(bad ? `Hata: ${bad}` : `${file.name} seçildi`);
    onFileSelected(bad ? null : file);
  };

  const seededRef = React.useRef(false);
  React.useEffect(() => {
    if (initialFile && !seededRef.current) {
      seededRef.current = true;
      selectFile([initialFile]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const clearFile = () => {
    if (queued?.preview) URL.revokeObjectURL(queued.preview);
    setQueued(null);
    onFileSelected(null);
  };

  const openPicker = () => {
    if (!disabled && !uploading) inputRef.current?.click();
  };

  const dragKind = (e: React.DragEvent): 'accept' | 'reject' => {
    const items = Array.from(e.dataTransfer.items ?? []).filter((i) => i.kind === 'file');
    if (!items.length) return 'accept';
    if (items.length > 1) return 'reject';
    return items.every((i) => !i.type || matchesAccept(accept, i.type)) ? 'accept' : 'reject';
  };

  const over = drag !== 'idle';
  const reject = drag === 'reject';

  return (
    <div data-slot="file-dropzone" className={cn('w-full', className)}>
      <input
        id={id}
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={accept}
        disabled={disabled || uploading}
        onChange={(e) => {
          if (e.target.files) selectFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        role="button"
        tabIndex={disabled || uploading ? -1 : 0}
        aria-disabled={disabled || uploading || undefined}
        aria-describedby={`${id}-hint`}
        data-drag={drag}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (disabled || uploading) return;
          depth.current += 1;
          setDrag(dragKind(e));
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = reject || disabled || uploading ? 'none' : 'copy';
        }}
        onDragLeave={() => {
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setDrag('idle');
        }}
        onDrop={(e) => {
          e.preventDefault();
          depth.current = 0;
          setDrag('idle');
          if (!disabled && !uploading && e.dataTransfer.files?.length) {
            selectFile(e.dataTransfer.files);
          }
        }}
        className={cn(
          'group/drop relative isolate flex w-full cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-xl bg-background px-6 py-8 text-center transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
          !over && 'hover:bg-muted/60',
          over && !reject && 'bg-accent/[0.06]',
          reject && 'bg-destructive/[0.08]',
          (disabled || uploading) && 'pointer-events-none opacity-60',
        )}
      >
        {/* Hairline SVG dashed border that marches while dragging */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-[0.5px] size-[calc(100%-1px)] overflow-visible"
        >
          <rect
            width="100%"
            height="100%"
            rx="11.5"
            fill="none"
            strokeWidth="1.25"
            strokeDasharray="6 5"
            className={cn(
              'transition-[stroke] duration-150',
              reject
                ? 'stroke-destructive'
                : over
                  ? 'stroke-accent'
                  : 'stroke-border group-hover/drop:stroke-foreground/40',
              over && !reject && 'animate-[dash-march_0.6s_linear_infinite]',
            )}
          />
        </svg>

        <div
          aria-hidden="true"
          className={cn(
            'bg-studio-dots absolute inset-0 -z-10 opacity-0 transition-opacity duration-200 [mask-image:radial-gradient(65%_75%_at_50%_45%,black,transparent)]',
            over && 'opacity-100',
          )}
        />

        <span
          className={cn(
            'grid size-10 place-items-center rounded-xl border transition-[transform,background-color,border-color,color] duration-200',
            reject
              ? 'border-destructive/40 bg-card text-destructive'
              : over
                ? '-translate-y-1 border-accent bg-accent text-accent-foreground shadow-sm'
                : 'border-border bg-card text-muted-foreground group-hover/drop:-translate-y-0.5 group-hover/drop:text-foreground',
          )}
        >
          {reject ? (
            <X className="size-4" aria-hidden="true" />
          ) : (
            <ArrowUp className="size-4" aria-hidden="true" />
          )}
        </span>

        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">
            {reject
              ? 'Bu dosya türü desteklenmiyor'
              : over
                ? 'Yüklemek için bırakın'
                : label}
          </p>
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {reject ? (
              'Tek seferde bir PDF, görsel veya metin dosyası yükleyin'
            ) : (
              <>
                <span className="font-medium text-foreground underline decoration-border underline-offset-4 group-hover/drop:decoration-foreground/60">
                  Dosya seçin
                </span>{' '}
                veya sürükleyin · {hint}
              </>
            )}
          </p>
        </div>
      </div>

      {queued ? (
        <div
          className={cn(
            'relative mt-3 flex animate-[rise-in_200ms_ease_both] items-center gap-3 overflow-hidden rounded-xl border bg-card p-2.5 pr-3 dark:bg-foreground/[0.03]',
            queued.status === 'error' ? 'border-destructive/50' : 'border-border',
          )}
        >
          <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted">
            {queued.preview ? (
              <img src={queued.preview} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex flex-col items-center font-mono text-[9px] font-semibold tracking-wider text-muted-foreground">
                <FileText className="mb-0.5 size-3.5" aria-hidden="true" />
                {extOf(queued.file.name)}
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-medium text-foreground">{queued.file.name}</p>
              {queued.status === 'ready' && !uploading ? (
                <span className="grid size-4 shrink-0 animate-[pop-in_240ms_ease_both] place-items-center rounded-full bg-success text-white">
                  <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                </span>
              ) : null}
            </div>
            <p
              className={cn(
                'mt-0.5 font-mono text-2xs tabular-nums',
                queued.status === 'error' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {queued.status === 'error'
                ? queued.error
                : uploading
                  ? `${fmtBytes(queued.file.size)} · EVREN OCR & vektörleştirme işleniyor...`
                  : `${fmtBytes(queued.file.size)} · İndekslemeye hazır`}
            </p>
          </div>

          {!uploading ? (
            <button
              type="button"
              onClick={clearFile}
              aria-label={`${queued.file.name} dosyasını kaldır`}
              className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : (
            <RotateCw className="size-4 animate-spin text-accent" aria-hidden="true" />
          )}
        </div>
      ) : null}

      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}

export default FileDropzone;
