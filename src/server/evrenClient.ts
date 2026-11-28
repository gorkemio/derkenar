import type {
  ChatModel,
  DocumentPage,
  OcrModel,
  TermsStatus,
  VoiceId,
} from '../shared/types.js';

export interface OcrResult {
  text: string;
  pages: DocumentPage[];
}

export interface RerankItem {
  index: number;
  relevanceScore: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface EvrenGateway {
  readonly isConfigured: boolean;
  readonly baseUrl: string;
  getLastDailyRemainingTokens(): number | null;
  getTermsStatus(): Promise<TermsStatus>;
  acceptTerms(version: number): Promise<{ acceptedVersion: number; acceptedAt: string }>;
  getQuota(): Promise<Record<string, unknown> | null>;
  ocrFile(params: {
    model: OcrModel;
    fileBuffer: Buffer;
    filename: string;
    mimeType: string;
    layout?: boolean;
  }): Promise<OcrResult>;
  createEmbeddings(
    inputs: readonly string[],
    dimensions?: number,
    onBatch?: (done: number, total: number) => void,
  ): Promise<number[][]>;
  rerank(query: string, documents: readonly string[]): Promise<RerankItem[]>;
  chatCompletion(params: {
    model: ChatModel;
    messages: ChatMessage[];
    maxTokens?: number;
    thinking?: boolean;
    temperature?: number;
    jsonMode?: boolean;
  }): Promise<string>;
  synthesizePcm(params: {
    input: string;
    voice: VoiceId;
    speed?: number;
  }): Promise<Buffer>;
  /** Akışlı yanıt. Tanımlı değilse çağıranlar `chatCompletion`a düşer. */
  chatCompletionStream?(params: {
    model: ChatModel;
    messages: ChatMessage[];
    maxTokens?: number;
    thinking?: boolean;
    temperature?: number;
    signal?: AbortSignal;
  }): AsyncIterable<string>;
}

export class EvrenApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requiredTermsVersion?: number;
  public readonly requestId?: string;

  constructor(options: {
    message: string;
    status: number;
    code?: string;
    requiredTermsVersion?: number;
    requestId?: string;
  }) {
    super(options.message);
    this.name = 'EvrenApiError';
    this.status = options.status;
    this.code = options.code ?? 'evren_api_error';
    this.requiredTermsVersion = options.requiredTermsVersion;
    this.requestId = options.requestId;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class EvrenClient implements EvrenGateway {
  public readonly baseUrl: string;
  private readonly apiKey: string;
  private lastDailyRemainingTokens: number | null = null;

  constructor(apiKey: string, baseUrl: string) {
    this.apiKey = apiKey.trim();
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  get isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  getLastDailyRemainingTokens(): number | null {
    return this.lastDailyRemainingTokens;
  }

  private assertConfigured(): void {
    if (!this.isConfigured) {
      throw new EvrenApiError({
        status: 503,
        code: 'api_key_missing',
        message:
          'EVREN_API_KEY tanımlı değil. Proje kökünde .env dosyası oluşturup evren_llm_... anahtarınızı ekleyin.',
      });
    }
  }

  private captureHeaders(headers: Headers): void {
    const remaining = headers.get('x-evren-daily-remaining-tokens');
    if (remaining !== null) {
      const parsed = Number(remaining);
      if (Number.isFinite(parsed)) {
        this.lastDailyRemainingTokens = parsed;
      }
    }
  }

  private async requestWithRetry(
    endpointPath: string,
    init: RequestInit,
    maxRetries = 2,
  ): Promise<Response> {
    this.assertConfigured();
    const url = `${this.baseUrl}${endpointPath}`;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const headers = new Headers(init.headers);
      // Send only Authorization header (sending two auth headers fails on EVREN with 400)
      headers.set('Authorization', `Bearer ${this.apiKey}`);

      const res = await fetch(url, { ...init, headers });
      this.captureHeaders(res.headers);

      if (res.ok) return res;

      const requestId =
        res.headers.get('x-evren-request-id') ?? res.headers.get('x-request-id') ?? undefined;

      if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
        const retryAfterSec = Number(res.headers.get('retry-after') ?? '0');
        const waitMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 15_000)
            : 1000 * 2 ** attempt;
        // Okunmayan gövde bağlantıyı açık tutar; yeniden denemeden önce bırak.
        await res.body?.cancel().catch(() => {});
        await sleep(waitMs);
        init.signal?.throwIfAborted();
        continue;
      }

      let rawBody = '';
      try {
        rawBody = await res.text();
      } catch {
        rawBody = '';
      }

      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        parsed = null;
      }

      const errObj = (parsed?.error ?? parsed) as Record<string, unknown> | undefined;
      const evrenMeta = errObj?.evren as Record<string, unknown> | undefined;
      const code =
        typeof errObj?.code === 'string'
          ? errObj.code
          : typeof errObj?.type === 'string'
            ? errObj.type
            : `http_${res.status}`;
      const message =
        typeof errObj?.message === 'string'
          ? errObj.message
          : rawBody.slice(0, 300) || `EVREN API hatası (${res.status})`;
      const requiredTermsVersion =
        typeof evrenMeta?.required_terms_version === 'number'
          ? evrenMeta.required_terms_version
          : undefined;

      throw new EvrenApiError({
        status: res.status,
        code,
        message,
        requiredTermsVersion,
        requestId,
      });
    }

    throw new EvrenApiError({
      status: 503,
      code: 'retry_exhausted',
      message: 'EVREN API isteği yeniden denemelerden sonra başarısız oldu.',
    });
  }

  async getTermsStatus(): Promise<TermsStatus> {
    const res = await this.requestWithRetry('/terms/status', { method: 'GET' }, 1);
    const data = (await res.json()) as {
      current_version: number;
      is_material: boolean;
      doc_path: string;
      accepted: boolean;
    };
    return {
      currentVersion: data.current_version,
      isMaterial: Boolean(data.is_material),
      docPath: String(data.doc_path ?? ''),
      accepted: Boolean(data.accepted),
    };
  }

  async acceptTerms(version: number): Promise<{ acceptedVersion: number; acceptedAt: string }> {
    const res = await this.requestWithRetry(
      '/terms/accept',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version }),
      },
      1,
    );
    const data = (await res.json()) as { accepted_version: number; accepted_at: string };
    return {
      acceptedVersion: data.accepted_version,
      acceptedAt: data.accepted_at,
    };
  }

  async getQuota(): Promise<Record<string, unknown> | null> {
    const res = await this.requestWithRetry('/quota', { method: 'GET' }, 0);
    const data = (await res.json()) as Record<string, unknown>;
    const remaining =
      typeof data.daily_remaining_tokens === 'number'
        ? data.daily_remaining_tokens
        : typeof data.remaining_tokens === 'number'
          ? data.remaining_tokens
          : null;
    if (remaining !== null) {
      this.lastDailyRemainingTokens = remaining;
    }
    return data;
  }

  async ocrFile(params: {
    model: OcrModel;
    fileBuffer: Buffer;
    filename: string;
    mimeType: string;
    layout?: boolean;
  }): Promise<OcrResult> {
    const form = new FormData();
    form.append('model', params.model);
    if (params.layout !== false) {
      form.append('layout', 'true');
    }
    const bytes = new Uint8Array(params.fileBuffer.byteLength);
    bytes.set(params.fileBuffer);
    const blob = new Blob([bytes], { type: params.mimeType });
    form.append('file', blob, params.filename);

    const res = await this.requestWithRetry('/ocr', {
      method: 'POST',
      body: form,
    });

    const data = (await res.json()) as {
      text?: string;
      pages?: Array<{
        page?: number;
        width?: number;
        height?: number;
        text?: string;
        blocks?: Array<{
          bbox: [number, number, number, number];
          category: string;
          text: string;
        }>;
      }>;
    };

    const fullText = String(data.text ?? '');
    const pages: DocumentPage[] =
      Array.isArray(data.pages) && data.pages.length > 0
        ? data.pages.map((p, idx) => ({
            page: typeof p.page === 'number' ? p.page : idx + 1,
            width: p.width,
            height: p.height,
            text: String(p.text ?? ''),
            blocks: p.blocks,
          }))
        : [{ page: 1, text: fullText }];

    return { text: fullText, pages };
  }

  async createEmbeddings(
    inputs: readonly string[],
    dimensions = 1024,
    onBatch?: (done: number, total: number) => void,
  ): Promise<number[][]> {
    if (inputs.length === 0) return [];
    const results: number[][] = [];
    const batchSize = 32;

    for (let i = 0; i < inputs.length; i += batchSize) {
      const slice = inputs.slice(i, i + batchSize);
      const res = await this.requestWithRetry('/embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen3-embedding-8b',
          input: slice,
          dimensions,
        }),
      });
      const json = (await res.json()) as {
        data: Array<{ index: number; embedding: number[] }>;
      };
      const sorted = [...json.data].sort((a, b) => a.index - b.index);
      for (const item of sorted) {
        results.push(item.embedding);
      }
      onBatch?.(Math.min(i + batchSize, inputs.length), inputs.length);
    }

    return results;
  }

  async rerank(query: string, documents: readonly string[]): Promise<RerankItem[]> {
    if (documents.length === 0) return [];
    // qwen3-reranker-8b has a 4K token window per document; clip overly long chunks safely
    const safeDocs = documents.map((d) => (d.length > 6000 ? d.slice(0, 6000) : d));
    const res = await this.requestWithRetry('/rerank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'qwen3-reranker-8b',
        query,
        documents: safeDocs,
      }),
    });

    const json = (await res.json()) as {
      results: Array<{ index: number; relevance_score: number }>;
    };

    return [...(json.results ?? [])]
      .map((r) => ({ index: r.index, relevanceScore: r.relevance_score }))
      .sort((a, b) => b.relevanceScore - a.relevanceScore);
  }

  async chatCompletion(params: {
    model: ChatModel;
    messages: ChatMessage[];
    maxTokens?: number;
    thinking?: boolean;
    temperature?: number;
    jsonMode?: boolean;
  }): Promise<string> {
    const thinking = params.thinking ?? false;
    const defaultMaxTokens = thinking ? 4096 : 2048;

    const payload: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      max_tokens: params.maxTokens ?? defaultMaxTokens,
      thinking,
    };
    if (typeof params.temperature === 'number') {
      payload.temperature = params.temperature;
    }
    if (params.jsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    const res = await this.requestWithRetry('/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = (await res.json()) as {
      choices?: Array<{
        message?: { content?: string | null };
        finish_reason?: string;
      }>;
    };

    const content = json.choices?.[0]?.message?.content;
    if (!content || !content.trim()) {
      throw new EvrenApiError({
        status: 502,
        code: 'empty_completion',
        message: 'Model boş yanıt döndürdü. Biraz sonra yeniden dene.',
      });
    }
    return content.trim();
  }

  /**
   * Akışlı sohbet yanıtı: OpenAI uyumlu SSE (`data: {choices:[{delta:{content}}]}` … `data: [DONE]`).
   * Yalnızca yanıt metni parçalarını verir; düşünme (reasoning) parçaları atlanır.
   */
  async *chatCompletionStream(params: {
    model: ChatModel;
    messages: ChatMessage[];
    maxTokens?: number;
    thinking?: boolean;
    temperature?: number;
    signal?: AbortSignal;
  }): AsyncIterable<string> {
    const thinking = params.thinking ?? false;
    const payload: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      max_tokens: params.maxTokens ?? (thinking ? 4096 : 2048),
      thinking,
      stream: true,
    };
    if (typeof params.temperature === 'number') payload.temperature = params.temperature;

    const res = await this.requestWithRetry('/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(payload),
      signal: params.signal,
    });
    if (!res.body) return;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let produced = false;
    /** Tek bir SSE satırını çözer; `[DONE]` gelince `done: true` döner. */
    const parseLine = (raw: string): { done: boolean; piece?: string } => {
      const line = raw.trim();
      if (!line.startsWith('data:')) return { done: false };
      const data = line.slice(5).trim();
      if (data === '[DONE]') return { done: true };
      try {
        const json = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string | null } }> };
        return { done: false, piece: json.choices?.[0]?.delta?.content ?? undefined };
      } catch {
        return { done: false }; // Bozuk satırı atla
      }
    };
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          // Son satır yeni satırla bitmemiş olabilir
          buf += decoder.decode();
          const last = parseLine(buf);
          if (last.piece) {
            produced = true;
            yield last.piece;
          }
          break;
        }
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const parsed = parseLine(buf.slice(0, nl));
          buf = buf.slice(nl + 1);
          if (parsed.done) return;
          if (parsed.piece) {
            produced = true;
            yield parsed.piece;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
    if (!produced) {
      throw new EvrenApiError({
        status: 502,
        code: 'empty_completion',
        message: 'Model boş yanıt döndürdü. Biraz sonra yeniden dene.',
      });
    }
  }

  async synthesizePcm(params: {
    input: string;
    voice: VoiceId;
    speed?: number;
  }): Promise<Buffer> {
    const res = await this.requestWithRetry('/audio/speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'voxcpm2',
        voice: params.voice,
        input: params.input,
        response_format: 'pcm',
        speed: params.speed ?? 1.0,
      }),
    });

    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }
}
