import crypto from 'node:crypto';
import { blocksForPassage } from '../../shared/blocks.js';
import type { AskEvent, ChatModel, DocumentPage, Note, NoteAnchor, QaResponse, SearchHit } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import type { ChatMessage, EvrenGateway } from '../evrenClient.js';
import { cosineSimilarity } from '../vectorMath.js';

const ANSWER_SYSTEM =
  'Sen titiz bir Türkçe ders asistanısın. Yalnızca verilen kaynak parçalarına dayanarak açık, akıcı ve doğru yanıt ver. ' +
  'Kaynaklarda olmayan bir şeyi uydurma; bilgi yoksa bunu açıkça söyle. ' +
  'Her önemli bilginin hemen ardından ilgili kaynağın numarasını köşeli parantezle yaz: [1], [2] gibi; birden fazla kaynak için [1][3]. ' +
  'Başlık kullanma. Kısa paragraflar, gerekirse madde listesi kullan. Öğrenciye "sen" diye hitap et.';

const EXPLAIN_SYSTEM =
  'Öğrenci ders notundan bir pasaj seçti ve açıklamanı istiyor. Pasajı sade bir Türkçeyle, iyi bir öğretmen gibi açıkla: ' +
  'ne anlattığını, neden önemli olduğunu ve gerekiyorsa kısa bir örnek ver. Yalnızca verilen kaynaklara dayan; ' +
  'her bilginin ardından kaynak numarasını [1] biçiminde yaz. En fazla iki kısa paragraf. Öğrenciye "sen" diye hitap et.';

export class SearchService {
  constructor(
    private readonly db: AppDatabase,
    private readonly evren: EvrenGateway,
  ) {}

  async search(params: {
    query: string;
    documentId?: string;
    topK?: number;
    onStage?: (stage: 'rerank') => void;
  }): Promise<SearchHit[]> {
    const query = params.query.trim();
    if (!query) return [];

    const topK = Math.min(Math.max(params.topK ?? 5, 1), 15);
    const storedChunks = this.db.getChunks(params.documentId);
    if (storedChunks.length === 0) return [];

    const [queryEmbedding] = await this.evren.createEmbeddings([query], 1024);
    if (!queryEmbedding || queryEmbedding.length === 0) return [];

    const candidates = storedChunks
      .map((chunk) => ({
        chunk,
        vectorScore: cosineSimilarity(queryEmbedding, chunk.embedding),
      }))
      .sort((a, b) => b.vectorScore - a.vectorScore)
      .slice(0, Math.min(20, storedChunks.length));

    params.onStage?.('rerank');
    const reranked = await this.evren.rerank(
      query,
      candidates.map((c) => c.chunk.content),
    );

    const pagesByDoc = new Map<string, DocumentPage[]>();
    const pagesOf = (docId: string) => {
      let pages = pagesByDoc.get(docId);
      if (!pages) {
        pages = this.db.getDocument(docId)?.pages ?? [];
        pagesByDoc.set(docId, pages);
      }
      return pages;
    };

    const hits: SearchHit[] = [];
    for (const item of reranked.slice(0, topK)) {
      const candidate = candidates[item.index];
      if (!candidate) continue;
      const page = pagesOf(candidate.chunk.documentId).find((p) => p.page === candidate.chunk.pageNumber);
      hits.push({
        chunkId: candidate.chunk.id,
        documentId: candidate.chunk.documentId,
        documentTitle: candidate.chunk.documentTitle,
        pageNumber: candidate.chunk.pageNumber,
        content: candidate.chunk.content,
        vectorScore: Math.round(candidate.vectorScore * 1000) / 1000,
        rerankScore: Math.round(item.relevanceScore * 1000) / 1000,
        blocks: page ? blocksForPassage(page.text, candidate.chunk.content) : [],
      });
    }

    return hits;
  }

  async answerQuestion(params: {
    query: string;
    documentId?: string;
    model?: ChatModel;
  }): Promise<QaResponse> {
    const model: ChatModel = params.model === 'glm-5.3' ? 'glm-5.3' : 'gemma-4-31b';
    const citations = await this.search({
      query: params.query,
      documentId: params.documentId,
      topK: 5,
    });

    if (citations.length === 0) {
      return {
        answer:
          'Bu soruyla eşleşen bir belge parçası bulunamadı. Önce bir belge yüklediğinizden veya farklı anahtar kelimeler denediğinizden emin olun.',
        model,
        citations: [],
      };
    }

    const contextBlock = citations
      .map(
        (hit, i) =>
          `[Kaynak ${i + 1} | ${hit.documentTitle} — Sayfa ${hit.pageNumber}]\n${hit.content}`,
      )
      .join('\n\n---\n\n');

    const answer = await this.evren.chatCompletion({
      model,
      thinking: model === 'glm-5.3',
      maxTokens: 4096,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'Sen titiz bir Türkçe belge araştırma asistanısın. Yalnızca aşağıda verilen kaynak parçalarına dayanarak açık, anlaşılır ve doğru yanıt ver. Bilgi kaynaklarda yoksa bunu açıkça belirt, uydurma. Her önemli bilginin yanında ilgili kaynağı [Sayfa X] veya [Belge Adı, Sayfa X] şeklinde göster.',
        },
        {
          role: 'user',
          content: `Kaynaklar:\n${contextBlock}\n\nSoru: ${params.query}`,
        },
      ],
    });

    return {
      answer,
      model,
      citations,
    };
  }

  /**
   * Akışlı soru/açıklama. Gerçek aşamaları bildirir (arama → sıralama → yazma), yanıtı parça
   * parça iletir ve bitince kenar notu olarak kaydeder. İstek iptal edilirse not kaydedilmez.
   */
  async ask(params: {
    query: string;
    kind: 'answer' | 'explain';
    documentId?: string;
    model?: ChatModel;
    quote?: string;
    anchor?: NoteAnchor;
    signal?: AbortSignal;
    onEvent: (e: AskEvent) => void | Promise<void>;
  }): Promise<Note | null> {
    const model: ChatModel = params.model === 'glm-5.3' ? 'glm-5.3' : 'gemma-4-31b';
    const quote = params.quote?.trim().slice(0, 1200) || undefined;
    const searchQuery = (params.kind === 'explain' && quote ? quote : params.query).slice(0, 800);

    await params.onEvent({ type: 'stage', stage: 'search' });
    const citations = await this.search({
      query: searchQuery,
      documentId: params.documentId,
      topK: 5,
      onStage: () => void params.onEvent({ type: 'stage', stage: 'rerank' }),
    });
    if (params.signal?.aborted) return null;
    await params.onEvent({ type: 'sources', citations });

    let body = '';
    if (citations.length === 0) {
      body = 'Bu soruya dayanak olacak bir parça bulunamadı. Soruyu farklı kelimelerle dene ya da kapsamı genişlet.';
      await params.onEvent({ type: 'delta', text: body });
    } else {
      await params.onEvent({ type: 'stage', stage: 'write' });
      const sources = citations
        .map((hit, i) => `[${i + 1}] (${hit.documentTitle}, sayfa ${hit.pageNumber})\n${hit.content}`)
        .join('\n\n---\n\n');
      const userContent =
        params.kind === 'explain'
          ? `Seçilen pasaj:\n"${quote ?? params.query}"\n\nKaynaklar:\n${sources}`
          : `${quote ? `Öğrencinin seçtiği pasaj:\n"${quote}"\n\n` : ''}Kaynaklar:\n${sources}\n\nSoru: ${params.query}`;
      const messages: ChatMessage[] = [
        { role: 'system', content: params.kind === 'explain' ? EXPLAIN_SYSTEM : ANSWER_SYSTEM },
        { role: 'user', content: userContent },
      ];
      const common = { model, messages, thinking: model === 'glm-5.3', maxTokens: 4096, temperature: 0.2 };

      if (this.evren.chatCompletionStream) {
        for await (const piece of this.evren.chatCompletionStream({ ...common, signal: params.signal })) {
          if (params.signal?.aborted) return null;
          body += piece;
          await params.onEvent({ type: 'delta', text: piece });
        }
      } else {
        body = await this.evren.chatCompletion(common);
        await params.onEvent({ type: 'delta', text: body });
      }
    }
    if (params.signal?.aborted) return null;

    const note = this.db.createNote({
      id: crypto.randomUUID(),
      documentId: params.documentId ?? null,
      kind: params.kind,
      question: params.kind === 'explain' ? '' : params.query.trim(),
      body: body.trim(),
      model,
      quote: quote ?? null,
      anchor: params.anchor ?? null,
      citations,
    });
    await params.onEvent({ type: 'done', note });
    return note;
  }
}
