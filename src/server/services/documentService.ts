import crypto from 'node:crypto';
import path from 'node:path';
import type { DocumentDetail, DocumentPage, ImportEvent, OcrModel } from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import type { EvrenGateway } from '../evrenClient.js';
import { chunkPages, extractSvgDiagrams } from '../textProcessing.js';

export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown']);
const OCR_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

/** Tarayıcı türü boş ya da genel ("application/octet-stream") gönderdiyse uzantıdan çıkarır. */
function ocrMimeType(mimeType: string, ext: string): string {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType;
  return EXT_MIME[ext] ?? 'application/pdf';
}

export class DocumentValidationError extends Error {
  public readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'DocumentValidationError';
  }
}

export class DocumentService {
  constructor(
    private readonly db: AppDatabase,
    private readonly evren: EvrenGateway,
  ) {}

  async ingestDocument(params: {
    fileBuffer: Buffer;
    filename: string;
    mimeType: string;
    title?: string;
    ocrModel?: OcrModel;
    onEvent?: (e: ImportEvent) => void;
  }): Promise<DocumentDetail> {
    const emit = params.onEvent ?? (() => {});
    if (params.fileBuffer.byteLength === 0) {
      throw new DocumentValidationError('Yüklenen dosya boş.');
    }
    if (params.fileBuffer.byteLength > MAX_FILE_BYTES) {
      throw new DocumentValidationError('Dosya boyutu en fazla 25 MB olabilir.');
    }

    const ext = path.extname(params.filename).toLowerCase();
    const isText =
      TEXT_EXTENSIONS.has(ext) ||
      params.mimeType.startsWith('text/') ||
      params.mimeType === 'application/markdown';
    const isOcrSupported =
      OCR_EXTENSIONS.has(ext) ||
      params.mimeType === 'application/pdf' ||
      params.mimeType.startsWith('image/');

    if (!isText && !isOcrSupported) {
      throw new DocumentValidationError(
        'Bu dosya türü desteklenmiyor. PDF, PNG, JPEG, WebP, TXT ya da MD yükleyebilirsin.',
      );
    }

    const ocrModel: OcrModel = params.ocrModel === 'deepseek-ocr-2' ? 'deepseek-ocr-2' : 'dots-ocr';
    let pages: DocumentPage[];
    let usedModel: string;

    if (isText) {
      const text = params.fileBuffer.toString('utf8').trim();
      if (!text) {
        throw new DocumentValidationError('Metin dosyasında okunabilir içerik bulunamadı.');
      }
      pages = [{ page: 1, text }];
      usedModel = 'direct-text';
    } else {
      emit({ type: 'stage', stage: 'ocr', detail: ocrModel });
      const ocrRes = await this.evren.ocrFile({
        model: ocrModel,
        fileBuffer: params.fileBuffer,
        filename: params.filename,
        mimeType: ocrMimeType(params.mimeType, ext),
        layout: true,
      });
      pages = ocrRes.pages;
      usedModel = ocrModel;
    }

    const extracted = extractSvgDiagrams(pages);
    emit({ type: 'stage', stage: 'diagrams', done: extracted.diagrams.length, total: extracted.pages.length });
    if (!extracted.fullText.trim()) {
      throw new DocumentValidationError('Belgeden metin çıkarılamadı.');
    }

    const chunks = chunkPages(extracted.pages, 1000, 150);
    if (chunks.length === 0) {
      throw new DocumentValidationError('Belgeden indekslenebilir metin parçası oluşturulamadı.');
    }

    emit({ type: 'stage', stage: 'embed', done: 0, total: chunks.length });
    const embeddings = await this.evren.createEmbeddings(
      chunks.map((c) => c.content),
      1024,
      (done, total) => emit({ type: 'stage', stage: 'embed', done, total }),
    );
    emit({ type: 'stage', stage: 'save' });

    const docId = crypto.randomUUID();
    const firstHeading = extracted.fullText.match(/^\s*#{1,2}\s+(.+)$/m)?.[1]?.trim().slice(0, 140);
    const cleanTitle =
      params.title?.trim() ||
      firstHeading ||
      path.basename(params.filename, ext).replace(/[-_]+/g, ' ').trim() ||
      params.filename;

    return this.db.createDocument({
      id: docId,
      title: cleanTitle,
      filename: params.filename,
      mimeType: params.mimeType || 'application/octet-stream',
      ocrModel: usedModel,
      pageCount: extracted.pages.length,
      rawText: extracted.fullText,
      pages: extracted.pages,
      diagrams: extracted.diagrams.map((d) => ({
        id: crypto.randomUUID(),
        pageNumber: d.pageNumber,
        title: d.title,
        svgContent: d.svgContent,
      })),
      chunks: chunks.map((c, idx) => ({
        id: crypto.randomUUID(),
        chunkIndex: c.chunkIndex,
        pageNumber: c.pageNumber,
        content: c.content,
        embedding: embeddings[idx] ?? [],
      })),
    });
  }
}
