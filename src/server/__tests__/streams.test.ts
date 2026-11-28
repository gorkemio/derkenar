import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blocksForPassage, parseBlocks } from '../../shared/blocks.js';
import { createApp } from '../app.js';
import { AppDatabase } from '../db.js';
import type { EvrenGateway } from '../evrenClient.js';
import { PCM_BYTES_PER_SECOND } from '../wavBuilder.js';

/** Sahte EVREN geçidi. `stream: true` verilirse akışlı yanıt da sunar. */
function mockGateway(options: { stream?: boolean } = {}): EvrenGateway {
  const gw: EvrenGateway = {
    isConfigured: true,
    baseUrl: 'https://example.invalid/v1',
    getLastDailyRemainingTokens: () => 1_000_000,
    async getTermsStatus() {
      return { currentVersion: 1, isMaterial: true, docPath: 'x', accepted: true };
    },
    async acceptTerms(version) {
      return { acceptedVersion: version, acceptedAt: new Date().toISOString() };
    },
    async getQuota() {
      return null;
    },
    async ocrFile() {
      return {
        text: '',
        pages: [
          { page: 1, text: '# Kuantum\n\nKuantum hesaplama kübit temellidir.\n\nKübitler aynı anda iki durumda olabilir.' },
          { page: 2, text: 'Süperpozisyon ve dolanıklık temel ilkelerdir.' },
        ],
      };
    },
    async createEmbeddings(inputs, _dims, onBatch) {
      onBatch?.(inputs.length, inputs.length);
      return inputs.map((t) => {
        const l = t.toLowerCase();
        return [l.includes('kübit') ? 0.95 : 0.1, l.includes('süperpozisyon') ? 0.9 : 0.15, 0.2];
      });
    },
    async rerank(query, documents) {
      const q = query.toLowerCase().split(' ')[0] ?? '';
      return documents
        .map((d, index) => ({ index, relevanceScore: d.toLowerCase().includes(q) ? 0.9 : 0.3 }))
        .sort((a, b) => b.relevanceScore - a.relevanceScore);
    },
    async chatCompletion(params) {
      const sys = params.messages[0]?.content ?? '';
      if (sys.includes('mini podcast')) {
        return JSON.stringify({
          title: 'Kuantum sohbeti',
          turns: [
            { speaker: 'Deniz', voice: 'deniz', text: 'Bugün kübitleri konuşuyoruz.' },
            { speaker: 'Emre', voice: 'emre', text: 'Süperpozisyonla başlayalım.' },
          ],
        });
      }
      return 'Kübit, kuantum bilgisinin temel birimidir [1].';
    },
    async synthesizePcm() {
      return Buffer.alloc(PCM_BYTES_PER_SECOND / 4, 0x1a);
    },
  };
  if (options.stream) {
    gw.chatCompletionStream = async function* () {
      yield 'Kübit, ';
      yield 'kuantum bilgisinin ';
      yield 'temel birimidir [1].';
    };
  }
  return gw;
}

/** SSE yanıtını olay listesine çevirir. */
async function readEvents(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => JSON.parse(l.slice(5).trim()) as Record<string, unknown>);
}

async function upload(app: ReturnType<typeof createApp>) {
  const form = new FormData();
  form.append('title', 'Kuantum');
  form.append('file', new Blob([Buffer.from('%PDF-1.4')], { type: 'application/pdf' }), 'k.pdf');
  const res = await app.request('/api/documents/stream', { method: 'POST', body: form });
  return readEvents(res);
}

describe('paragraf eşlemesi', () => {
  it('parçanın denk geldiği blokları bulur', () => {
    const page = '# Başlık\n\nBirinci paragraf kübitler hakkında uzun bir açıklama içerir.\n\n- madde bir\n- madde iki\n\nÜçüncü paragraf.';
    expect(parseBlocks(page).map((b) => b.kind)).toEqual(['h1', 'p', 'ul', 'p']);
    expect(blocksForPassage(page, 'Birinci paragraf kübitler hakkında uzun bir açıklama içerir.')).toEqual([1]);
    expect(blocksForPassage(page, 'madde bir madde iki\n\nÜçüncü paragraf.')).toEqual([2, 3]);
    expect(blocksForPassage(page, '')).toEqual([]);
  });
});

describe('akışlar ve kenar notları', () => {
  let tmpDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'derkenar-stream-'));
    db = new AppDatabase(tmpDir);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('belge ekleme gerçek aşamaları sırayla bildirir', async () => {
    const app = createApp({ db, evren: mockGateway() });
    const events = await upload(app);
    const stages = events.filter((e) => e.type === 'stage').map((e) => e.stage);
    expect(stages[0]).toBe('upload');
    expect(stages).toContain('ocr');
    expect(stages).toContain('diagrams');
    expect(stages).toContain('embed');
    expect(stages.at(-1)).toBe('save');
    const done = events.at(-1)!;
    expect(done.type).toBe('done');
    expect((done.document as { pageCount: number }).pageCount).toBe(2);
  });

  it('soru akışı: arama → sıralama → kaynaklar → yazma → not', async () => {
    const app = createApp({ db, evren: mockGateway({ stream: true }) });
    const doc = (await upload(app)).at(-1)!.document as { id: string };

    const res = await app.request('/api/qa/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'kübit nedir', documentId: doc.id }),
    });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const events = await readEvents(res);
    const types = events.map((e) => (e.type === 'stage' ? `stage:${e.stage}` : e.type));
    expect(types.slice(0, 4)).toEqual(['stage:search', 'stage:rerank', 'sources', 'stage:write']);
    expect(types.filter((t) => t === 'delta')).toHaveLength(3);
    expect(types.at(-1)).toBe('done');

    const sources = events.find((e) => e.type === 'sources')!.citations as Array<{ pageNumber: number; blocks: number[] }>;
    expect(sources[0].pageNumber).toBe(1);
    expect(sources[0].blocks.length).toBeGreaterThan(0);

    const note = events.at(-1)!.note as { body: string; kind: string; question: string };
    expect(note.kind).toBe('answer');
    expect(note.question).toBe('kübit nedir');
    expect(note.body).toBe('Kübit, kuantum bilgisinin temel birimidir [1].');

    const list = (await (await app.request(`/api/documents/${doc.id}/notes`)).json()) as { notes: unknown[] };
    expect(list.notes).toHaveLength(1);
  });

  it('akış desteklemeyen geçitte yanıt tek parça gelir; açıklama pasajı saklar', async () => {
    const app = createApp({ db, evren: mockGateway() });
    const doc = (await upload(app)).at(-1)!.document as { id: string };
    const res = await app.request('/api/qa/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'explain',
        quote: 'Kübitler aynı anda iki durumda olabilir.',
        anchor: { page: 1, block: 2 },
        documentId: doc.id,
      }),
    });
    const events = await readEvents(res);
    expect(events.filter((e) => e.type === 'delta')).toHaveLength(1);
    const note = events.at(-1)!.note as { kind: string; quote: string; anchor: { page: number; block: number } };
    expect(note.kind).toBe('explain');
    expect(note.quote).toBe('Kübitler aynı anda iki durumda olabilir.');
    expect(note.anchor).toEqual({ page: 1, block: 2 });
  });

  it('kişisel notlar eklenir, düzenlenir, silinir; belge özetinde sayılır', async () => {
    const app = createApp({ db, evren: mockGateway() });
    const doc = (await upload(app)).at(-1)!.document as { id: string };
    const json = { 'Content-Type': 'application/json' };

    const empty = await app.request(`/api/documents/${doc.id}/notes`, { method: 'POST', headers: json, body: JSON.stringify({ body: '' }) });
    expect(empty.status).toBe(400);

    const created = await app.request(`/api/documents/${doc.id}/notes`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ body: 'Sınavda çıkar', anchor: { page: 1, block: 1 } }),
    });
    expect(created.status).toBe(201);
    const { note } = (await created.json()) as { note: { id: string; kind: string } };
    expect(note.kind).toBe('note');

    const patched = await app.request(`/api/notes/${note.id}`, { method: 'PATCH', headers: json, body: JSON.stringify({ body: 'Kesin çıkar' }) });
    expect(((await patched.json()) as { note: { body: string } }).note.body).toBe('Kesin çıkar');

    const summary = (await (await app.request('/api/documents')).json()) as { documents: Array<{ noteCount: number }> };
    expect(summary.documents[0].noteCount).toBe(1);

    expect((await app.request(`/api/notes/${note.id}`, { method: 'DELETE' })).status).toBe(200);
    expect((await app.request(`/api/notes/${note.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('bölüm üretimi senaryo, seslendirme ve birleştirme aşamalarını bildirir', async () => {
    const app = createApp({ db, evren: mockGateway() });
    const doc = (await upload(app)).at(-1)!.document as { id: string };
    const res = await app.request(`/api/documents/${doc.id}/audio/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'podcast', length: 'short', primaryVoice: 'deniz', secondaryVoice: 'emre' }),
    });
    const events = await readEvents(res);
    const types = events.map((e) => (e.type === 'stage' ? `stage:${e.stage}` : e.type));
    expect(types[0]).toBe('stage:script');
    expect(types[1]).toBe('script');
    expect(types.filter((t) => t === 'stage:voice')).toHaveLength(2);
    expect(types.at(-2)).toBe('stage:mix');
    expect(types.at(-1)).toBe('done');
    expect((events[1].lines as unknown[]).length).toBe(2);
  });

  it('ses örneği üretilir ve önbelleğe alınır', async () => {
    let calls = 0;
    const gw = mockGateway();
    const orig = gw.synthesizePcm.bind(gw);
    gw.synthesizePcm = async (p) => {
      calls++;
      return orig(p);
    };
    const app = createApp({ db, evren: gw });
    const a = await app.request('/api/voices/deniz/sample');
    expect(a.status).toBe(200);
    expect(a.headers.get('content-type')).toBe('audio/wav');
    await app.request('/api/voices/deniz/sample');
    expect(calls).toBe(1);
    expect((await app.request('/api/voices/yok/sample')).status).toBe(404);
  });
});
