import { ArrowUp, X } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import type { AskStage, Note, SearchHit } from '../../../shared/types.js';
import { navigate } from '@/app/router';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';
import { citeLetter, relativeDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { floatSurface } from '@/ui/popover';
import { Answer, citedIndexes, type CiteHandlers } from '../margin/Answer';

const STAGE: Record<AskStage, string> = {
  search: 'Bütün belgelerde aranıyor',
  rerank: 'En ilgili parçalar sıralanıyor',
  write: 'Yazılıyor',
};

interface Live {
  question: string;
  stage: AskStage;
  body: string;
  citations: SearchHit[];
  error?: string;
}

const handlers: CiteHandlers = {
  onEnter: () => {},
  onLeave: () => {},
  onOpen: (c) => navigate({ name: 'doc', id: c.documentId, page: c.pageNumber, block: c.blocks?.[0] }),
};

function Sources({ citations, body }: { citations: SearchHit[]; body: string }) {
  const used = citedIndexes(body, citations);
  const list = used.length ? used : citations.map((_, i) => i);
  if (!list.length) return null;
  return (
    <ul className="mt-3 flex flex-col gap-1 border-t border-rule pt-3">
      {list.map((i) => {
        const c = citations[i];
        return (
          <li key={i}>
            <button type="button" onClick={() => handlers.onOpen(c)} className="flex w-full cursor-pointer items-baseline gap-2 text-left text-meta text-ink-3 hover:text-ink">
              <span className="font-semibold text-mark">{citeLetter(i)}</span>
              <span className="truncate text-ink-2">{c.documentTitle}</span>
              <span className="shrink-0">s.{c.pageNumber}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Raf üstünde: bütün belgelere soru. Yanıt bir kartta akar, son sorular altta durur. */
export function ShelfAsk() {
  const [text, setText] = useState('');
  const [recent, setRecent] = useState<Note[]>([]);
  const [live, setLive] = useState<Live | null>(null);
  const [shown, setShown] = useState<Note | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api
      .shelfNotes()
      .then((n) => setRecent(n.slice(-3).reverse()))
      .catch(() => {});
    return () => abortRef.current?.abort();
  }, []);

  const submit = async () => {
    const q = text.trim();
    if (!q || (live && !live.error)) return;
    setText('');
    setShown(null);
    const ac = new AbortController();
    abortRef.current = ac;
    setLive({ question: q, stage: 'search', body: '', citations: [] });
    try {
      await api.ask(
        { query: q },
        {
          signal: ac.signal,
          onEvent: (e) => {
            if (e.type === 'stage') setLive((l) => l && { ...l, stage: e.stage });
            else if (e.type === 'sources') setLive((l) => l && { ...l, citations: e.citations });
            else if (e.type === 'delta') setLive((l) => l && { ...l, stage: 'write', body: l.body + e.text });
            else if (e.type === 'done') {
              setLive(null);
              setShown(e.note);
              setRecent((r) => [e.note, ...r.filter((x) => x.id !== e.note.id)].slice(0, 3));
            }
          },
        },
      );
    } catch (err) {
      if (!ac.signal.aborted) setLive((l) => l && { ...l, error: humanError(err) });
    }
  };

  const card = live ?? (shown ? { question: shown.question, body: shown.body, citations: shown.citations, stage: 'write' as AskStage } : null);

  return (
    <div className="relative w-full lg:w-[28rem]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex items-center gap-2 rounded-full border border-rule bg-sunken py-1 pr-1 pl-4 transition-colors focus-within:border-rule-strong"
      >
        <label htmlFor="raf-sor" className="sr-only">
          Bütün notlarına sor
        </label>
        <input
          id="raf-sor"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Bütün notlarına sor…"
          className="min-h-8 flex-1 bg-transparent font-read text-[0.9375rem] text-ink italic outline-none placeholder:text-ink-3"
        />
        <button
          type="submit"
          aria-label="Sor"
          disabled={!text.trim()}
          className="grid size-8 cursor-pointer place-items-center rounded-full bg-ink text-paper transition-opacity disabled:cursor-default disabled:opacity-25"
        >
          <ArrowUp size={14} weight="bold" />
        </button>
      </form>

      {!card && recent.length ? (
        <ul className="mt-3 flex flex-col gap-1.5 px-4">
          {recent.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setShown(n)} className="flex w-full cursor-pointer items-baseline gap-3 text-left">
                <span className="truncate font-read text-[0.875rem] text-ink-2 italic underline decoration-rule-strong underline-offset-4 hover:text-ink">{n.question}</span>
                <span className="shrink-0 text-meta text-ink-4">{relativeDate(n.createdAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {card ? (
        <div className={cn(floatSurface, 'absolute top-full right-0 left-0 z-30 mt-2 max-h-[60vh] overflow-y-auto p-5 animate-[rise_var(--dur-2)_var(--ease-out)]')} aria-live="polite">
          <div className="flex items-start gap-3">
            <p className="flex-1 font-read text-[1rem] leading-snug text-ink italic">{card.question}</p>
            <button
              type="button"
              aria-label="Kapat"
              onClick={() => {
                abortRef.current?.abort();
                setLive(null);
                setShown(null);
              }}
              className="grid size-6 cursor-pointer place-items-center rounded text-ink-3 hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
          {card.body ? <Answer text={card.body} citations={card.citations} handlers={handlers} className="mt-2.5 text-body leading-relaxed text-ink/90" /> : null}
          {live?.error ? (
            <div className="mt-3 flex items-center gap-3">
              <p className="flex-1 text-ui text-danger">{live.error}</p>
              <Button size="sm" variant="secondary" onClick={() => (setText(live.question), setLive(null))}>
                Düzenle
              </Button>
            </div>
          ) : live ? (
            <p className="sheen mt-3 text-ui font-medium">{STAGE[live.stage]}</p>
          ) : null}
          {!live ? <Sources citations={card.citations} body={card.body} /> : null}
        </div>
      ) : null}
    </div>
  );
}
