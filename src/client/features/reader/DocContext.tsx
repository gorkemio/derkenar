import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { AskStage, AudioArtifact, ChatModel, DocumentDetail, Note, NoteAnchor, SearchHit } from '../../../shared/types.js';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';
import { blockId } from './typeset';

export interface PendingNote {
  kind: 'answer' | 'explain';
  question: string;
  quote?: string;
  anchor?: NoteAnchor;
  model: ChatModel;
  stage: AskStage;
  body: string;
  citations: SearchHit[];
  error?: string;
}

export interface Draft {
  mode: 'ask' | 'note';
  quote?: string;
  anchor?: NoteAnchor;
  /** artarak değişir; bileşen odaklanmak için izler */
  nonce: number;
}

export interface Highlight {
  page: number;
  blocks: number[];
}

interface DocState {
  doc: DocumentDetail;
  notes: Note[];
  pending: PendingNote | null;
  episodes: AudioArtifact[];
  setEpisodes: React.Dispatch<React.SetStateAction<AudioArtifact[]>>;
  model: ChatModel;
  setModel: (m: ChatModel) => void;
  ask: (p: { query: string; kind?: 'answer' | 'explain'; quote?: string; anchor?: NoteAnchor }) => Promise<void>;
  retry: () => void;
  stop: () => void;
  dismissPending: () => void;
  addPersonalNote: (p: { body: string; quote?: string; anchor?: NoteAnchor }) => Promise<boolean>;
  editNote: (id: string, body: string) => Promise<boolean>;
  removeNote: (id: string) => Promise<void>;
  highlight: Highlight | null;
  setHighlight: (h: Highlight | null) => void;
  /** Paragrafa kaydır ve kısa bir yıkama ile işaretle */
  flash: (page: number, block: number) => void;
  draft: Draft | null;
  setDraft: (d: Omit<Draft, 'nonce'> | null) => void;
  /** Kenarda bir nota kaydır */
  focusNote: (id: string) => void;
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
}

const Ctx = createContext<DocState | null>(null);

export function DocProvider({
  doc,
  initialNotes,
  initialEpisodes,
  children,
}: {
  doc: DocumentDetail;
  initialNotes: Note[];
  initialEpisodes: AudioArtifact[];
  children: ReactNode;
}) {
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [episodes, setEpisodes] = useState<AudioArtifact[]>(initialEpisodes);
  const [pending, setPending] = useState<PendingNote | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [model, setModel] = useState<ChatModel>('gemma-4-31b');
  const abortRef = useRef<AbortController | null>(null);
  const lastAsk = useRef<Parameters<DocState['ask']>[0] | null>(null);
  const scrollRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const ask = useCallback<DocState['ask']>(
    async ({ query, kind = 'answer', quote, anchor }) => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      lastAsk.current = { query, kind, quote, anchor };
      setPending({ kind, question: query, quote, anchor, model, stage: 'search', body: '', citations: [] });
      try {
        await api.ask(
          { query, kind, documentId: doc.id, model, quote, anchor },
          {
            signal: ac.signal,
            onEvent: (e) => {
              if (e.type === 'stage') setPending((p) => p && { ...p, stage: e.stage });
              else if (e.type === 'sources') setPending((p) => p && { ...p, citations: e.citations });
              else if (e.type === 'delta') setPending((p) => p && { ...p, stage: 'write', body: p.body + e.text });
              else if (e.type === 'done') {
                setNotes((ns) => [...ns, e.note]);
                setPending(null);
              }
            },
          },
        );
      } catch (err) {
        if (ac.signal.aborted) return;
        setPending((p) => p && { ...p, error: humanError(err) });
      }
    },
    [doc.id, model],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    setPending(null);
  }, []);

  const retry = useCallback(() => {
    if (lastAsk.current) void ask(lastAsk.current);
  }, [ask]);

  const addPersonalNote = useCallback<DocState['addPersonalNote']>(
    async (p) => {
      try {
        const note = await api.addNote(doc.id, p);
        setNotes((ns) => [...ns, note]);
        return true;
      } catch (err) {
        toast.error(humanError(err));
        return false;
      }
    },
    [doc.id],
  );

  const editNote = useCallback(async (id: string, body: string) => {
    try {
      const note = await api.updateNote(id, body);
      setNotes((ns) => ns.map((n) => (n.id === id ? note : n)));
      return true;
    } catch (err) {
      toast.error(humanError(err));
      return false;
    }
  }, []);

  const removeNote = useCallback(async (id: string) => {
    let removed: Note | undefined;
    setNotes((ns) => {
      removed = ns.find((n) => n.id === id);
      return ns.filter((n) => n.id !== id);
    });
    try {
      await api.deleteNote(id);
      toast('Not silindi');
    } catch (err) {
      if (removed) setNotes((ns) => [...ns, removed!].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      toast.error(humanError(err));
    }
  }, []);

  const flash = useCallback((page: number, block: number) => {
    const el = document.getElementById(blockId(page, block));
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.classList.remove('is-washed');
    void el.offsetWidth;
    el.classList.add('is-washed');
    window.setTimeout(() => el.classList.remove('is-washed'), 2200);
  }, []);

  const nonce = useRef(0);
  const setDraft = useCallback((d: Omit<Draft, 'nonce'> | null) => {
    nonce.current += 1;
    setDraftState(d ? { ...d, nonce: nonce.current } : null);
  }, []);

  const focusNote = useCallback((id: string) => {
    const el = document.getElementById(`note-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    el.classList.remove('is-washed');
    void el.offsetWidth;
    el.classList.add('is-washed');
    window.setTimeout(() => el.classList.remove('is-washed'), 2200);
  }, []);

  const value = useMemo<DocState>(
    () => ({
      doc,
      notes,
      pending,
      episodes,
      setEpisodes,
      model,
      setModel,
      ask,
      retry,
      stop,
      dismissPending: () => setPending(null),
      addPersonalNote,
      editNote,
      removeNote,
      highlight,
      setHighlight,
      flash,
      draft,
      setDraft,
      focusNote,
      scrollRootRef,
    }),
    [doc, notes, pending, episodes, model, ask, retry, stop, addPersonalNote, editNote, removeNote, highlight, flash, draft, setDraft, focusNote],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDoc(): DocState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDoc, DocProvider içinde kullanılmalı.');
  return v;
}

/** Notların sayfadaki yerleri: bir blok → o bloğa bağlı not numaraları. */
export function noteMarkers(notes: Note[], docId: string): Map<string, Array<{ id: string; n: number }>> {
  const map = new Map<string, Array<{ id: string; n: number }>>();
  notes.forEach((note, i) => {
    const n = i + 1;
    const add = (page: number, block: number) => {
      const key = `${page}:${block}`;
      const list = map.get(key) ?? [];
      if (!list.some((x) => x.id === note.id)) list.push({ id: note.id, n });
      map.set(key, list);
    };
    if (note.anchor) {
      add(note.anchor.page, note.anchor.block);
      return;
    }
    const first = note.citations.find((c) => c.documentId === docId && c.blocks?.length);
    if (first?.blocks) add(first.pageNumber, first.blocks[0]);
  });
  return map;
}
