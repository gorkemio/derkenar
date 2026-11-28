import type { ChatModel, QaResponse, SearchHit } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import type { EvrenGateway } from '../evrenClient.js';
import { cosineSimilarity } from '../vectorMath.js';

export class SearchService {
  constructor(
    private readonly db: AppDatabase,
    private readonly evren: EvrenGateway,
  ) {}

  async search(params: {
    query: string;
    documentId?: string;
    topK?: number;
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

    const reranked = await this.evren.rerank(
      query,
      candidates.map((c) => c.chunk.content),
    );

    const hits: SearchHit[] = [];
    for (const item of reranked.slice(0, topK)) {
      const candidate = candidates[item.index];
      if (!candidate) continue;
      hits.push({
        chunkId: candidate.chunk.id,
        documentId: candidate.chunk.documentId,
        documentTitle: candidate.chunk.documentTitle,
        pageNumber: candidate.chunk.pageNumber,
        content: candidate.chunk.content,
        vectorScore: Math.round(candidate.vectorScore * 1000) / 1000,
        rerankScore: Math.round(item.relevanceScore * 1000) / 1000,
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
}
