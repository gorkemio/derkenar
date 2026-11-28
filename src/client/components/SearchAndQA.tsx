import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Library,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '@/api';
import { DerkenarMark } from '@/components/brand/DerkenarMark';
import { AICitations, type AnswerPart, type PassageSource } from '@/components/ui/ai-citations';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ThoughtChain,
  ThoughtChainContent,
  ThoughtChainItem,
  ThoughtChainStep,
  ThoughtChainTrigger,
} from '@/components/ui/thought-chain';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { ChatModel, DocumentDetail, QaResponse, SearchHit } from '../../shared/types.js';

interface SearchAndQAProps {
  document: DocumentDetail;
  pendingQuestion?: string | null;
  onPendingQuestionConsumed?: () => void;
  onError: (msg: string) => void;
  onQuotaRefresh: () => void;
  onJumpToPage: (documentId: string, pageNumber: number) => void;
}

type Scope = 'current' | 'all';

interface Turn {
  id: string;
  query: string;
  mode: 'qa' | 'search';
  scope: Scope;
  model: ChatModel;
  status: 'pending' | 'done' | 'error';
  result?: QaResponse;
  hits?: SearchHit[];
  error?: string;
}

const MODELS: ReadonlyArray<{ id: ChatModel; label: string; note: string }> = [
  { id: 'gemma-4-31b', label: 'Hızlı', note: 'gemma-4-31b' },
  { id: 'glm-5.3', label: 'Derin akıl yürütme', note: 'glm-5.3' },
];

const STARTER_PROMPTS = [
  'Bu belgedeki ana kavramları ve aralarındaki farkları özetle.',
  'Sınavda çıkabilecek en kritik 3 nokta nedir?',
  'Belgedeki sayısal örnekleri veya maliyet dengesini açıkla.',
];

/** Strips markdown scaffolding (#, **, list bullets) from OCR passages for compact previews. */
function cleanSnippet(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toSources(hits: SearchHit[]): PassageSource[] {
  return hits.map((hit, idx) => ({
    id: hit.chunkId,
    index: idx + 1,
    documentTitle: hit.documentTitle,
    pageNumber: hit.pageNumber,
    snippet: cleanSnippet(hit.content),
    score: hit.rerankScore,
  }));
}

/**
 * Splits the model answer on inline markers such as "[Kaynak 2]" or "[Sayfa 3]" and attaches each
 * marker to the text that precedes it, producing parts for <AICitations />.
 */
function toAnswerParts(answer: string, sources: PassageSource[]): AnswerPart[] {
  const marker = /\[[^\]]*(?:Kaynak\s*\d+|Sayfa\s*\d+)[^\]]*\]/gi;
  const parts: AnswerPart[] = [];
  let last = 0;
  for (const m of answer.matchAll(marker)) {
    const start = m.index ?? 0;
    const text = answer.slice(last, start);
    last = start + m[0].length;

    let matched: PassageSource | undefined;
    const k = m[0].match(/Kaynak\s*(\d+)/i);
    if (k) matched = sources.find((s) => s.index === Number(k[1]));
    const p = m[0].match(/Sayfa\s*(\d+)/i);
    if (!matched && p) matched = sources.find((s) => s.pageNumber === Number(p[1]));

    const trimmed = text.replace(/\s+$/, '');
    if (trimmed) {
      parts.push({ text: trimmed, cite: matched ? [matched.id] : undefined });
    } else if (matched && parts.length > 0) {
      const prev = parts[parts.length - 1];
      prev.cite = [...new Set([...(prev.cite ?? []), matched.id])];
    }
  }
  const tail = answer.slice(last);
  if (tail) parts.push({ text: tail });
  return parts;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Yanıtı kopyala"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            });
          }}
        >
          {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? 'Kopyalandı' : 'Kopyala'}</TooltipContent>
    </Tooltip>
  );
}

function PipelineTrace({ turn }: { turn: Turn }) {
  const pending = turn.status === 'pending';
  const hits = turn.result?.citations ?? turn.hits ?? [];
  const scopeLabel = turn.scope === 'current' ? 'bu belgede' : 'tüm kütüphanede';
  const [open, setOpen] = useState(false);

  if (pending) {
    return (
      <ThoughtChain>
        <ThoughtChainStep status="active">
          <ThoughtChainTrigger meta={turn.mode === 'qa' ? turn.model : 'qwen3-reranker-8b'}>
            {turn.mode === 'qa'
              ? `Kaynaklar ${scopeLabel} aranıyor ve yanıt hazırlanıyor`
              : `Parçalar ${scopeLabel} aranıyor`}
          </ThoughtChainTrigger>
        </ThoughtChainStep>
      </ThoughtChain>
    );
  }

  if (turn.status === 'error') {
    return (
      <ThoughtChain>
        <ThoughtChainStep status="error">
          <ThoughtChainTrigger>İstek tamamlanamadı</ThoughtChainTrigger>
        </ThoughtChainStep>
      </ThoughtChain>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex cursor-pointer items-center gap-1.5 rounded text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <Check className="size-3" aria-hidden="true" />
        {turn.mode === 'qa' ? '3 adım' : '2 adım'} · {hits.length} kaynak
        <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open ? (
        <ThoughtChain className="mt-2.5 rounded-lg border border-border p-3">
          <ThoughtChainStep status="done" defaultOpen>
            <ThoughtChainTrigger meta="qwen3-embedding-8b">Anlamsal arama</ThoughtChainTrigger>
            <ThoughtChainContent>
              <ThoughtChainItem>Sorgu vektörleştirildi, {scopeLabel} en yakın parçalar seçildi.</ThoughtChainItem>
            </ThoughtChainContent>
          </ThoughtChainStep>
          <ThoughtChainStep status="done" defaultOpen>
            <ThoughtChainTrigger meta="qwen3-reranker-8b">Yeniden sıralama</ThoughtChainTrigger>
            <ThoughtChainContent>
              <ThoughtChainItem>
                {hits.length} parça ilgi sırasına göre tutuldu
              </ThoughtChainItem>
            </ThoughtChainContent>
          </ThoughtChainStep>
          {turn.mode === 'qa' ? (
            <ThoughtChainStep status="done" defaultOpen>
              <ThoughtChainTrigger meta={turn.result?.model ?? turn.model}>Kaynaklı yanıt</ThoughtChainTrigger>
              <ThoughtChainContent>
                <ThoughtChainItem>Yanıt yalnızca seçilen parçalara dayanarak yazıldı.</ThoughtChainItem>
              </ThoughtChainContent>
            </ThoughtChainStep>
          ) : null}
        </ThoughtChain>
      ) : null}
    </div>
  );
}

function SearchResults({
  hits,
  onOpen,
}: {
  hits: SearchHit[];
  onOpen: (hit: SearchHit) => void;
}) {
  if (hits.length === 0) {
    return <p className="text-sm text-muted-foreground">Eşleşen parça bulunamadı.</p>;
  }
  return (
    <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {hits.map((hit, i) => (
        <li key={hit.chunkId}>
          <button
            type="button"
            onClick={() => onOpen(hit)}
            className="group flex w-full cursor-pointer gap-3 px-3.5 py-3 text-left outline-none transition-colors hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.04]"
          >
            <span className="mt-0.5 font-mono text-2xs text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-xs">
                <span className="truncate font-medium text-foreground">{hit.documentTitle}</span>
                <span className="shrink-0 font-mono text-2xs text-muted-foreground">s.{hit.pageNumber}</span>
                <span className="ml-auto shrink-0 font-mono text-2xs text-muted-foreground tabular-nums" title="Yeniden sıralama skoru">
                  {hit.rerankScore.toFixed(3)}
                </span>
              </span>
              <span className="mt-1 line-clamp-2 block text-[13px] leading-relaxed text-muted-foreground group-hover:text-foreground/80">
                {cleanSnippet(hit.content)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function SearchAndQA({
  document: doc,
  pendingQuestion,
  onPendingQuestionConsumed,
  onError,
  onQuotaRefresh,
  onJumpToPage,
}: SearchAndQAProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('current');
  const [chatModel, setChatModel] = useState<ChatModel>('gemma-4-31b');
  const [turns, setTurns] = useState<Turn[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const busy = turns.some((t) => t.status === 'pending');
  const currentModel = MODELS.find((m) => m.id === chatModel) ?? MODELS[0];

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [query]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const executeQuery = async (mode: 'qa' | 'search', override?: string) => {
    const q = (override ?? query).trim();
    if (!q || busy) return;
    setQuery('');
    onError('');

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const base: Turn = { id, query: q, mode, scope, model: chatModel, status: 'pending' };
    setTurns((prev) => [...prev, base]);

    const targetDocId = scope === 'current' ? doc.id : undefined;
    try {
      if (mode === 'search') {
        const hits = await api.search({ query: q, documentId: targetDocId, topK: 5 });
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'done', hits } : t)));
      } else {
        const result = await api.askQuestion({ query: q, documentId: targetDocId, model: chatModel });
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'done', result } : t)));
      }
      onQuotaRefresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sorgu sırasında hata oluştu.';
      setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'error', error: message } : t)));
      onError(message);
    }
  };

  // Questions sent from the ⌘K palette
  const executeRef = useRef(executeQuery);
  executeRef.current = executeQuery;
  const consumedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingQuestion || consumedRef.current === pendingQuestion) return;
    consumedRef.current = pendingQuestion;
    onPendingQuestionConsumed?.();
    void executeRef.current('qa', pendingQuestion);
  }, [pendingQuestion, onPendingQuestionConsumed]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void executeQuery('qa');
    }
  };

  const jump = (documentId: string, page: number) => onJumpToPage(documentId, page);

  const docTitle = useMemo(() => doc.title, [doc.title]);

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-[720px] flex-1 px-6 pt-8 pb-6">
        {turns.length === 0 ? (
          <div className="flex flex-col items-start pt-10">
            <span className="grid size-9 place-items-center rounded-xl border border-border bg-card">
              <Sparkles className="size-4 text-accent" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-foreground">
              Bu belgeye soru sor
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
              Yanıtlar yalnızca <span className="text-foreground">{docTitle}</span> içindeki parçalara
              dayanır ve her iddia sayfa atfıyla gelir.
            </p>
            <div className="mt-6 flex w-full flex-col gap-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void executeQuery('qa', prompt)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 text-left text-[13px] text-foreground/85 outline-none transition-colors hover:border-foreground/15 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring dark:bg-foreground/[0.02]"
                >
                  {prompt}
                  <ArrowUp className="size-3.5 shrink-0 rotate-45 text-muted-foreground transition-colors group-hover:text-accent" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {turns.map((turn) => {
              const hits = turn.result?.citations ?? turn.hits ?? [];
              const sources = toSources(hits);
              return (
                <section key={turn.id} className="flex flex-col gap-4 animate-[rise-in_220ms_ease_both]">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-foreground/[0.06] px-3.5 py-2 text-[14px] leading-relaxed text-foreground">
                      {turn.mode === 'search' ? (
                        <Search className="mr-1.5 inline size-3.5 -translate-y-px text-muted-foreground" aria-label="Arama" />
                      ) : null}
                      {turn.query}
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <DerkenarMark className="mt-0.5 size-6 shrink-0" />
                    <div className="flex min-w-0 flex-1 flex-col gap-3">
                      <PipelineTrace turn={turn} />

                      {turn.status === 'done' && turn.mode === 'qa' && turn.result ? (
                        <>
                          <AICitations
                            parts={toAnswerParts(turn.result.answer, sources)}
                            sources={sources}
                            listAllSources
                            onOpenSource={(s) => {
                              const hit = hits.find((h) => h.chunkId === s.id);
                              if (hit) jump(hit.documentId, hit.pageNumber);
                            }}
                          />
                          <div className="-ml-1.5 flex items-center gap-0.5">
                            <CopyButton text={turn.result.answer} />
                            <span className="ml-1 font-mono text-2xs text-muted-foreground">{turn.result.model}</span>
                          </div>
                        </>
                      ) : null}

                      {turn.status === 'done' && turn.mode === 'search' ? (
                        <SearchResults hits={hits} onOpen={(h) => jump(h.documentId, h.pageNumber)} />
                      ) : null}

                      {turn.status === 'error' ? (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/[0.06] px-3 py-2 text-[13px] text-foreground">
                          <span className="min-w-0">{turn.error}</span>
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={busy}
                            onClick={() => void executeQuery(turn.mode, turn.query)}
                          >
                            Tekrar dene
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="sticky bottom-0 z-10 bg-gradient-to-t from-background from-60% to-transparent px-6 pt-6 pb-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeQuery('qa');
          }}
          className="mx-auto w-full max-w-[720px] rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] focus-within:border-foreground/20 focus-within:shadow-[0_0_0_3px_var(--ring),0_8px_24px_-12px_rgb(0_0_0/0.12)] dark:bg-[color-mix(in_oklch,var(--card)_80%,var(--foreground)_3%)]"
        >
          <label htmlFor="qa-composer" className="sr-only">
            Belgeye soru sor
          </label>
          <textarea
            id="qa-composer"
            ref={textareaRef}
            rows={1}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={scope === 'current' ? 'Bu belge hakkında bir şey sor…' : 'Tüm kütüphanede sor…'}
            className="block max-h-[200px] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[14px] leading-relaxed text-foreground placeholder:text-muted-foreground/80 outline-none"
          />
          <div className="flex items-center gap-1 px-2 pb-2">
            <button
              type="button"
              onClick={() => setScope((s) => (s === 'current' ? 'all' : 'current'))}
              aria-label={`Kapsam: ${scope === 'current' ? 'bu belge' : 'tüm kütüphane'}. Değiştirmek için tıklayın.`}
              className="flex h-7 max-w-[220px] cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 text-xs text-foreground/85 outline-none transition-colors hover:bg-foreground/[0.04] focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              {scope === 'current' ? (
                <FileText className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              ) : (
                <Library className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              )}
              <span className="truncate">{scope === 'current' ? docTitle : 'Tüm kütüphane'}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring data-[state=open]:bg-foreground/[0.06] data-[state=open]:text-foreground"
                >
                  {currentModel.label}
                  <ChevronDown className="size-3" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">Yanıt modeli</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={chatModel} onValueChange={(v) => setChatModel(v as ChatModel)}>
                  {MODELS.map((m) => (
                    <DropdownMenuRadioItem key={m.id} value={m.id} className="text-[13px]">
                      <span className="flex flex-col">
                        <span>{m.label}</span>
                        <span className="font-mono text-2xs text-muted-foreground">{m.note}</span>
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="ml-auto flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={busy || !query.trim()}
                    onClick={() => void executeQuery('search')}
                  >
                    <Search className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sadece ara</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Yanıt üretmeden ilgili parçaları listele</TooltipContent>
              </Tooltip>
              <Button
                type="submit"
                size="icon-xs"
                className="rounded-lg"
                disabled={busy || !query.trim()}
                aria-label="Gönder"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </form>
        <p className="mx-auto mt-2 max-w-[720px] text-center text-2xs text-muted-foreground">
          <kbd className="font-mono">Enter</kbd> gönder · <kbd className="font-mono">Shift + Enter</kbd> yeni satır
        </p>
      </div>
    </div>
  );
}
