import { FileText, Loader2, Shapes, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { cn } from '@/lib/utils';
import type { OcrModel } from '../../shared/types.js';

interface UploadDialogProps {
  open: boolean;
  uploading: boolean;
  initialFile?: File | null;
  onClose: () => void;
  onUpload: (file: File, ocrModel: OcrModel, title?: string) => Promise<void>;
}

export function UploadDialog({ open, uploading, initialFile = null, onClose, onUpload }: UploadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [ocrModel, setOcrModel] = useState<OcrModel>('dots-ocr');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for Safari (where closedby="any" is unsupported)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (!uploading && pressedOutside && isOutside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [uploading]);

  const isPlainText =
    selectedFile !== null &&
    (/\.(txt|md|markdown)$/i.test(selectedFile.name) || selectedFile.type.startsWith('text/'));

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    if (!uploading) {
      setSelectedFile(null);
      setTitle('');
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || uploading) return;
    await onUpload(selectedFile, ocrModel, title);
    setSelectedFile(null);
    setTitle('');
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog w-[min(520px,calc(100vw-2rem))]"
      aria-labelledby="upload-dialog-title"
      onClose={handleClose}
      onCancel={(e) => {
        if (uploading) e.preventDefault();
      }}
      {...({ closedby: uploading ? 'none' : 'any' } as Record<string, string>)}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col">
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-1">
          <div>
            <h1 id="upload-dialog-title" className="text-base font-semibold tracking-[-0.01em] text-foreground">
              Kaynak ekle
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Metin ve şemalar çıkarılır, Türkçe anlamsal dizine eklenir.
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Kapat"
            disabled={uploading}
            onClick={() => dialogRef.current?.close()}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex flex-col gap-5 px-5 py-4">
          <FileDropzone
            key={open ? `open-${initialFile?.name ?? ''}` : 'closed'}
            uploading={uploading}
            initialFile={initialFile}
            onFileSelected={setSelectedFile}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-foreground">
              Başlık <span className="font-normal text-muted-foreground">· isteğe bağlı</span>
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={uploading}
              placeholder="Hafta 6 — İstatistiksel Öğrenme"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none transition-[border-color,box-shadow] focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-ring"
            />
          </label>

          <fieldset className="flex flex-col gap-1.5" disabled={uploading || isPlainText}>
            <legend className="mb-1.5 text-[13px] font-medium text-foreground">
              OCR motoru{' '}
              <span className="font-normal text-muted-foreground">
                · {isPlainText ? 'metin dosyasında gerekmez' : 'PDF ve görseller için'}
              </span>
            </legend>
            <div role="radiogroup" className={cn('grid grid-cols-2 gap-2', isPlainText && 'opacity-50')}>
              {(
                [
                  {
                    id: 'dots-ocr',
                    icon: Shapes,
                    title: 'Görsel ve şema',
                    note: 'Grafikleri SVG olarak çıkarır',
                  },
                  {
                    id: 'deepseek-ocr-2',
                    icon: FileText,
                    title: 'Hızlı metin',
                    note: 'Çok sayfalı düz belgeler',
                  },
                ] as const
              ).map((opt) => {
                const checked = ocrModel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setOcrModel(opt.id)}
                    className={cn(
                      'relative flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                      checked
                        ? 'border-accent bg-accent/[0.05] shadow-[0_0_0_1px_var(--accent)]'
                        : 'border-border bg-background hover:border-foreground/20',
                    )}
                  >
                    <span className="flex items-center justify-between">
                      <opt.icon
                        className={cn('size-4', checked ? 'text-accent' : 'text-muted-foreground')}
                        aria-hidden="true"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'grid size-3.5 place-items-center rounded-full border',
                          checked ? 'border-accent' : 'border-foreground/25',
                        )}
                      >
                        {checked ? <span className="size-1.5 rounded-full bg-accent" /> : null}
                      </span>
                    </span>
                    <span className="mt-1 text-[13px] font-medium text-foreground">{opt.title}</span>
                    <span className="text-xs leading-snug text-muted-foreground">{opt.note}</span>
                    <code className="mt-1 font-mono text-2xs text-muted-foreground">{opt.id}</code>
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
          <p className="hidden text-xs text-muted-foreground sm:block">
            {uploading ? 'Bu işlem birkaç dakika sürebilir.' : 'En fazla 25 MB'}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" disabled={uploading} onClick={() => dialogRef.current?.close()}>
              Vazgeç
            </Button>
            <Button type="submit" size="sm" disabled={!selectedFile || uploading}>
              {uploading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>İşleniyor…</span>
                </>
              ) : (
                <span>Yükle ve dizinle</span>
              )}
            </Button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
