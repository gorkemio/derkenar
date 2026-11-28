import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { AppDatabase } from '../db.js';
import { EvrenApiError, type EvrenGateway } from '../evrenClient.js';
import { PCM_BYTES_PER_SECOND } from '../wavBuilder.js';

function createMockGateway(options?: { termsAccepted?: boolean }): EvrenGateway {
  let termsAccepted = options?.termsAccepted ?? true;

  return {
    isConfigured: true,
    baseUrl: 'https://evren-llmapi.ssyz.org.tr/v1',
    getLastDailyRemainingTokens: () => 14_950_000,
    async getTermsStatus() {
      return {
        currentVersion: 1,
        isMaterial: true,
        docPath: 'docs/legal/LLM_TERMS_OF_SERVICE_v1.md',
        accepted: termsAccepted,
      };
    },
    async acceptTerms(version: number) {
      termsAccepted = true;
      return { acceptedVersion: version, acceptedAt: new Date().toISOString() };
    },
    async getQuota() {
      return { daily_remaining_tokens: 14_950_000 };
    },
    async ocrFile() {
      if (!termsAccepted) {
        throw new EvrenApiError({
          status: 403,
          code: 'terms_not_accepted',
          message: 'Kullanım şartları onaylanmadı.',
          requiredTermsVersion: 1,
        });
      }
      return {
        text: 'Kuantum hesaplama kübit temellidir.',
        pages: [
          {
            page: 1,
            text: 'Kuantum hesaplama kübit temellidir.\n<svg viewBox="0 0 80 40"><title>Kübit Şeması</title><circle cx="20" cy="20" r="10"/></svg>',
          },
          {
            page: 2,
            text: 'Süperpozisyon ve dolanıklık temel ilkelerdir.',
          },
        ],
      };
    },
    async createEmbeddings(inputs) {
      return inputs.map((text) => {
        const lower = text.toLowerCase();
        return [
          lower.includes('kübit') || lower.includes('kuantum') ? 0.95 : 0.1,
          lower.includes('süperpozisyon') || lower.includes('dolanıklık') ? 0.9 : 0.15,
          0.2,
          0.05,
        ];
      });
    },
    async rerank(query, documents) {
      const q = query.toLowerCase();
      return documents
        .map((doc, index) => ({
          index,
          relevanceScore: doc.toLowerCase().includes(q.split(' ')[0] ?? '') ? 0.96 : 0.42,
        }))
        .sort((a, b) => b.relevanceScore - a.relevanceScore);
    },
    async chatCompletion(params) {
      const sys = params.messages[0]?.content ?? '';
      if (sys.includes('mini podcast')) {
        return JSON.stringify({
          title: 'Kuantum Temelleri Mini Podcast',
          turns: [
            { speaker: 'Deniz', voice: 'deniz', text: 'Bugün kuantum hesaplamanın temellerini konuşuyoruz.' },
            { speaker: 'Emre', voice: 'emre', text: 'Harika, kübitlerin klasik bitlerden farkıyla başlayalım.' },
          ],
        });
      }
      if (sys.includes('sesli özet')) {
        return JSON.stringify({
          title: 'Kuantum Kısa Özet',
          segments: ['Kuantum hesaplama kübitler ve süperpozisyon üzerine kuruludur.'],
        });
      }
      return 'Kuantum hesaplama kübit temellidir [Sayfa 1] ve süperpozisyon ilkesini kullanır [Sayfa 2].';
    },
    async synthesizePcm() {
      // 0.25s of deterministic non-zero PCM audio
      return Buffer.alloc(PCM_BYTES_PER_SECOND / 4, 0x1a);
    },
  };
}

describe('Derkenar API integration', () => {
  let tmpDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'derkenar-test-'));
    db = new AppDatabase(tmpDir);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('runs the full OCR -> SVG -> Search/Rerank -> QA -> Podcast WAV -> Range playback pipeline', async () => {
    const app = createApp({ db, evren: createMockGateway() });

    // 1. Upload a PDF document (triggers mock OCR + SVG extraction + embeddings)
    const form = new FormData();
    form.append('ocrModel', 'dots-ocr');
    form.append('title', 'Kuantum Ders Notu');
    form.append('file', new Blob([Buffer.from('%PDF-1.4 fake')], { type: 'application/pdf' }), 'kuantum.pdf');

    const uploadRes = await app.request('/api/documents', { method: 'POST', body: form });
    expect(uploadRes.status).toBe(201);
    const { document } = (await uploadRes.json()) as {
      document: { id: string; diagramCount: number; pageCount: number; chunkCount: number };
    };
    expect(document.pageCount).toBe(2);
    expect(document.diagramCount).toBe(1);
    expect(document.chunkCount).toBeGreaterThanOrEqual(2);

    // 2. Semantic search + reranker
    const searchRes = await app.request('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'süperpozisyon nedir?', documentId: document.id }),
    });
    expect(searchRes.status).toBe(200);
    const { hits } = (await searchRes.json()) as {
      hits: Array<{ pageNumber: number; rerankScore: number }>;
    };
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].pageNumber).toBe(2);
    expect(hits[0].rerankScore).toBeGreaterThan(0.9);

    // 3. Grounded Q&A
    const qaRes = await app.request('/api/qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Kübit nedir?', documentId: document.id, model: 'gemma-4-31b' }),
    });
    expect(qaRes.status).toBe(200);
    const qaJson = (await qaRes.json()) as { answer: string; citations: unknown[] };
    expect(qaJson.answer).toContain('[Sayfa 1]');
    expect(qaJson.citations.length).toBeGreaterThanOrEqual(1);

    // 4. Generate 2-host Mini Podcast WAV
    const audioRes = await app.request(`/api/documents/${document.id}/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'podcast',
        length: 'short',
        chatModel: 'gemma-4-31b',
        primaryVoice: 'deniz',
        secondaryVoice: 'emre',
      }),
    });
    expect(audioRes.status).toBe(201);
    const { audio } = (await audioRes.json()) as {
      audio: { id: string; audioUrl: string; durationSec: number; transcript: Array<{ startSec: number; endSec: number }> };
    };
    expect(audio.transcript).toHaveLength(2);
    expect(audio.durationSec).toBeGreaterThan(0.5);
    expect(audio.transcript[1].startSec).toBeGreaterThan(audio.transcript[0].endSec);

    // 5. Verify HTTP Range request on generated WAV audio
    const rangeRes = await app.request(audio.audioUrl, {
      headers: { Range: 'bytes=0-43' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('content-type')).toBe('audio/wav');
    const headerBytes = Buffer.from(await rangeRes.arrayBuffer());
    expect(headerBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(headerBytes.subarray(8, 12).toString('ascii')).toBe('WAVE');

    // 6. Suffix range ("bytes=-N") returns the LAST N bytes, not the first N
    const fullRes = await app.request(audio.audioUrl);
    const full = Buffer.from(await fullRes.arrayBuffer());
    const suffixRes = await app.request(audio.audioUrl, { headers: { Range: 'bytes=-16' } });
    expect(suffixRes.status).toBe(206);
    expect(suffixRes.headers.get('content-range')).toBe(`bytes ${full.length - 16}-${full.length - 1}/${full.length}`);
    expect(Buffer.from(await suffixRes.arrayBuffer()).equals(full.subarray(full.length - 16))).toBe(true);
  });

  it('infers the OCR MIME type from the extension when the browser sends a generic type', async () => {
    const seen: string[] = [];
    const gateway = createMockGateway();
    const ocr = gateway.ocrFile.bind(gateway);
    gateway.ocrFile = async (params) => {
      seen.push(params.mimeType);
      return ocr(params);
    };
    const app = createApp({ db, evren: gateway });
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('%PDF-1.4 fake')], { type: 'application/octet-stream' }), 'ders.pdf');
    const res = await app.request('/api/documents', { method: 'POST', body: form });
    expect(res.status).toBe(201);
    expect(seen).toEqual(['application/pdf']);
  });

  it('surfaces 403 terms_not_accepted cleanly and lets users accept terms', async () => {
    const app = createApp({ db, evren: createMockGateway({ termsAccepted: false }) });

    const statusRes = await app.request('/api/status');
    const status = (await statusRes.json()) as { terms: { accepted: boolean; currentVersion: number } };
    expect(status.terms.accepted).toBe(false);

    const form = new FormData();
    form.append('file', new Blob([Buffer.from('fake-img')], { type: 'image/png' }), 'not.png');
    const blockedRes = await app.request('/api/documents', { method: 'POST', body: form });
    expect(blockedRes.status).toBe(403);
    const errBody = (await blockedRes.json()) as {
      error: { code: string; requiredTermsVersion: number };
    };
    expect(errBody.error.code).toBe('terms_not_accepted');
    expect(errBody.error.requiredTermsVersion).toBe(1);

    const acceptRes = await app.request('/api/terms/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1 }),
    });
    expect(acceptRes.status).toBe(200);
  });
});
