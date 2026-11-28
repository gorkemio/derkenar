import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { streamSSE, type SSEStreamingApi } from 'hono/streaming';
import { z } from 'zod';
import { tr } from 'zod/locales';
import { VOICE_OPTIONS, type ApiStatus, type OcrModel, type VoiceId } from '../shared/types.js';
import type { AppDatabase } from './db.js';
import { EvrenApiError, type EvrenGateway } from './evrenClient.js';
import { AudioService } from './services/audioService.js';
import { localOriginGuard } from './security.js';
import { DocumentService, DocumentValidationError, MAX_FILE_BYTES } from './services/documentService.js';
import { SearchService } from './services/searchService.js';
import { buildWavFromSegments } from './wavBuilder.js';

// Zod's own validation messages in Turkish (custom messages on schemas still take precedence).
z.config(tr());

const SearchSchema = z.object({
  query: z.string().min(1, 'Arama sorgusu boş olamaz.'),
  documentId: z.string().optional(),
  topK: z.number().int().min(1).max(15).optional(),
});

const QaSchema = z.object({
  query: z.string().min(1, 'Soru boş olamaz.'),
  documentId: z.string().optional(),
  model: z.enum(['gemma-4-31b', 'glm-5.3']).optional(),
});

const AudioGenerateSchema = z.object({
  mode: z.enum(['summary', 'podcast']),
  length: z.enum(['short', 'medium']).default('short'),
  chatModel: z.enum(['gemma-4-31b', 'glm-5.3']).default('gemma-4-31b'),
  primaryVoice: z.enum(['deniz', 'ece', 'emre', 'kaan']).default('deniz'),
  secondaryVoice: z.enum(['deniz', 'ece', 'emre', 'kaan']).optional(),
  speed: z.number().min(0.75).max(1.5).optional(),
});

const AskSchema = z
  .object({
    query: z.string().max(4000).default(''),
    kind: z.enum(['answer', 'explain']).default('answer'),
    documentId: z.string().optional(),
    model: z.enum(['gemma-4-31b', 'glm-5.3']).optional(),
    quote: z.string().max(4000).optional(),
    anchor: z.object({ page: z.number().int().min(1), block: z.number().int().min(0) }).optional(),
  })
  .refine((v) => v.query.trim().length > 0 || (v.kind === 'explain' && (v.quote ?? '').trim().length > 0), {
    message: 'Soru boş olamaz.',
  });

const NoteCreateSchema = z.object({
  body: z.string().min(1, 'Not boş olamaz.').max(8000),
  quote: z.string().max(4000).optional(),
  anchor: z.object({ page: z.number().int().min(1), block: z.number().int().min(0) }).optional(),
});

const NotePatchSchema = z.object({
  body: z.string().min(1, 'Not boş olamaz.').max(8000),
});

const VOICE_SAMPLE_TEXT: Record<VoiceId, string> = {
  deniz: 'Merhaba, ben Deniz. Notlarındaki en önemli fikirleri senin için sakin ve akıcı bir dille anlatırım.',
  ece: 'Selam, ben Ece! Konuyu canlı ve net tutarım; uzun bir ders bile kısa bir sohbet gibi geçer.',
  emre: 'Merhaba, ben Emre. Kavramları adım adım açar, örneklerle pekiştiririm.',
  kaan: 'Merhaba, ben Kaan. Derin ve sakin bir tonla, konunun özüne inerim.',
};

/** Hata nesnesini akış olayına çevirir (istemci aynı hata metinlerini görür). */
function errorEvent(err: unknown): { type: 'error'; code: string; message: string; requiredTermsVersion?: number } {
  if (err instanceof EvrenApiError) {
    return { type: 'error', code: err.code, message: err.message, requiredTermsVersion: err.requiredTermsVersion };
  }
  if (err instanceof DocumentValidationError) return { type: 'error', code: 'validation_error', message: err.message };
  if (err instanceof z.ZodError) return { type: 'error', code: 'validation_error', message: err.issues.map((i) => i.message).join(' ') };
  if (err instanceof Error && err.name === 'AbortError') return { type: 'error', code: 'aborted', message: 'İstek durduruldu.' };
  console.error('[Derkenar API Error]', err);
  return { type: 'error', code: 'internal_error', message: err instanceof Error ? err.message : 'Beklenmeyen bir sunucu hatası oluştu.' };
}

async function send(stream: SSEStreamingApi, e: { type: string; [key: string]: unknown }) {
  if (stream.aborted || stream.closed) return;
  await stream.writeSSE({ event: e.type, data: JSON.stringify(e) });
}

const STATIC_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const TermsAcceptSchema = z.object({
  version: z.number().int().positive(),
});

/** Yükleme dışındaki JSON istekleri için üst sınır. */
const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 MB
/** Çok parçalı form başlıkları için dosya sınırının üstüne bırakılan pay. */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

function tooLarge(message: string) {
  return () =>
    new Response(JSON.stringify({ error: { code: 'payload_too_large', message } }), {
      status: 413,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
}

export function createApp(deps: { db: AppDatabase; evren: EvrenGateway; allowedHosts?: readonly string[] }): Hono {
  const { db, evren } = deps;
  const documentService = new DocumentService(db, evren);
  const searchService = new SearchService(db, evren);
  const audioService = new AudioService(db, evren);

  const app = new Hono();

  // Başka sitelerden gelen istekleri (CSRF) ve DNS rebinding'i engeller.
  app.use('*', localOriginGuard({ allowedHosts: deps.allowedHosts }));
  // Çerçeveye alınmayı (clickjacking) ve MIME koklamayı engeller. HSTS yerel http için anlamsız.
  app.use('*', secureHeaders({ xFrameOptions: 'DENY', strictTransportSecurity: false }));

  // Gövde, belleğe tamamen okunmadan önce sınırlanır.
  const uploadLimit = bodyLimit({
    maxSize: MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES,
    onError: tooLarge('Dosya boyutu en fazla 25 MB olabilir.'),
  });
  const jsonLimit = bodyLimit({ maxSize: MAX_JSON_BODY_BYTES, onError: tooLarge('İstek gövdesi çok büyük.') });
  app.use('/api/*', (c, next) =>
    c.req.path === '/api/documents' || c.req.path === '/api/documents/stream' ? uploadLimit(c, next) : jsonLimit(c, next),
  );

  app.onError((err, c) => {
    if (err instanceof DocumentValidationError) {
      return c.json({ error: { code: 'validation_error', message: err.message } }, 400);
    }
    if (err instanceof z.ZodError) {
      return c.json(
        {
          error: {
            code: 'validation_error',
            message: err.issues.map((i) => i.message).join(' '),
          },
        },
        400,
      );
    }
    if (err instanceof EvrenApiError) {
      const status = (err.status >= 400 && err.status < 600 ? err.status : 502) as 400;
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            requiredTermsVersion: err.requiredTermsVersion,
            requestId: err.requestId,
          },
        },
        status,
      );
    }
    console.error('[Derkenar API Error]', err);
    return c.json(
      {
        error: {
          code: 'internal_error',
          message: err instanceof Error ? err.message : 'Beklenmeyen bir sunucu hatası oluştu.',
        },
      },
      500,
    );
  });

  app.get('/api/status', async (c) => {
    const status: ApiStatus = {
      configured: evren.isConfigured,
      baseUrl: evren.baseUrl,
      terms: null,
      termsError: null,
      dailyRemainingTokens: evren.getLastDailyRemainingTokens(),
      quotaRaw: null,
    };

    if (evren.isConfigured) {
      try {
        status.terms = await evren.getTermsStatus();
      } catch (err) {
        status.termsError = err instanceof Error ? err.message : 'Terms durumu alınamadı.';
      }
      try {
        status.quotaRaw = await evren.getQuota();
        status.dailyRemainingTokens = evren.getLastDailyRemainingTokens();
      } catch {
        // Quota endpoint is best-effort; header updates automatically after inference
      }
    }

    return c.json(status);
  });

  app.post('/api/terms/accept', async (c) => {
    const body = TermsAcceptSchema.parse(await c.req.json());
    const result = await evren.acceptTerms(body.version);
    return c.json(result);
  });

  app.get('/api/documents', (c) => {
    return c.json({ documents: db.listDocuments() });
  });

  app.post('/api/documents', async (c) => {
    const formData = await c.req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new DocumentValidationError('Bir dosya seç.');
    }

    const titleField = formData.get('title');
    const ocrModelField = formData.get('ocrModel');
    const ocrModel: OcrModel =
      ocrModelField === 'deepseek-ocr-2' ? 'deepseek-ocr-2' : 'dots-ocr';

    const arrayBuf = await file.arrayBuffer();
    const doc = await documentService.ingestDocument({
      fileBuffer: Buffer.from(arrayBuf),
      filename: file.name || 'belge',
      mimeType: file.type || 'application/octet-stream',
      title: typeof titleField === 'string' ? titleField : undefined,
      ocrModel,
    });

    return c.json({ document: doc }, 201);
  });

  app.get('/api/documents/:id', (c) => {
    const doc = db.getDocument(c.req.param('id'));
    if (!doc) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    return c.json({ document: doc });
  });

  app.delete('/api/documents/:id', (c) => {
    const deleted = db.deleteDocument(c.req.param('id'));
    if (!deleted) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    return c.json({ ok: true });
  });

  app.post('/api/search', async (c) => {
    const body = SearchSchema.parse(await c.req.json());
    const hits = await searchService.search(body);
    return c.json({ hits });
  });

  app.post('/api/qa', async (c) => {
    const body = QaSchema.parse(await c.req.json());
    const result = await searchService.answerQuestion(body);
    return c.json(result);
  });

  app.get('/api/documents/:id/audio', (c) => {
    const docId = c.req.param('id');
    const doc = db.getDocument(docId);
    if (!doc) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    return c.json({ items: db.listAudioArtifacts(docId) });
  });

  app.post('/api/documents/:id/audio', async (c) => {
    const docId = c.req.param('id');
    const doc = db.getDocument(docId);
    if (!doc) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    const body = AudioGenerateSchema.parse(await c.req.json());
    const artifact = await audioService.generateAudio({
      documentId: docId,
      ...body,
    });
    return c.json({ audio: artifact }, 201);
  });

  app.delete('/api/audio/:audioId', (c) => {
    const deleted = db.deleteAudioArtifact(c.req.param('audioId'));
    if (!deleted) {
      return c.json({ error: { code: 'not_found', message: 'Ses kaydı bulunamadı.' } }, 404);
    }
    return c.json({ ok: true });
  });


  /* ---------------- Akışlar (SSE) ---------------- */

  app.post('/api/qa/stream', async (c) => {
    const body = AskSchema.parse(await c.req.json());
    if (body.documentId && !db.getDocument(body.documentId)) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    return streamSSE(c, async (stream) => {
      const ac = new AbortController();
      stream.onAbort(() => ac.abort());
      try {
        await searchService.ask({
          query: body.query,
          kind: body.kind,
          documentId: body.documentId,
          model: body.model,
          quote: body.quote,
          anchor: body.anchor,
          signal: ac.signal,
          onEvent: (e) => send(stream, e),
        });
      } catch (err) {
        if (!ac.signal.aborted) await send(stream, errorEvent(err));
      }
    });
  });

  app.post('/api/documents/stream', async (c) => {
    const formData = await c.req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new DocumentValidationError('Bir dosya seç.');
    }
    const titleField = formData.get('title');
    const ocrModel: OcrModel = formData.get('ocrModel') === 'deepseek-ocr-2' ? 'deepseek-ocr-2' : 'dots-ocr';
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    return streamSSE(c, async (stream) => {
      try {
        await send(stream, { type: 'stage', stage: 'upload' } as const);
        const document = await documentService.ingestDocument({
          fileBuffer,
          filename: file.name || 'belge',
          mimeType: file.type || 'application/octet-stream',
          title: typeof titleField === 'string' ? titleField : undefined,
          ocrModel,
          onEvent: (e) => void send(stream, e),
        });
        await send(stream, { type: 'done', document });
      } catch (err) {
        await send(stream, errorEvent(err));
      }
    });
  });

  app.post('/api/documents/:id/audio/stream', async (c) => {
    const id = c.req.param('id');
    if (!db.getDocument(id)) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    const body = AudioGenerateSchema.parse(await c.req.json());
    return streamSSE(c, async (stream) => {
      // İstemci vazgeçerse (bağlantıyı kapatırsa) üretim durur; yarım bölüm kaydedilmez.
      const ac = new AbortController();
      stream.onAbort(() => ac.abort());
      try {
        const audio = await audioService.generateAudio({
          documentId: id,
          ...body,
          signal: ac.signal,
          onEvent: (e) => void send(stream, e),
        });
        await send(stream, { type: 'done', audio });
      } catch (err) {
        if (!ac.signal.aborted) await send(stream, errorEvent(err));
      }
    });
  });

  /* ---------------- Kenar notları ---------------- */

  app.get('/api/documents/:id/notes', (c) => {
    const id = c.req.param('id');
    if (!db.getDocument(id)) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    return c.json({ notes: db.listNotes(id) });
  });

  app.post('/api/documents/:id/notes', async (c) => {
    const id = c.req.param('id');
    if (!db.getDocument(id)) {
      return c.json({ error: { code: 'not_found', message: 'Belge bulunamadı.' } }, 404);
    }
    const body = NoteCreateSchema.parse(await c.req.json());
    const note = db.createNote({
      id: crypto.randomUUID(),
      documentId: id,
      kind: 'note',
      body: body.body.trim(),
      quote: body.quote?.trim() || null,
      anchor: body.anchor ?? null,
    });
    return c.json({ note }, 201);
  });

  /** Rafa (bütün belgelere) sorulan sorular */
  app.get('/api/notes', (c) => c.json({ notes: db.listNotes(null) }));

  app.patch('/api/notes/:id', async (c) => {
    const body = NotePatchSchema.parse(await c.req.json());
    const note = db.updateNote(c.req.param('id'), { body: body.body.trim() });
    if (!note) return c.json({ error: { code: 'not_found', message: 'Not bulunamadı.' } }, 404);
    return c.json({ note });
  });

  app.delete('/api/notes/:id', (c) => {
    if (!db.deleteNote(c.req.param('id'))) {
      return c.json({ error: { code: 'not_found', message: 'Not bulunamadı.' } }, 404);
    }
    return c.json({ ok: true });
  });

  /* ---------------- Ses örnekleri ---------------- */

  const samplePromises = new Map<VoiceId, Promise<Buffer>>();
  app.get('/api/voices/:voice/sample', async (c) => {
    const voice = c.req.param('voice') as VoiceId;
    if (!VOICE_OPTIONS.some((v) => v.id === voice)) {
      return c.json({ error: { code: 'not_found', message: 'Ses bulunamadı.' } }, 404);
    }
    const dir = path.join(db.audioDir, 'samples');
    const file = path.join(dir, `${voice}.wav`);
    let wav: Buffer;
    if (fs.existsSync(file)) {
      wav = fs.readFileSync(file);
    } else {
      let pending = samplePromises.get(voice);
      if (!pending) {
        pending = (async () => {
          const pcm = await evren.synthesizePcm({ input: VOICE_SAMPLE_TEXT[voice], voice });
          const built = buildWavFromSegments([{ speaker: voice, voice, text: VOICE_SAMPLE_TEXT[voice], pcm }], 0);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(file, built.wavBuffer);
          return built.wavBuffer;
        })();
        samplePromises.set(voice, pending);
        pending.catch(() => samplePromises.delete(voice));
      }
      wav = await pending;
    }
    return new Response(new Uint8Array(wav), {
      headers: { 'Content-Type': 'audio/wav', 'Content-Length': String(wav.length), 'Cache-Control': 'private, max-age=86400' },
    });
  });

  app.get('/media/audio/:filename', (c) => {
    const safeName = path.basename(c.req.param('filename'));
    if (!safeName.endsWith('.wav')) {
      return c.json({ error: { code: 'bad_request', message: 'Geçersiz ses dosyası.' } }, 400);
    }
    const filePath = path.join(db.audioDir, safeName);
    if (!fs.existsSync(filePath)) {
      return c.json({ error: { code: 'not_found', message: 'Ses dosyası bulunamadı.' } }, 404);
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const rangeHeader = c.req.header('range');

    if (rangeHeader) {
      const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
      if (match && (match[1] || match[2])) {
        let start: number;
        let end: number;
        if (!match[1]) {
          // Sonek aralığı: "bytes=-500" son 500 bayt demektir
          const suffix = Number.parseInt(match[2], 10);
          start = Math.max(0, total - suffix);
          end = total - 1;
          if (suffix === 0) start = total;
        } else {
          start = Number.parseInt(match[1], 10);
          end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
        }
        if (start >= total || end < start) {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          });
        }
        const chunkLength = end - start + 1;
        const fd = fs.openSync(filePath, 'r');
        try {
          const buf = Buffer.alloc(chunkLength);
          fs.readSync(fd, buf, 0, chunkLength, start);
          return new Response(buf, {
            status: 206,
            headers: {
              'Content-Type': 'audio/wav',
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkLength),
              'Cache-Control': 'private, max-age=3600',
            },
          });
        } finally {
          fs.closeSync(fd);
        }
      }
    }

    const full = fs.readFileSync(filePath);
    return new Response(full, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(total),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  });

  // Serve production client assets if built
  const distClientDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(distClientDir)) {
    app.get('*', (c) => {
      const reqPath = c.req.path === '/' ? '/index.html' : c.req.path;
      const candidate = path.resolve(distClientDir, `.${reqPath}`);
      if (candidate.startsWith(distClientDir + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const mime = STATIC_MIME[path.extname(candidate).toLowerCase()] ?? 'application/octet-stream';
        return new Response(fs.readFileSync(candidate), {
          headers: { 'Content-Type': mime },
        });
      }
      const indexHtml = path.join(distClientDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        return new Response(fs.readFileSync(indexHtml), {
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      return c.notFound();
    });
  }

  return app;
}
