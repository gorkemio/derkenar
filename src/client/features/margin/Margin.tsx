import { ArrowUp, CaretDown, Copy, DotsThree, NotePencil, PencilSimple, Quotes, Trash, X } from '@phosphor-icons/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ChatModel, Note, SearchHit } from '../../../shared/types.js';
import { navigate } from '@/app/router';
import { copyText } from '@/lib/clipboard';
import { citeLetter, relativeDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/ui/menu';
import { Tip } from '@/ui/tooltip';
import { useDoc, type PendingNote } from '../reader/DocContext';
import { Answer, citedIndexes, type CiteHandlers } from './Answer';

const STAGE_LABEL: Record<PendingNote['stage'], string> = {
  search: 'Kaynaklar aranıyor',
  rerank: 'En ilgili parçalar sıralanıyor',
  write: 'Yazılıyor',
};

const EXAMPLES = ['Bu belgenin ana fikri ne?', 'Sınavda çıkabilecek üç nokta neler?', 'En zor kavramı basitçe anlat.'];

const MODELS: Array<{ id: ChatModel; label: string; note: string }> = [
  { id: 'gemma-4-31b', label: 'Hızlı', note: 'gemma-4-31b' },
  { id: 'glm-5.3', label: 'Derin', note: 'glm-5.3 · akıl yürüterek' },
];

function plain(text: string) {
  return text.replace(/\s*\[(?:\d+(?:\s*[,;]\s*\d+)*|(?:Kaynak|Sayfa)[^\]]*)\]/gi, '').replace(/\*\*/g, '');
}

function useCiteHandlers(): CiteHandlers {
  const { doc, setHighlight, flash } = useDoc();
  return {
    onEnter: (c) => {
      if (c.documentId === doc.id && c.blocks?.length) setHighlight({ page: c.pageNumber, blocks: c.blocks });
    },
    onLeave: () => setHighlight(null),
    onOpen: (c) => {
      setHighlight(null);
      if (c.documentId !== doc.id) {
        navigate({ name: 'doc', id: c.documentId, page: c.pageNumber, block: c.blocks?.[0] });
        return;
      }
      if (c.blocks?.length) flash(c.pageNumber, c.blocks[0]);
      else {
        const el = document.querySelector<HTMLElement>(`[data-page="${c.pageNumber}"][data-block]`);
        if (el) flash(c.pageNumber, Number(el.dataset.block));
      }
    },
  };
}

function Sources({ citations, used, h }: { citations: SearchHit[]; used: number[]; h: CiteHandlers }) {
  const list = used.length ? used : citations.map((_, i) => i);
  if (!list.length) return null;
  return (
    <span className="flex flex-wrap gap-x-2.5 gap-y-1">
      {list.map((i) => {
        const c = citations[i];
        return (
          <button
            key={i}
            type="button"
            onMouseEnter={() => h.onEnter(c)}
            onMouseLeave={h.onLeave}
            onClick={() => h.onOpen(c)}
            className="cursor-pointer whitespace-nowrap text-ink-3 transition-colors hover:text-ink"
          >
            <span className="font-semibold text-mark">{citeLetter(i)}</span> s.{c.pageNumber}
          </button>
        );
      })}
    </span>
  );
}

function QuoteLine({ text }: { text: string }) {
  return (
    <p className="mb-2 line-clamp-3 border-l-2 border-mark/60 pl-3 font-read text-[0.875rem] leading-snug text-ink-2 italic">{text}</p>
  );
}

function NoteView({ note, n }: { note: Note; n: number }) {
  const { editNote, removeNote, setHighlight, flash } = useDoc();
  const h = useCiteHandlers();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.body);
  const used = citedIndexes(note.body, note.citations);

  const onAnchor = () => {
    if (note.anchor) flash(note.anchor.page, note.anchor.block);
  };

  return (
    <article
      id={`note-${note.id}`}
      className="group/note relative grid grid-cols-[1.75rem_minmax(0,1fr)] rounded-[6px] py-4 pr-1"
      onMouseEnter={() => note.anchor && setHighlight({ page: note.anchor.page, blocks: [note.anchor.block] })}
      onMouseLeave={() => note.anchor && setHighlight(null)}
    >
      <button
        type="button"
        onClick={onAnchor}
        disabled={!note.anchor}
        className="mt-0.5 self-start text-left font-ui text-ui font-semibold text-mark tnum enabled:cursor-pointer"
        aria-label={note.anchor ? `Not ${n}: sayfadaki yerine git` : `Not ${n}`}
      >
        {n}
      </button>
      <div className="min-w-0">
        {note.quote ? <QuoteLine text={note.quote} /> : null}
        {note.kind === 'answer' && note.question ? (
          <p className="mb-1.5 font-read text-[1.0rem] leading-snug text-ink italic pretty">{note.question}</p>
        ) : null}
        {note.kind === 'explain' ? <p className="mb-1.5 text-meta font-medium text-ink-3">Açıklama</p> : null}

        {editing ? (
          <div className="flex flex-col gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={Math.min(8, Math.max(2, text.split('\n').length))}
              className="w-full resize-none rounded-[6px] border border-rule bg-sunken px-2.5 py-2 text-body text-ink outline-none focus:border-rule-strong"
              autoFocus
            />
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => (setEditing(false), setText(note.body))}>
                Vazgeç
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const value = text.trim();
                  if (!value) return;
                  // Kaydedilemezse düzenleme açık kalsın; yazılan metin kaybolmasın
                  if (await editNote(note.id, value)) setEditing(false);
                }}
              >
                Kaydet
              </Button>
            </div>
          </div>
        ) : note.kind === 'note' ? (
          <p className="text-body leading-relaxed whitespace-pre-wrap text-ink pretty">{note.body}</p>
        ) : (
          <Answer text={note.body} citations={note.citations} handlers={h} className="text-body leading-relaxed text-ink/90" />
        )}

        <div className="mt-2.5 flex items-center gap-3 text-meta">
          <Sources citations={note.citations} used={used} h={h} />
          <span className="ml-auto text-ink-3">{relativeDate(note.createdAt)}</span>
        </div>
      </div>

      <div className="absolute top-3 right-0 opacity-0 transition-opacity group-focus-within/note:opacity-100 group-hover/note:opacity-100">
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Not seçenekleri" className="bg-paper/80 backdrop-blur">
              <DotsThree size={18} weight="bold" />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem
              onSelect={() => {
                void copyText(plain(note.body));
              }}
            >
              <Copy /> Kopyala
            </MenuItem>
            {note.kind === 'note' ? (
              <MenuItem onSelect={() => setEditing(true)}>
                <PencilSimple /> Düzenle
              </MenuItem>
            ) : null}
            <MenuSeparator />
            <MenuItem onSelect={() => void removeNote(note.id)} className="text-danger data-highlighted:text-danger">
              <Trash /> Sil
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </article>
  );
}

function PendingView({ p, n }: { p: PendingNote; n: number }) {
  const { stop, retry, dismissPending } = useDoc();
  const h = useCiteHandlers();
  return (
    <article className="grid grid-cols-[1.75rem_minmax(0,1fr)] py-4 pr-1" aria-live="polite" aria-busy={!p.error}>
      <span className="mt-0.5 font-ui text-ui font-semibold text-mark tnum">{n}</span>
      <div className="min-w-0">
        {p.quote ? <QuoteLine text={p.quote} /> : null}
        {p.kind === 'answer' ? <p className="mb-1.5 font-read text-[1.0rem] leading-snug text-ink italic pretty">{p.question}</p> : null}
        {p.kind === 'explain' ? <p className="mb-1.5 text-meta font-medium text-ink-3">Açıklama</p> : null}
        {p.body ? (
          <Answer text={p.body} citations={p.citations} handlers={h} className="text-body leading-relaxed text-ink/90" />
        ) : null}
        {p.error ? (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-ui text-danger">{p.error}</p>
            <div className="flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={retry}>
                Yeniden dene
              </Button>
              <Button size="sm" variant="ghost" onClick={dismissPending}>
                Kapat
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-3 text-ui">
            <span className="sheen font-medium">{STAGE_LABEL[p.stage]}</span>
            {p.citations.length && p.stage !== 'write' ? <span className="text-meta text-ink-3">{p.citations.length} parça bulundu</span> : null}
            <Button variant="quiet" size="sm" className="ml-auto text-meta" onClick={stop}>
              Durdur
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}

function Composer() {
  const { ask, addPersonalNote, draft, setDraft, model, setModel, pending } = useDoc();
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const mode = draft?.mode ?? 'ask';
  const current = MODELS.find((m) => m.id === model) ?? MODELS[0];

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  useEffect(() => {
    if (draft) ref.current?.focus();
  }, [draft]);

  const submit = useCallback(async () => {
    const value = text.trim();
    if (!value) return;
    if (mode === 'note') {
      const ok = await addPersonalNote({ body: value, quote: draft?.quote, anchor: draft?.anchor });
      if (ok) {
        setText('');
        setDraft(null);
      }
      return;
    }
    if (pending && !pending.error) return;
    setText('');
    const q = draft;
    setDraft(null);
    await ask({ query: value, quote: q?.quote, anchor: q?.anchor });
  }, [text, mode, addPersonalNote, draft, setDraft, ask, pending]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
    if (e.key === 'Escape' && draft) {
      e.preventDefault();
      setDraft(null);
    }
  };

  return (
    <div className="border-t border-rule bg-paper px-4 pt-3 pb-4">
      <div className="rounded-[8px] border border-rule bg-sunken transition-colors focus-within:border-rule-strong">
        {draft?.quote ? (
          <div className="flex items-start gap-2 border-b border-rule px-3 py-2">
            <Quotes size={14} className="mt-0.5 shrink-0 text-mark" weight="fill" />
            <p className="line-clamp-2 flex-1 font-read text-[0.8125rem] leading-snug text-ink-2 italic">{draft.quote}</p>
            <button type="button" aria-label="Seçili pasajı kaldır" onClick={() => setDraft(null)} className="cursor-pointer text-ink-3 hover:text-ink">
              <X size={14} />
            </button>
          </div>
        ) : null}
        <label htmlFor="kenar-girdi" className="sr-only">
          {mode === 'note' ? 'Kenara not düş' : 'Bu belgeye sor'}
        </label>
        <textarea
          id="kenar-girdi"
          ref={ref}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={mode === 'note' ? 'Kenara not düş…' : draft?.quote ? 'Bu pasajla ilgili sor…' : 'Bu belgeye sor…'}
          className="block max-h-[200px] w-full resize-none bg-transparent px-3 pt-2.5 pb-1.5 text-body leading-relaxed text-ink outline-none placeholder:text-ink-3"
        />
        <div className="flex items-center gap-1 px-1.5 pb-1.5">
          <button
            type="button"
            onClick={() => setDraft(mode === 'note' ? (draft?.quote ? { ...draft, mode: 'ask' } : null) : { mode: 'note', quote: draft?.quote, anchor: draft?.anchor })}
            className={cn(
              'flex min-h-7 cursor-pointer items-center gap-1.5 rounded-[5px] px-2 text-meta font-medium transition-colors',
              mode === 'note' ? 'bg-mark-wash text-mark' : 'text-ink-3 hover:bg-hover hover:text-ink',
            )}
            aria-pressed={mode === 'note'}
          >
            <NotePencil size={14} /> Not
          </button>
          {mode === 'ask' ? (
            <Menu>
              <MenuTrigger asChild>
                <button type="button" className="flex min-h-7 cursor-pointer items-center gap-1 rounded-[5px] px-2 text-meta font-medium text-ink-3 transition-colors hover:bg-hover hover:text-ink">
                  {current.label} <CaretDown size={11} />
                </button>
              </MenuTrigger>
              <MenuContent align="start" side="top">
                <MenuLabel>Yanıt modeli</MenuLabel>
                <MenuRadioGroup value={model} onValueChange={(v) => setModel(v as ChatModel)}>
                  {MODELS.map((m) => (
                    <MenuRadioItem key={m.id} value={m.id}>
                      <span className="flex flex-col">
                        <span className="text-ink">{m.label}</span>
                        <span className="text-meta text-ink-3">{m.note}</span>
                      </span>
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
          ) : null}
          <Tip label={mode === 'note' ? 'Notu kaydet' : 'Gönder'} keys={['↵']}>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!text.trim() || (mode === 'ask' && !!pending && !pending.error)}
              aria-label={mode === 'note' ? 'Notu kaydet' : 'Gönder'}
              className="ml-auto grid size-7 cursor-pointer place-items-center rounded-full bg-ink text-paper transition-[opacity,transform] active:scale-95 disabled:cursor-default disabled:opacity-25"
            >
              <ArrowUp size={14} weight="bold" />
            </button>
          </Tip>
        </div>
      </div>
    </div>
  );
}

function EmptyMargin() {
  const { ask } = useDoc();
  return (
    <div className="px-1 pt-6 pb-4">
      <p className="font-read text-[1.125rem] leading-snug text-ink italic">Sorularını buraya yaz.</p>
      <p className="mt-2 text-ui leading-relaxed text-ink-2 pretty">
        Yanıtlar yalnızca bu belgeye dayanır ve hangi paragraftan geldiğini gösterir. Bir pasajı seçip açıklamasını da isteyebilirsin.
      </p>
      <ul className="mt-5 flex flex-col gap-2.5">
        {EXAMPLES.map((q) => (
          <li key={q}>
            <button
              type="button"
              onClick={() => void ask({ query: q })}
              className="cursor-pointer text-left font-read text-[0.9375rem] text-ink-2 italic underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-mark"
            >
              {q}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Kenar: belgenin notları, akan yanıt ve soru alanı. */
export function Margin({ className }: { className?: string }) {
  const { notes, pending } = useDoc();
  const listRef = useRef<HTMLDivElement>(null);
  const count = notes.length + (pending ? 1 : 0);

  // Yeni not ya da akan yanıt geldiğinde, kullanıcı alttaysa alta kaydır
  const bodyLen = pending?.body.length ?? 0;
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (nearBottom || bodyLen === 0) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [notes.length, bodyLen, pending?.stage]);

  return (
    <aside aria-label="Kenar" className={cn('flex min-h-0 flex-col bg-paper', className)}>
      <header className="flex h-12 shrink-0 items-center justify-between px-5">
        <h2 className="text-ui font-medium text-ink">Kenar</h2>
        {notes.length ? <span className="text-meta text-ink-3 tnum">{notes.length} not</span> : null}
      </header>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4">
        {count === 0 ? (
          <EmptyMargin />
        ) : (
          <div className="divide-y divide-rule">
            {notes.map((note, i) => (
              <NoteView key={note.id} note={note} n={i + 1} />
            ))}
            {pending ? <PendingView p={pending} n={notes.length + 1} /> : null}
          </div>
        )}
      </div>
      <Composer />
    </aside>
  );
}
