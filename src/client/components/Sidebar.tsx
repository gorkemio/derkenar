import {
  FileImage,
  FileText,
  FileType2,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { DerkenarMark } from '@/components/brand/DerkenarMark';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  SidebarFooter,
  SidebarHeader,
  SidebarItemRow,
  SidebarNav,
  SidebarRoot,
  SidebarSection,
  SidebarToggle,
  useSidebar,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { ResolvedTheme } from '@/lib/theme';
import type { ApiStatus, DocumentSummary } from '../../shared/types.js';

interface SidebarProps {
  status: ApiStatus | null;
  documents: DocumentSummary[];
  selectedDocId: string | null;
  acceptingTerms: boolean;
  resolvedTheme: ResolvedTheme;
  onToggleTheme: () => void;
  onOpenUpload: () => void;
  onOpenCommand: () => void;
  onSelectDoc: (id: string) => void;
  onDeleteDoc: (id: string) => Promise<void>;
  onAcceptTerms: (version: number) => Promise<void>;
}

function formatTokens(n: number | null): string {
  if (n === null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function FileTypeIcon({ filename, mimeType, active }: { filename: string; mimeType: string; active: boolean }) {
  const lower = filename.toLowerCase();
  let Icon = FileText;
  let label = 'TXT';
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    Icon = FileType2;
    label = 'PDF';
  } else if (/\.(png|jpe?g|webp)$/.test(lower) || mimeType.startsWith('image/')) {
    Icon = FileImage;
    label = 'Görsel';
  } else if (lower.endsWith('.md')) {
    label = 'Markdown';
  }
  return (
    <span
      title={label}
      className={cn(
        'grid size-7 shrink-0 place-items-center rounded-md border transition-colors',
        active
          ? 'border-accent/25 bg-accent/10 text-accent'
          : 'border-border bg-card text-muted-foreground dark:bg-foreground/[0.04]',
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
    </span>
  );
}

function SidebarInner({
  status,
  documents,
  selectedDocId,
  acceptingTerms,
  resolvedTheme,
  onToggleTheme,
  onOpenUpload,
  onOpenCommand,
  onSelectDoc,
  onDeleteDoc,
  onAcceptTerms,
}: SidebarProps) {
  const { collapsed } = useSidebar();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<DocumentSummary | null>(null);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr');
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.title.toLocaleLowerCase('tr').includes(q) ||
        d.filename.toLocaleLowerCase('tr').includes(q),
    );
  }, [documents, searchQuery]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingDelete && !dialog.open) {
      dialog.showModal();
    }
  }, [pendingDelete]);

  // Safari fallback for closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOutside = false;
    const onDown = (e: PointerEvent) => {
      downOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (downOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const choice = dialog.returnValue;
    dialog.returnValue = '';
    const target = pendingDelete;
    setPendingDelete(null);
    if (choice === 'delete' && target) {
      void onDeleteDoc(target.id);
    }
  };

  const termsNeedsAccept = status?.configured && status.terms && !status.terms.accepted;
  const statusDotClass = !status
    ? 'bg-warn'
    : !status.configured
      ? 'bg-destructive'
      : termsNeedsAccept
        ? 'bg-warn'
        : 'bg-success';

  const remaining = status?.dailyRemainingTokens ?? null;
  const dailyLimit = status?.quotaRaw?.daily_limit_tokens;
  const quotaRatio =
    remaining === null || typeof dailyLimit !== 'number' || dailyLimit <= 0
      ? null
      : Math.min(1, Math.max(0, remaining / dailyLimit));
  const statusLabel = !status
    ? 'Kontrol ediliyor'
    : !status.configured
      ? 'API anahtarı eksik'
      : termsNeedsAccept
        ? 'Onay gerekli'
        : 'EVREN bağlı';

  const themeButton = (
    <button
      type="button"
      onClick={onToggleTheme}
      aria-label={resolvedTheme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
      title={resolvedTheme === 'dark' ? 'Açık tema' : 'Koyu tema'}
      className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </button>
  );

  return (
    <>
      <SidebarHeader>
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <DerkenarMark className="size-6" />
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-foreground">
              Derkenar
            </span>
          </div>
        ) : null}
        <SidebarToggle />
      </SidebarHeader>

      <div className={cn('flex shrink-0 flex-col gap-1.5 px-2.5 pb-2', collapsed && 'items-center px-2')}>
        {collapsed ? (
          <>
            <Button
              onClick={onOpenUpload}
              size="icon-sm"
              aria-label="Kaynak ekle"
              title="Kaynak ekle"
            >
              <Plus aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onOpenCommand}
              aria-label="Komut paleti"
              title="Ara (⌘K)"
            >
              <Search aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenCommand}
              className="group flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-[13px] text-muted-foreground shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-colors hover:border-foreground/15 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring dark:bg-foreground/[0.03]"
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span className="flex-1 text-left">Ara veya komut çalıştır</span>
              <kbd className="rounded border border-border bg-background px-1 font-mono text-2xs text-muted-foreground">
                ⌘K
              </kbd>
            </button>
            <Button onClick={onOpenUpload} size="sm" className="w-full">
              <Plus aria-hidden="true" />
              <span>Kaynak ekle</span>
            </Button>
          </>
        )}
      </div>

      {!collapsed && documents.length >= 6 ? (
        <div className="px-2.5 pb-1">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Listeyi filtrele"
            aria-label="Belgelerde filtrele"
            className="h-7 w-full rounded-md bg-foreground/[0.04] px-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          />
        </div>
      ) : null}

      <SidebarNav>
        <SidebarSection
          label="Kütüphane"
          trailing={
            <span className="font-mono text-2xs tabular-nums text-muted-foreground">
              {documents.length}
            </span>
          }
        >
          {filteredDocs.length === 0 ? (
            !collapsed ? (
              <div className="mx-1 mt-1 rounded-lg border border-dashed border-border px-3 py-5 text-center">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {documents.length === 0
                    ? 'Henüz kaynak yok. PDF, ders notu fotoğrafı veya Markdown ekleyin.'
                    : 'Eşleşen belge yok.'}
                </p>
              </div>
            ) : null
          ) : (
            filteredDocs.map((doc) => {
              const parts = [`${doc.pageCount} sayfa`];
              if (doc.diagramCount > 0) parts.push(`${doc.diagramCount} şema`);
              if (doc.audioCount > 0) parts.push(`${doc.audioCount} bölüm`);
              const active = doc.id === selectedDocId;

              return (
                <SidebarItemRow
                  key={doc.id}
                  active={active}
                  icon={<FileTypeIcon filename={doc.filename} mimeType={doc.mimeType} active={active} />}
                  title={doc.title}
                  subtitle={parts.join(' · ')}
                  onClick={() => onSelectDoc(doc.id)}
                  action={
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDelete(doc);
                      }}
                      aria-label={`${doc.title} belgesini sil`}
                      className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  }
                />
              );
            })
          )}
        </SidebarSection>
      </SidebarNav>

      <SidebarFooter>
        {!collapsed ? (
          <div className="flex flex-col gap-2">
            {termsNeedsAccept && status?.terms ? (
              <div className="rounded-lg border border-warn/30 bg-warn/[0.08] p-2.5">
                <p className="text-xs leading-relaxed text-foreground">
                  Belge yüklemeden önce EVREN kullanım şartlarını onaylamanız gerekiyor.
                </p>
                <Button
                  size="xs"
                  className="mt-2 w-full"
                  disabled={acceptingTerms}
                  onClick={() => void onAcceptTerms(status.terms!.currentVersion)}
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  <span>
                    {acceptingTerms ? 'Onaylanıyor…' : `Şartları onayla (v${status.terms.currentVersion})`}
                  </span>
                </Button>
              </div>
            ) : null}

            <div className="rounded-lg border border-border bg-card p-2.5 dark:bg-foreground/[0.03]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2" aria-live="polite">
                  <span className="relative flex size-2 shrink-0" aria-hidden="true">
                    {status?.configured && !termsNeedsAccept ? (
                      <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-40 motion-reduce:hidden" />
                    ) : null}
                    <span className={cn('relative size-2 rounded-full', statusDotClass)} />
                  </span>
                  <span className="truncate text-xs font-medium text-foreground">{statusLabel}</span>
                </div>
                {themeButton}
              </div>
              <div className="mt-2">
                <div className="flex items-baseline justify-between text-2xs">
                  <span className="text-muted-foreground">Günlük kota</span>
                  <span className="font-mono tabular-nums text-foreground">
                    {formatTokens(remaining)}
                    {typeof dailyLimit === 'number' ? (
                      <span className="text-muted-foreground"> / {formatTokens(dailyLimit)}</span>
                    ) : (
                      <span className="text-muted-foreground"> token</span>
                    )}
                  </span>
                </div>
                {quotaRatio !== null ? (
                <div
                  className="mt-1.5 h-1 overflow-hidden rounded-full bg-foreground/[0.08]"
                  role="meter"
                  aria-label="Kalan günlük token kotası"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(quotaRatio * 100)}
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500"
                    style={{ width: `${quotaRatio * 100}%` }}
                  />
                </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <>
            <span
              className={cn('size-2 rounded-full', statusDotClass)}
              title={statusLabel}
            />
            {themeButton}
          </>
        )}
      </SidebarFooter>

      {/* Native modal confirmation dialog (no role="dialog" / aria-modal) */}
      <dialog
        ref={dialogRef}
        className="studio-dialog w-[min(420px,calc(100vw-2rem))]"
        aria-labelledby="delete-doc-title"
        onClose={handleDialogClose}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="flex flex-col gap-3 p-6">
          <h1 id="delete-doc-title" className="text-base font-semibold tracking-[-0.01em] text-foreground">
            Belgeyi silmek istiyor musunuz?
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            <strong className="font-semibold text-foreground">{pendingDelete?.title}</strong>{' '}
            belgesi, tüm vektör parçaları, SVG diyagramları ve ses kayıtları kalıcı olarak
            silinecek.
          </p>
          <form method="dialog" className="mt-2 flex justify-end gap-2">
            <Button type="submit" value="cancel" variant="outline" size="sm">
              Vazgeç
            </Button>
            <Button type="submit" value="delete" variant="destructive" size="sm">
              Kalıcı olarak sil
            </Button>
          </form>
        </div>
      </dialog>
    </>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <SidebarRoot
      aria-label="Belge kütüphanesi"
      width={252}
      collapsedWidth={56}
      defaultCollapsed={typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches}
    >
      <SidebarInner {...props} />
    </SidebarRoot>
  );
}
