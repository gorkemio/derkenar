import { ArrowLeft, MagnifyingGlass, Notebook } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AudioArtifact, DocumentDetail, Note } from '../../../shared/types.js';
import { AppearanceMenu } from '@/app/AppearanceMenu';
import { hrefFor, navigate } from '@/app/router';
import { useLibrary } from '@/app/store';
import { EbruCover } from '@/design/EbruCover';
import { Mark } from '@/design/Mark';
import { api } from '@/lib/api';
import { ClientApiError, humanError } from '@/lib/errors';
import { docMeta, relativeDate } from '@/lib/format';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { Kbd } from '@/ui/kbd';
import { Sheet, SheetContent } from '@/ui/sheet';
import { SkipLink } from '@/ui/skip-link';
import { Tip } from '@/ui/tooltip';
import { ASK_EVENT } from '../command/CommandMenu';
import { Dock } from '../listen/Dock';
import { ListenButton } from '../listen/ListenButton';
import { Margin } from '../margin/Margin';
import { DocProvider, noteMarkers, useDoc } from './DocContext';
import { Fihrist } from './Fihrist';
import { Page } from './Page';
import { SelectionBar } from './SelectionBar';
import { typesetDocument } from './typeset';

type Loaded = { doc: DocumentDetail; notes: Note[]; episodes: AudioArtifact[] };

/** Belge rotası: veriyi yükler, sonra okuma ekranını kurar. */
export function DocumentRoute({ id, page, block }: { id: string; page?: number; block?: number }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<{ notFound: boolean; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    Promise.all([api.document(id), api.notes(id), api.episodes(id)])
      .then(([doc, notes, episodes]) => !cancelled && setData({ doc, notes, episodes }))
      .catch((err) => {
        if (cancelled) return;
        setError({ notFound: err instanceof ClientApiError && err.status === 404, message: humanError(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-sm text-center">
          <p className="font-read text-[1.25rem] text-ink italic">{error.notFound ? 'Bu belge rafta yok.' : 'Belge açılamadı.'}</p>
          <p className="mt-2 text-ui text-ink-2">{error.notFound ? 'Silinmiş ya da bağlantı hatalı olabilir.' : error.message}</p>
          <Button className="mt-6" variant="secondary" onClick={() => navigate({ name: 'shelf' })}>
            <ArrowLeft /> Rafa dön
          </Button>
        </div>
      </div>
    );
  }

  if (!data) return <ReaderSkeleton />;

  return (
    <DocProvider key={data.doc.id} doc={data.doc} initialNotes={data.notes} initialEpisodes={data.episodes}>
      <Reader initialPage={page} initialBlock={block} />
    </DocProvider>
  );
}

function ReaderSkeleton() {
  return (
    <div className="mx-auto max-w-[44rem] px-6 pt-28" aria-busy="true" aria-label="Belge yükleniyor">
      <div className="flex items-end gap-6">
        <div className="aspect-[3/4] w-24 animate-pulse rounded-cover bg-sunken" />
        <div className="flex-1 space-y-3">
          <div className="h-3 w-40 animate-pulse rounded bg-sunken" />
          <div className="h-8 w-3/4 animate-pulse rounded bg-sunken" />
        </div>
      </div>
      <div className="mt-14 space-y-3">
        {[92, 98, 85, 96, 60].map((w, i) => (
          <div key={i} className="h-3.5 animate-pulse rounded bg-sunken" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  );
}

function Reader({ initialPage, initialBlock }: { initialPage?: number; initialBlock?: number }) {
  const { doc, notes, flash, scrollRootRef, ask } = useDoc();
  const { setCommandOpen } = useLibrary();
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [titleVisible, setTitleVisible] = useState(false);
  const [kenarOpen, setKenarOpen] = useState(false);
  const wide = useMediaQuery('(min-width: 1280px)');

  const { pages, headings } = useMemo(() => typesetDocument(doc.pages, doc.diagrams), [doc]);
  const markers = useMemo(() => noteMarkers(notes, doc.id), [notes, doc.id]);

  useEffect(() => {
    document.title = `${doc.title} · Derkenar`;
    return () => {
      document.title = 'Derkenar — Ders notlarını oku, sorgula, dinle';
    };
  }, [doc.title]);

  // Adresteki paragrafa git (ör. bir atıftan gelindiyse)
  useEffect(() => {
    if (initialPage === undefined) return;
    const t = window.setTimeout(() => {
      if (initialBlock !== undefined) flash(initialPage, initialBlock);
      else document.querySelector(`section[data-page="${initialPage}"]`)?.scrollIntoView({ block: 'start' });
    }, 120);
    return () => window.clearTimeout(t);
  }, [initialPage, initialBlock, flash]);

  // Üst çubuk: kaydırınca çizgi ve başlık belirir
  useEffect(() => {
    const root = scrollRootRef.current;
    const header = headerRef.current;
    if (!root || !header) return;
    const onScroll = () => setScrolled(root.scrollTop > 8);
    root.addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver(([e]) => setTitleVisible(!e.isIntersecting), { root, rootMargin: '-56px 0px 0px 0px' });
    io.observe(header);
    return () => {
      root.removeEventListener('scroll', onScroll);
      io.disconnect();
    };
  }, [scrollRootRef]);

  // "/" kenardaki soru alanına odaklar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || t.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      if (window.matchMedia('(min-width: 1280px)').matches) document.getElementById('kenar-girdi')?.focus();
      else setKenarOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Komut paletinden "bu belgeye sor"
  useEffect(() => {
    const onAsk = (e: Event) => {
      const query = (e as CustomEvent<{ query: string }>).detail?.query;
      if (!query) return;
      if (!window.matchMedia('(min-width: 1280px)').matches) setKenarOpen(true);
      void ask({ query });
    };
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [ask]);

  const jump = (page: number, index: number) => {
    if (index >= 0) flash(page, index);
    else document.querySelector(`section[data-page="${page}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="flex h-dvh">
      <SkipLink target="belge-metni" />
      <div className="relative min-w-0 flex-1">
        <div ref={scrollRootRef} className="h-full overflow-y-auto [scrollbar-gutter:stable]">
          <div
            className={cn(
              'sticky top-0 z-20 flex h-13 items-center gap-2 px-3 transition-[background-color,border-color] duration-(--dur-2) sm:px-5',
              scrolled ? 'border-b border-rule bg-paper/85 backdrop-blur-xl' : 'border-b border-transparent',
            )}
          >
            <a
              href={hrefFor({ name: 'shelf' })}
              className="flex min-h-8 items-center gap-2 rounded-[6px] px-2 text-ui font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <Mark className="size-[18px] text-ink" />
              Raf
            </a>
            <p
              className={cn(
                'min-w-0 flex-1 truncate text-center text-ui font-medium text-ink transition-[opacity,transform] duration-(--dur-2)',
                titleVisible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
              )}
              aria-hidden={!titleVisible}
            >
              {doc.title}
            </p>
            <div className="flex items-center gap-0.5">
              <ListenButton />
              <Tip label="Ara ve komutlar" keys={['⌘', 'K']}>
                <Button variant="ghost" size="icon" aria-label="Ara ve komutlar" onClick={() => setCommandOpen(true)}>
                  <MagnifyingGlass size={17} />
                </Button>
              </Tip>
              <AppearanceMenu />
              {wide ? null : (
              <Button variant="ghost" size="sm" onClick={() => setKenarOpen(true)} aria-label="Kenarı aç">
                <Notebook size={16} /> Kenar{notes.length ? <span className="text-ink-3 tnum">{notes.length}</span> : null}
              </Button>
              )}
            </div>
          </div>

          <div className="mx-auto grid max-w-[58rem] grid-cols-[minmax(0,1fr)] gap-10 px-6 pb-48 sm:px-10 lg:grid-cols-[2rem_minmax(0,1fr)]">
            <div className="sticky top-28 hidden self-start lg:block">
              <Fihrist headings={headings} pages={pages.map((p) => p.page)} scrollRoot={scrollRootRef} onJump={jump} />
            </div>
            <article id="belge-metni" tabIndex={-1} className="read mx-auto w-full max-w-(--measure) text-ink outline-none">
              <header ref={headerRef} className="flex items-end gap-6 pt-14 pb-10 font-ui sm:pt-20">
                <EbruCover seed={doc.id} label={false} className="w-20 shrink-0 sm:w-24" />
                <div className="min-w-0 pb-1">
                  <p className="text-meta text-ink-3">
                    {docMeta({ ...doc, noteCount: notes.length })} · {relativeDate(doc.createdAt)}
                  </p>
                  <h1 className="display mt-2.5 text-h1 text-ink">{doc.title}</h1>
                </div>
              </header>
              {pages.map((p, i) => (
                <Page key={p.page} page={p.page} blocks={p.blocks} markers={markers} showFolio={i > 0} />
              ))}
              <footer className="mt-16 flex items-center gap-4 font-ui" aria-label="Belgenin sonu">
                <span className="h-px flex-1 bg-rule" />
                <Mark className="size-4 text-ink-3" />
                <span className="h-px flex-1 bg-rule" />
              </footer>
              <p className="mt-6 text-center font-ui text-meta text-ink-3">
                Bir pasajı seçip <span className="text-ink-2">Açıkla</span> diyebilir ya da <Kbd>/</Kbd> ile kenara sorabilirsin.
              </p>
            </article>
          </div>
        </div>
        <SelectionBar containerRef={scrollRootRef} />
        <Dock />
      </div>

      {wide ? (
        <Margin className="w-[24.5rem] shrink-0 border-l border-rule" />
      ) : (
        <Sheet open={kenarOpen} onOpenChange={setKenarOpen}>
          <SheetContent title="Kenar">
            <Margin className="h-full" />
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
