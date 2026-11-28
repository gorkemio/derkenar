import { Check, CircleNotch, FileArrowUp, FilePdf, FileText, Image as ImageIcon } from '@phosphor-icons/react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DocumentDetail, ImportStage, OcrModel } from '../../../shared/types.js';
import { toast } from 'sonner';
import { navigate } from '@/app/router';
import { useLibrary } from '@/app/store';
import { EbruCover } from '@/design/EbruCover';
import { api } from '@/lib/api';
import { ClientApiError, humanError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { Dialog, DialogContent } from '@/ui/dialog';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.md,.markdown,.txt';
const MAX = 25 * 1024 * 1024;

const Ctx = createContext<{ openImport: (file?: File) => void; importSample: () => void } | null>(null);

export function useImport() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useImport, ImportProvider içinde kullanılmalı.');
  return v;
}

const STEPS: Array<{ id: ImportStage; label: string }> = [
  { id: 'upload', label: 'Yükleniyor' },
  { id: 'ocr', label: 'Metin okunuyor' },
  { id: 'diagrams', label: 'Şemalar ayrılıyor' },
  { id: 'embed', label: 'Dizin oluşturuluyor' },
  { id: 'save', label: 'Rafa diziliyor' },
];

function isText(f: File) {
  return /\.(md|markdown|txt)$/i.test(f.name) || f.type.startsWith('text/');
}

function fileIcon(f: File) {
  if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return FilePdf;
  if (f.type.startsWith('image/')) return ImageIcon;
  return FileText;
}

function sizeText(b: number) {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}

function titleFrom(name: string) {
  return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

type Phase =
  | { kind: 'pick' }
  | { kind: 'ready' }
  | { kind: 'running'; stage: ImportStage; reached: ImportStage[]; done?: number; total?: number; figures?: number }
  | { kind: 'terms' }
  | { kind: 'error'; message: string }
  | { kind: 'done'; doc: DocumentDetail };

export function ImportProvider({ children }: { children: ReactNode }) {
  const { refreshDocuments, acceptTerms, refreshStatus } = useLibrary();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [ocr, setOcr] = useState<OcrModel>('dots-ocr');
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** İçe aktarma sürerken yeni dosya (sürükle-bırak, komut paleti) durumu sıfırlamasın */
  const runningRef = useRef(false);

  const choose = useCallback((f: File) => {
    if (f.size > MAX) {
      setFile(null);
      setPhase({ kind: 'error', message: 'Dosya 25 MB’tan büyük. Daha küçük bir dosya seç.' });
      return;
    }
    setFile(f);
    setTitle(titleFrom(f.name));
    setPhase({ kind: 'ready' });
    // Metin dosyalarında ilk başlık daha iyi bir varsayılan başlıktır
    if (isText(f)) {
      void f
        .slice(0, 4096)
        .text()
        .then((t) => {
          const h = t.match(/^\s*#\s+(.+)$/m)?.[1]?.trim();
          if (h) setTitle((cur) => (cur === titleFrom(f.name) ? h.slice(0, 140) : cur));
        })
        .catch(() => {});
    }
  }, []);

  const openImport = useCallback(
    (f?: File) => {
      setOpen(true);
      if (runningRef.current) return;
      if (f) choose(f);
      else {
        setFile(null);
        setPhase({ kind: 'pick' });
      }
    },
    [choose],
  );

  const importSample = useCallback(async () => {
    try {
      const res = await fetch('/ornek-not.md');
      if (!res.ok) throw new Error(`Örnek not yüklenemedi (${res.status}).`);
      const text = await res.text();
      openImport(new File([text], 'Örnek not — Transformer ve RAG.md', { type: 'text/markdown' }));
    } catch (err) {
      toast.error(humanError(err));
    }
  }, [openImport]);

  const run = useCallback(async () => {
    if (!file) return;
    const ac = new AbortController();
    abortRef.current = ac;
    runningRef.current = true;
    setPhase({ kind: 'running', stage: 'upload', reached: ['upload'] });
    try {
      await api.importDocument(
        { file, title, ocrModel: ocr },
        {
          signal: ac.signal,
          onEvent: (e) => {
            if (e.type === 'stage') {
              setPhase((p) =>
                p.kind !== 'running'
                  ? p
                  : {
                      kind: 'running',
                      stage: e.stage,
                      reached: p.reached.includes(e.stage) ? p.reached : [...p.reached, e.stage],
                      done: e.done,
                      total: e.total,
                      figures: e.stage === 'diagrams' ? e.done : p.figures,
                    },
              );
            } else if (e.type === 'done') {
              setPhase({ kind: 'done', doc: e.document });
              void refreshDocuments();
              void refreshStatus();
            }
          },
        },
      );
    } catch (err) {
      if (ac.signal.aborted) return;
      if (err instanceof ClientApiError && err.code === 'terms_not_accepted') setPhase({ kind: 'terms' });
      else setPhase({ kind: 'error', message: humanError(err) });
    } finally {
      runningRef.current = false;
    }
  }, [file, title, ocr, refreshDocuments, refreshStatus]);

  // Bitince kapak taranarak belirir, sonra belge açılır
  useEffect(() => {
    if (phase.kind !== 'done') return;
    const t = window.setTimeout(() => {
      setOpen(false);
      navigate({ name: 'doc', id: phase.doc.id });
    }, 1700);
    return () => window.clearTimeout(t);
  }, [phase]);

  // Pencerenin herhangi bir yerine dosya bırakma
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) openImport(f);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [openImport]);

  const running = phase.kind === 'running';
  const Icon = file ? fileIcon(file) : FileArrowUp;

  return (
    <Ctx.Provider value={{ openImport, importSample }}>
      {children}

      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-paper/80 backdrop-blur-sm animate-[fade_var(--dur-2)_var(--ease-out)]">
          <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-mark px-14 py-12">
            <FileArrowUp size={32} className="text-mark" />
            <p className="font-display text-h2 font-semibold tracking-[-0.02em] text-ink">Bırak, rafa ekleyelim</p>
            <p className="text-ui text-ink-2">PDF, defter fotoğrafı, Markdown ya da düz metin</p>
          </div>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            setOpen(true);
            choose(f);
          }
        }}
      />

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o && running) return;
          setOpen(o);
        }}
      >
        <DialogContent title="Kaynak ekle" hideTitle showClose={!running} className="w-[min(32rem,calc(100vw-2rem))] p-0">
          {phase.kind === 'done' ? (
            <div className="flex flex-col items-center gap-5 px-6 py-10 text-center" aria-live="polite">
              <EbruCover seed={phase.doc.id} title={phase.doc.title} reveal className="w-36" />
              <div>
                <p className="font-display text-h2 font-semibold tracking-[-0.02em] text-ink balance">{phase.doc.title}</p>
                <p className="mt-1 text-ui text-ink-2">Rafa eklendi · açılıyor</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5 px-6 pt-6 pb-5">
              <div>
                <h2 className="text-body font-semibold text-ink">Kaynak ekle</h2>
                <p className="mt-0.5 text-ui text-ink-2">Metin ve şemalar çıkarılır, sorulabilir hâle gelir.</p>
              </div>

              {phase.kind === 'pick' || (phase.kind === 'error' && !file) ? (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center gap-2 rounded-[10px] border border-dashed border-rule-strong px-6 py-10 transition-colors hover:border-mark hover:bg-mark-wash"
                >
                  <FileArrowUp size={26} className="text-ink-2" />
                  <span className="text-body font-medium text-ink">Dosya seç ya da buraya sürükle</span>
                  <span className="text-meta text-ink-3">PDF (en çok 20 sayfa) · PNG, JPG, WEBP · Markdown, metin · en çok 25 MB</span>
                </button>
              ) : file ? (
                <div className="flex items-center gap-3 rounded-[10px] border border-rule px-3.5 py-3">
                  <Icon size={22} className="shrink-0 text-ink-2" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-ui font-medium text-ink">{file.name}</p>
                    <p className="text-meta text-ink-3">{sizeText(file.size)}</p>
                  </div>
                  {!running ? (
                    <Button variant="quiet" size="sm" onClick={() => inputRef.current?.click()}>
                      Değiştir
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {phase.kind === 'ready' && file ? (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-ui text-ink-2">Başlık</span>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="min-h-9 rounded-[6px] border border-rule bg-sunken px-3 text-body text-ink outline-none focus:border-rule-strong"
                    />
                  </label>
                  {!isText(file) ? (
                    <details className="group text-ui">
                      <summary className="cursor-pointer list-none text-ink-3 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
                        <span className="underline decoration-rule-strong underline-offset-4">Ayrıntılar</span> · {ocr === 'dots-ocr' ? 'görsel ve şema' : 'hızlı metin'}
                      </summary>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Metin okuma motoru">
                        {(
                          [
                            { id: 'dots-ocr', t: 'Görsel ve şema', d: 'Şemaları ayrı şekiller olarak çıkarır' },
                            { id: 'deepseek-ocr-2', t: 'Hızlı metin', d: 'Uzun, düz metinli belgeler için' },
                          ] as const
                        ).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            role="radio"
                            aria-checked={ocr === o.id}
                            onClick={() => setOcr(o.id)}
                            className={cn(
                              'flex cursor-pointer flex-col gap-0.5 rounded-[8px] border p-3 text-left transition-colors',
                              ocr === o.id ? 'border-mark bg-mark-wash' : 'border-rule hover:border-rule-strong',
                            )}
                          >
                            <span className="font-medium text-ink">{o.t}</span>
                            <span className="text-meta text-ink-3">{o.d}</span>
                          </button>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </>
              ) : null}

              {phase.kind === 'running' ? (
                <ol className="flex flex-col gap-2.5" aria-live="polite">
                  {STEPS.filter((s) => !(file && isText(file) && s.id === 'ocr')).map((s) => {
                    const current = phase.stage === s.id;
                    const reached = phase.reached.includes(s.id);
                    const past = reached && !current;
                    return (
                      <li key={s.id} className="flex items-center gap-3 text-ui">
                        <span className="grid size-4 place-items-center">
                          {past ? (
                            <Check size={14} weight="bold" className="text-ok" />
                          ) : current ? (
                            <CircleNotch size={14} className="animate-spin text-mark" />
                          ) : (
                            <span className="size-1.5 rounded-full bg-ink-4" />
                          )}
                        </span>
                        <span className={cn(current ? 'sheen font-medium' : past ? 'text-ink-2' : 'text-ink-3')}>{s.label}</span>
                        {s.id === 'diagrams' && past && phase.figures ? <span className="text-meta text-ink-3">{phase.figures} şekil</span> : null}
                        {s.id === 'embed' && current && phase.total ? (
                          <span className="ml-auto text-meta text-ink-3 tnum">
                            {phase.done ?? 0} / {phase.total}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              ) : null}

              {phase.kind === 'terms' ? (
                <div className="rounded-[8px] bg-sunken p-4">
                  <p className="text-ui text-ink">Devam etmeden önce EVREN kullanım şartlarını onaylaman gerekiyor.</p>
                  <Button
                    className="mt-3"
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      if (await acceptTerms()) void run();
                    }}
                  >
                    Şartları onayla ve devam et
                  </Button>
                </div>
              ) : null}

              {phase.kind === 'error' ? <p className="text-ui text-danger">{phase.message}</p> : null}

              <div className="flex items-center justify-end gap-2 border-t border-rule pt-4">
                {running ? (
                  <span className="mr-auto text-meta text-ink-3">Bu birkaç dakika sürebilir.</span>
                ) : (
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    Vazgeç
                  </Button>
                )}
                {phase.kind === 'ready' || (phase.kind === 'error' && file) ? (
                  <Button variant="primary" onClick={() => void run()} disabled={!file}>
                    {phase.kind === 'error' ? 'Yeniden dene' : 'Rafa ekle'}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
