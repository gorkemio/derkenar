import { DotsThree, MagnifyingGlass, Plus, Trash, WarningCircle } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { DocumentSummary } from '../../../shared/types.js';
import { AppearanceMenu } from '@/app/AppearanceMenu';
import { hrefFor } from '@/app/router';
import { useLibrary } from '@/app/store';
import { EbruCover } from '@/design/EbruCover';
import { Lockup } from '@/design/Mark';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';
import { docMeta, formatTokens, relativeDate } from '@/lib/format';
import { Button } from '@/ui/button';
import { Dialog, DialogContent } from '@/ui/dialog';
import { Kbd } from '@/ui/kbd';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/ui/menu';
import { SkipLink } from '@/ui/skip-link';
import { Tip } from '@/ui/tooltip';
import { useImport } from '../import/ImportProvider';
import { Dock } from '../listen/Dock';
import { cancelEpisode } from '../listen/jobs';
import { usePlayer } from '../listen/PlayerProvider';
import { ShelfAsk } from './ShelfAsk';

function Quota() {
  const { status } = useLibrary();
  const remaining = status?.dailyRemainingTokens ?? null;
  const limit = status?.quotaRaw?.daily_limit_tokens;
  if (remaining === null) return null;
  const ratio = typeof limit === 'number' && limit > 0 ? Math.min(1, remaining / limit) : null;
  return (
    <Tip label={typeof limit === 'number' ? `Bugün ${formatTokens(limit)} token hakkının ${formatTokens(remaining)} kadarı kaldı` : 'Bugün kalan token'}>
      <span className="hidden items-center gap-2 px-2 text-meta text-ink-3 sm:flex">
        {ratio !== null && ratio < 0.25 ? (
          <span className="h-[3px] w-10 overflow-hidden rounded-full bg-rule">
            <span className="block h-full rounded-full bg-danger" style={{ width: `${ratio * 100}%` }} />
          </span>
        ) : null}
        <span className="tnum">{formatTokens(remaining)} token</span>
      </span>
    </Tip>
  );
}

function Book({ doc, onDelete }: { doc: DocumentSummary; onDelete: () => void }) {
  return (
    <li className="group/book relative">
      <a href={hrefFor({ name: 'doc', id: doc.id })} className="block rounded-cover outline-offset-4">
        <EbruCover
          seed={doc.id}
          title={doc.title}
          className="transition-[transform,box-shadow] duration-(--dur-3) ease-out group-hover/book:-translate-y-1 group-hover/book:shadow-[0_2px_4px_var(--shadow-color-soft),0_22px_40px_-16px_var(--shadow-color)]"
        />
        <p className="mt-3.5 line-clamp-2 text-ui font-medium text-ink balance">{doc.title}</p>
        <p className="mt-1 text-meta text-ink-3">
          {docMeta(doc)} · {relativeDate(doc.createdAt)}
        </p>
      </a>
      <div className="absolute top-2 right-2 opacity-0 transition-opacity group-focus-within/book:opacity-100 group-hover/book:opacity-100">
        <Menu>
          <MenuTrigger asChild>
            <button
              type="button"
              aria-label={`${doc.title} seçenekleri`}
              className="grid size-7 cursor-pointer place-items-center rounded-full bg-[rgb(20_18_16/0.55)] text-white backdrop-blur-md transition-colors hover:bg-[rgb(20_18_16/0.75)]"
            >
              <DotsThree size={18} weight="bold" />
            </button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem onSelect={onDelete} className="text-danger data-highlighted:text-danger">
              <Trash /> Sil
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </li>
  );
}

function SetupNotice() {
  const { status, offline, termsRequired, acceptTerms, refreshStatus, refreshDocuments } = useLibrary();
  if (offline) {
    return (
      <div className="flex items-start gap-3 rounded-[10px] border border-rule px-4 py-3.5">
        <WarningCircle size={18} className="mt-0.5 shrink-0 text-danger" />
        <div className="flex-1 text-ui">
          <p className="font-medium text-ink">Sunucuya ulaşılamıyor.</p>
          <p className="mt-0.5 text-ink-2">
            Terminalde <code className="rounded bg-press px-1">pnpm dev</code> çalışıyor mu? Çalışıyorsa birkaç saniye sonra yeniden dene.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => (void refreshStatus(), void refreshDocuments())}>
          Yeniden dene
        </Button>
      </div>
    );
  }
  if (status && !status.configured) {
    return (
      <div className="rounded-[10px] border border-rule px-5 py-4 text-ui">
        <p className="font-medium text-ink">EVREN anahtarı gerekiyor.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-2">
          <li>
            <a className="underline decoration-rule-strong underline-offset-4 hover:text-ink" href="https://evren.ssyz.org.tr/api-keys" target="_blank" rel="noreferrer">
              evren.ssyz.org.tr/api-keys
            </a>{' '}
            adresinden bir anahtar oluştur.
          </li>
          <li>
            Proje klasöründeki <code className="rounded bg-press px-1">.env</code> dosyasına <code className="rounded bg-press px-1">EVREN_API_KEY=…</code> olarak yaz.
          </li>
          <li>Sunucuyu yeniden başlat.</li>
        </ol>
      </div>
    );
  }
  if (termsRequired) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-rule px-4 py-3 text-ui">
        <p className="flex-1 text-ink-2">Kaynak eklemeden önce EVREN kullanım şartlarını bir kez onaylaman gerekiyor.</p>
        <Button size="sm" variant="primary" onClick={() => void acceptTerms()}>
          Şartları onayla
        </Button>
      </div>
    );
  }
  return null;
}

function Welcome() {
  const { openImport, importSample } = useImport();
  return (
    <section className="grid min-h-[calc(100dvh-9rem)] content-center items-center gap-14 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div>
        <h1 className="display text-display text-ink">
          İlk notunu <span className="text-mark">bırak.</span>
        </h1>
        <p className="mt-6 max-w-md text-[1.0625rem] leading-relaxed text-ink-2 pretty">
          Bir PDF, defter fotoğrafı ya da Markdown dosyası. Metni ve şemaları çıkaralım; sen oku, kenara sor, yolda dinle.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-5">
          <Button variant="primary" size="lg" onClick={() => openImport()}>
            <Plus /> Dosya seç
          </Button>
          <Button variant="quiet" onClick={() => void importSample()}>
            Örnek notla dene
          </Button>
        </div>
        <p className="mt-6 text-meta text-ink-3">Dosyayı bu pencerenin herhangi bir yerine de bırakabilirsin.</p>
      </div>
      <div className="relative mx-auto h-80 w-full max-w-sm" aria-hidden="true">
        {[
          { seed: 'ornek-kimya', title: 'Organik Kimya: Alkenler', r: -9, x: '4%', y: '10%' },
          { seed: 'ornek-tarih', title: 'Osmanlı Diplomatikası', r: 5, x: '52%', y: '2%' },
          { seed: 'ornek-rag', title: 'Transformer ve RAG', r: -2, x: '27%', y: '22%' },
        ].map((b) => (
          <div key={b.seed} className="absolute w-40" style={{ left: b.x, top: b.y, transform: `rotate(${b.r}deg)` }}>
            <EbruCover seed={b.seed} title={b.title} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Raf: belgeler ebru kapaklı defterler olarak. */
export function Shelf() {
  const { documents, refreshDocuments, setCommandOpen } = useLibrary();
  const { openImport } = useImport();
  const player = usePlayer();
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteDocument(deleting.id);
      // Belgenin ses dosyaları da silindi: çalan bölümü ve süren üretimi bırak
      if (player.episode?.documentId === deleting.id) player.clear();
      cancelEpisode(deleting.id);
      toast('Belge silindi', { description: deleting.title });
      setDeleting(null);
      await refreshDocuments();
    } catch (err) {
      toast.error(humanError(err));
    } finally {
      setBusy(false);
    }
  };

  const empty = documents !== null && documents.length === 0;

  return (
    <div className="relative h-dvh">
      <SkipLink target="raf-icerik" />
      <div className="h-full overflow-y-auto [scrollbar-gutter:stable]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-paper/85 px-4 backdrop-blur-xl sm:px-8">
          <Lockup className="text-[1.0625rem]" />
          <div className="ml-auto flex items-center gap-0.5">
            <Quota />
            <Tip label="Ara ve komutlar" keys={['⌘', 'K']}>
              <Button variant="ghost" size="icon" aria-label="Ara ve komutlar" onClick={() => setCommandOpen(true)}>
                <MagnifyingGlass size={17} />
              </Button>
            </Tip>
            <AppearanceMenu />
            {!empty ? (
              <Button variant="primary" size="sm" className="ml-2" onClick={() => openImport()}>
                <Plus /> Yeni kaynak
              </Button>
            ) : null}
          </div>
        </header>

        <main id="raf-icerik" tabIndex={-1} className="mx-auto max-w-[76rem] px-4 pb-40 outline-none sm:px-8">
          <div className="pt-4">
            <SetupNotice />
          </div>
          {documents === null ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-8 gap-y-10 pt-16" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="aspect-[3/4] animate-pulse rounded-cover bg-sunken" />
              ))}
            </div>
          ) : empty ? (
            <Welcome />
          ) : (
            <>
              <section className="flex flex-col gap-8 pt-14 pb-12 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h1 className="display text-[clamp(2.25rem,1.4rem+2.6vw,3.5rem)] text-ink">Raf</h1>
                  <p className="mt-3 text-ui text-ink-3">
                    {documents.length} belge · <Kbd>⌘</Kbd> <Kbd>K</Kbd> ile hepsinde ara
                  </p>
                </div>
                <ShelfAsk />
              </section>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-8 gap-y-12 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
                <li>
                  <button
                    type="button"
                    onClick={() => openImport()}
                    className="flex aspect-[3/4] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-cover border border-dashed border-rule-strong text-ink-3 transition-colors hover:border-mark hover:bg-mark-wash hover:text-ink"
                  >
                    <Plus size={22} />
                    <span className="text-ui font-medium">Yeni kaynak</span>
                    <span className="px-4 text-center text-meta">PDF, görsel ya da metin</span>
                  </button>
                </li>
                {documents.map((d) => (
                  <Book key={d.id} doc={d} onDelete={() => setDeleting(d)} />
                ))}
              </ul>
            </>
          )}
        </main>
      </div>
      <Dock />

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent title="Belge silinsin mi?" className="w-[min(26rem,calc(100vw-2rem))] p-5">
          <p className="mt-2 text-ui text-ink-2 pretty">
            <span className="font-medium text-ink">{deleting?.title}</span> notları, şekilleri ve bölümleriyle birlikte kalıcı olarak silinir. Bu geri alınamaz.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Vazgeç
            </Button>
            <Button variant="danger" className="border border-danger/40" disabled={busy} onClick={() => void remove()}>
              <Trash /> Kalıcı olarak sil
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
