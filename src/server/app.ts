import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { z } from 'zod';
import { tr } from 'zod/locales';
import type { ApiStatus, OcrModel } from '../shared/types.js';
import type { AppDatabase } from './db.js';
import { EvrenApiError, type EvrenGateway } from './evrenClient.js';
import { AudioService } from './services/audioService.js';
import { DocumentService, DocumentValidationError } from './services/documentService.js';
import { SearchService } from './services/searchService.js';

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

const TermsAcceptSchema = z.object({
  version: z.number().int().positive(),
});

export function createApp(deps: { db: AppDatabase; evren: EvrenGateway }): Hono {
  const { db, evren } = deps;
  const documentService = new DocumentService(db, evren);
  const searchService = new SearchService(db, evren);
  const audioService = new AudioService(db, evren);

  const app = new Hono();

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
      throw new DocumentValidationError('Lütfen bir dosya seçin (field: file).');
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
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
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
      if (candidate.startsWith(distClientDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        const mime =
          ext === '.html'
            ? 'text/html; charset=utf-8'
            : ext === '.js'
              ? 'application/javascript; charset=utf-8'
              : ext === '.css'
                ? 'text/css; charset=utf-8'
                : ext === '.svg'
                  ? 'image/svg+xml'
                  : 'application/octet-stream';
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
