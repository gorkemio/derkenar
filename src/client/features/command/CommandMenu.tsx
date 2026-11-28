import { ArrowLeft, ArrowsOutSimple, BookOpenText, ChatCircleText, CircleNotch, Moon, Pause, Play, Plus, Sparkle, Sun, SunHorizon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import type { SearchHit } from '../../../shared/types.js';
import { navigate, useRoute } from '@/app/router';
import { useLibrary } from '@/app/store';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';
import { docMeta } from '@/lib/format';
import { setTheme } from '@/lib/theme';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/ui/command';
import { Kbd } from '@/ui/kbd';
import { useImport } from '../import/ImportProvider';
import { usePlayer } from '../listen/PlayerProvider';

/** Arama alıntısı: biçim işaretleri atılır; parça kelime ortasından başlıyorsa yarım kelime kesilir. */
function snippet(text: string) {
  let t = text.replace(/[#*`>]/g, '').replace(/\s+/g, ' ').trim();
  if (/^[a-zçğıöşü]/.test(t)) t = `…${t.slice(t.indexOf(' ') + 1)}`;
  return t.length > 220 ? `${t.slice(0, 220).replace(/\s+\S*$/, '')}…` : t;
}

/** Belge ekranına "bu belgeye sor" iletmek için olay adı */
export const ASK_EVENT = 'derkenar:ask';

export function CommandMenu() {
  const { documents, commandOpen, setCommandOpen } = useLibrary();
  const route = useRoute();
  const player = usePlayer();
  const { openImport } = useImport();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ q: string; hits: SearchHit[] | null; error?: string } | null>(null);

  // ⌘K / Ctrl+K her yerden
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandOpen, setCommandOpen]);

  useEffect(() => {
    if (!commandOpen) {
      setQuery('');
      setResults(null);
    }
  }, [commandOpen]);

  const run = (fn: () => void) => {
    setCommandOpen(false);
    fn();
  };

  const q = query.trim();
  const inDoc = route.name === 'doc';
  const docTitle = inDoc ? documents?.find((d) => d.id === route.id)?.title : undefined;

  const search = async (text: string) => {
    setResults({ q: text, hits: null });
    try {
      const hits = await api.search({ query: text, documentId: undefined, topK: 8 });
      setResults({ q: text, hits });
    } catch (err) {
      setResults({ q: text, hits: [], error: humanError(err) });
    }
  };

  if (results) {
    return (
      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen} label="Arama sonuçları" shouldFilter={false}>
        <div className="flex items-center gap-2 border-b border-rule px-2.5">
          <button type="button" onClick={() => setResults(null)} aria-label="Geri" className="grid size-8 cursor-pointer place-items-center rounded-[6px] text-ink-3 hover:bg-hover hover:text-ink">
            <ArrowLeft size={16} />
          </button>
          <p className="min-h-13 flex-1 truncate py-4 font-read text-[0.9375rem] text-ink italic">“{results.q}”</p>
        </div>
        <CommandList>
          {results.hits === null ? (
            <div className="flex items-center justify-center gap-2 py-10 text-ui text-ink-3">
              <CircleNotch size={15} className="animate-spin" /> Bütün belgelerde aranıyor
            </div>
          ) : results.hits.length === 0 ? (
            <p className="px-3 py-10 text-center text-ui text-ink-3">{results.error ?? 'Eşleşen bir paragraf bulunamadı.'}</p>
          ) : (
            <CommandGroup heading={`${results.hits.length} paragraf`}>
              {results.hits.map((h) => (
                <CommandItem
                  key={h.chunkId}
                  value={h.chunkId}
                  onSelect={() => run(() => navigate({ name: 'doc', id: h.documentId, page: h.pageNumber, block: h.blocks?.[0] }))}
                  className="items-start py-2.5"
                >
                  <BookOpenText className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate font-medium text-ink">{h.documentTitle}</span>
                      <span className="shrink-0 text-meta text-ink-3">s.{h.pageNumber}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block font-read text-[0.8125rem] leading-snug text-ink-2">
                      {snippet(h.content)}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    );
  }

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen} label="Komut paleti">
      <CommandInput value={query} onValueChange={setQuery} placeholder={inDoc ? 'Ara, bu belgeye sor ya da komut yaz…' : 'Ara, belge aç ya da komut yaz…'} />
      <CommandList>
        {q.length < 3 ? <CommandEmpty>Sonuç yok.</CommandEmpty> : null}
        {q.length >= 3 ? (
          <CommandGroup heading="Sor ve ara" forceMount>
            {inDoc ? (
              <CommandItem
                value={`__ask ${q}`}
                forceMount
                onSelect={() => run(() => window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: { query: q } })))}
              >
                <Sparkle weight="fill" className="text-mark!" />
                <span className="truncate">
                  “{q}”<span className="text-ink-3"> · {docTitle ? 'bu belgeye sor' : 'sor'}</span>
                </span>
                <Kbd className="ml-auto">↵</Kbd>
              </CommandItem>
            ) : null}
            <CommandItem value={`__search ${q}`} forceMount onSelect={() => void search(q)}>
              <ChatCircleText />
              <span className="truncate">
                “{q}”<span className="text-ink-3"> · bütün belgelerde ara</span>
              </span>
            </CommandItem>
          </CommandGroup>
        ) : null}

        {documents?.length ? (
          <CommandGroup heading="Belgeler">
            {documents.map((d) => (
              <CommandItem key={d.id} value={`belge ${d.title} ${d.filename}`} onSelect={() => run(() => navigate({ name: 'doc', id: d.id }))}>
                <BookOpenText />
                <span className="truncate">{d.title}</span>
                <span className="ml-auto shrink-0 text-meta text-ink-3">{docMeta(d)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {player.episode ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Dinle">
              <CommandItem value="dinle oynat duraklat" onSelect={() => run(player.toggle)}>
                {player.playing ? <Pause /> : <Play />}
                {player.playing ? 'Duraklat' : 'Oynat'}
                <span className="ml-auto truncate text-meta text-ink-3">{player.episode.title}</span>
              </CommandItem>
              <CommandItem value="dinleme odası aç" onSelect={() => run(player.openRoom)}>
                <ArrowsOutSimple /> Dinleme odasını aç
              </CommandItem>
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading="Genel">
          <CommandItem value="yeni kaynak ekle yükle" onSelect={() => run(() => openImport())}>
            <Plus /> Yeni kaynak
          </CommandItem>
          {inDoc ? (
            <CommandItem value="raf kütüphane geri" onSelect={() => run(() => navigate({ name: 'shelf' }))}>
              <ArrowLeft /> Rafa dön
            </CommandItem>
          ) : null}
          <CommandItem value="tema gece koyu" onSelect={() => run(() => setTheme('gece'))}>
            <Moon /> Tema: Gece
          </CommandItem>
          <CommandItem value="tema kağıt kagit açık" onSelect={() => run(() => setTheme('kagit'))}>
            <Sun /> Tema: Kâğıt
          </CommandItem>
          <CommandItem value="tema sistem" onSelect={() => run(() => setTheme('sistem'))}>
            <SunHorizon /> Tema: Sistem
          </CommandItem>
        </CommandGroup>
      </CommandList>
      <div className="flex items-center gap-4 border-t border-rule px-4 py-2.5 text-meta text-ink-3">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> gez
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>↵</Kbd> seç
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <Kbd>esc</Kbd> kapat
        </span>
      </div>
    </CommandDialog>
  );
}
