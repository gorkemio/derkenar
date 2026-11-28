import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AudioArtifact,
  AudioMode,
  ChatModel,
  DiagramItem,
  DocumentDetail,
  DocumentPage,
  DocumentSummary,
  Note,
  NoteAnchor,
  NoteKind,
  PodcastLine,
  SearchHit,
  VoiceId,
} from '../shared/types.js';
import { bufferToFloat32, float32ToBuffer } from './vectorMath.js';

export interface StoredChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  pageNumber: number;
  content: string;
  embedding: Float32Array;
}

export interface CreateDocumentRecord {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  ocrModel: string;
  pageCount: number;
  rawText: string;
  pages: DocumentPage[];
  diagrams: Array<{
    id: string;
    pageNumber: number;
    title: string;
    svgContent: string;
  }>;
  chunks: Array<{
    id: string;
    chunkIndex: number;
    pageNumber: number;
    content: string;
    embedding: number[];
  }>;
}

export interface CreateAudioRecord {
  id: string;
  documentId: string;
  mode: AudioMode;
  title: string;
  chatModel: ChatModel;
  voices: VoiceId[];
  durationSec: number;
  audioFilename: string;
  transcript: PodcastLine[];
}

export class AppDatabase {
  private readonly db: DatabaseSync;
  public readonly audioDir: string;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.audioDir = path.join(dataDir, 'audio');
    fs.mkdirSync(this.audioDir, { recursive: true });

    // Keep using a database created under the project's former name, if present.
    const legacyPath = path.join(dataDir, 'evren-not.db');
    const preferredPath = path.join(dataDir, 'derkenar.db');
    const dbPath = !fs.existsSync(preferredPath) && fs.existsSync(legacyPath) ? legacyPath : preferredPath;
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        ocr_model TEXT NOT NULL,
        page_count INTEGER NOT NULL,
        raw_text TEXT NOT NULL,
        pages_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS diagrams (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        page_number INTEGER NOT NULL,
        title TEXT NOT NULL,
        svg_content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chunks (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        page_number INTEGER NOT NULL,
        content TEXT NOT NULL,
        embedding BLOB NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audio_artifacts (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        mode TEXT NOT NULL,
        title TEXT NOT NULL,
        chat_model TEXT NOT NULL,
        voices_json TEXT NOT NULL,
        duration_sec REAL NOT NULL,
        audio_filename TEXT NOT NULL,
        transcript_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        question TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        model TEXT,
        quote TEXT,
        anchor_json TEXT,
        citations_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notes_doc ON notes(document_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id);
      CREATE INDEX IF NOT EXISTS idx_diagrams_doc ON diagrams(document_id);
      CREATE INDEX IF NOT EXISTS idx_audio_doc ON audio_artifacts(document_id);
    `);
  }

  close(): void {
    this.db.close();
  }

  createDocument(record: CreateDocumentRecord): DocumentDetail {
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `INSERT INTO documents (id, title, filename, mime_type, ocr_model, page_count, raw_text, pages_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          record.id,
          record.title,
          record.filename,
          record.mimeType,
          record.ocrModel,
          record.pageCount,
          record.rawText,
          JSON.stringify(record.pages),
          now,
        );

      const insertDiagram = this.db.prepare(
        `INSERT INTO diagrams (id, document_id, page_number, title, svg_content, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      for (const d of record.diagrams) {
        insertDiagram.run(d.id, record.id, d.pageNumber, d.title, d.svgContent, now);
      }

      const insertChunk = this.db.prepare(
        `INSERT INTO chunks (id, document_id, chunk_index, page_number, content, embedding)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      for (const c of record.chunks) {
        insertChunk.run(
          c.id,
          record.id,
          c.chunkIndex,
          c.pageNumber,
          c.content,
          float32ToBuffer(c.embedding),
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const detail = this.getDocument(record.id);
    if (!detail) throw new Error('Belge kaydedildikten sonra okunamadı.');
    return detail;
  }

  listDocuments(): DocumentSummary[] {
    const rows = this.db
      .prepare(
        `SELECT
           d.id, d.title, d.filename, d.mime_type, d.ocr_model, d.page_count, d.created_at,
           (SELECT COUNT(*) FROM chunks c WHERE c.document_id = d.id) AS chunk_count,
           (SELECT COUNT(*) FROM diagrams g WHERE g.document_id = d.id) AS diagram_count,
           (SELECT COUNT(*) FROM audio_artifacts a WHERE a.document_id = d.id) AS audio_count,
           (SELECT COUNT(*) FROM notes n WHERE n.document_id = d.id) AS note_count
         FROM documents d
         ORDER BY d.created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      filename: String(r.filename),
      mimeType: String(r.mime_type),
      ocrModel: String(r.ocr_model),
      pageCount: Number(r.page_count),
      chunkCount: Number(r.chunk_count),
      diagramCount: Number(r.diagram_count),
      audioCount: Number(r.audio_count),
      noteCount: Number(r.note_count),
      createdAt: String(r.created_at),
    }));
  }

  getDocument(id: string): DocumentDetail | null {
    const row = this.db
      .prepare(
        `SELECT
           d.*,
           (SELECT COUNT(*) FROM chunks c WHERE c.document_id = d.id) AS chunk_count,
           (SELECT COUNT(*) FROM diagrams g WHERE g.document_id = d.id) AS diagram_count,
           (SELECT COUNT(*) FROM audio_artifacts a WHERE a.document_id = d.id) AS audio_count,
           (SELECT COUNT(*) FROM notes n WHERE n.document_id = d.id) AS note_count
         FROM documents d
         WHERE d.id = ?`,
      )
      .get(id) as Record<string, unknown> | undefined;

    if (!row) return null;

    const diagramRows = this.db
      .prepare(
        `SELECT id, document_id, page_number, title, svg_content, created_at
         FROM diagrams
         WHERE document_id = ?
         ORDER BY page_number ASC, id ASC`,
      )
      .all(id) as Array<Record<string, unknown>>;

    const diagrams: DiagramItem[] = diagramRows.map((d) => ({
      id: String(d.id),
      documentId: String(d.document_id),
      pageNumber: Number(d.page_number),
      title: String(d.title),
      svgContent: String(d.svg_content),
      createdAt: String(d.created_at),
    }));

    return {
      id: String(row.id),
      title: String(row.title),
      filename: String(row.filename),
      mimeType: String(row.mime_type),
      ocrModel: String(row.ocr_model),
      pageCount: Number(row.page_count),
      chunkCount: Number(row.chunk_count),
      diagramCount: Number(row.diagram_count),
      audioCount: Number(row.audio_count),
      noteCount: Number(row.note_count),
      createdAt: String(row.created_at),
      rawText: String(row.raw_text),
      pages: JSON.parse(String(row.pages_json)) as DocumentPage[],
      diagrams,
    };
  }

  deleteDocument(id: string): boolean {
    const audioFiles = this.db
      .prepare('SELECT audio_filename FROM audio_artifacts WHERE document_id = ?')
      .all(id) as Array<{ audio_filename: string }>;

    const result = this.db.prepare('DELETE FROM documents WHERE id = ?').run(id);
    if (result.changes > 0) {
      for (const a of audioFiles) {
        const fullPath = path.join(this.audioDir, path.basename(a.audio_filename));
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }
      return true;
    }
    return false;
  }

  getChunks(documentId?: string): StoredChunk[] {
    const sql = documentId
      ? `SELECT c.id, c.document_id, d.title AS document_title, c.chunk_index, c.page_number, c.content, c.embedding
         FROM chunks c
         JOIN documents d ON d.id = c.document_id
         WHERE c.document_id = ?
         ORDER BY c.chunk_index ASC`
      : `SELECT c.id, c.document_id, d.title AS document_title, c.chunk_index, c.page_number, c.content, c.embedding
         FROM chunks c
         JOIN documents d ON d.id = c.document_id`;

    const rows = (documentId ? this.db.prepare(sql).all(documentId) : this.db.prepare(sql).all()) as Array<
      Record<string, unknown>
    >;

    return rows.map((r) => ({
      id: String(r.id),
      documentId: String(r.document_id),
      documentTitle: String(r.document_title),
      chunkIndex: Number(r.chunk_index),
      pageNumber: Number(r.page_number),
      content: String(r.content),
      embedding: bufferToFloat32(r.embedding as Uint8Array),
    }));
  }

  createAudioArtifact(record: CreateAudioRecord): AudioArtifact {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO audio_artifacts
         (id, document_id, mode, title, chat_model, voices_json, duration_sec, audio_filename, transcript_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.documentId,
        record.mode,
        record.title,
        record.chatModel,
        JSON.stringify(record.voices),
        record.durationSec,
        record.audioFilename,
        JSON.stringify(record.transcript),
        now,
      );

    return {
      id: record.id,
      documentId: record.documentId,
      mode: record.mode,
      title: record.title,
      chatModel: record.chatModel,
      voices: record.voices,
      durationSec: record.durationSec,
      audioUrl: `/media/audio/${record.audioFilename}`,
      transcript: record.transcript,
      createdAt: now,
    };
  }

  listAudioArtifacts(documentId: string): AudioArtifact[] {
    const rows = this.db
      .prepare(
        `SELECT id, document_id, mode, title, chat_model, voices_json, duration_sec, audio_filename, transcript_json, created_at
         FROM audio_artifacts
         WHERE document_id = ?
         ORDER BY created_at DESC`,
      )
      .all(documentId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      documentId: String(r.document_id),
      mode: String(r.mode) as AudioMode,
      title: String(r.title),
      chatModel: String(r.chat_model) as ChatModel,
      voices: JSON.parse(String(r.voices_json)) as VoiceId[],
      durationSec: Number(r.duration_sec),
      audioUrl: `/media/audio/${String(r.audio_filename)}`,
      transcript: JSON.parse(String(r.transcript_json)) as PodcastLine[],
      createdAt: String(r.created_at),
    }));
  }

  deleteAudioArtifact(audioId: string): boolean {
    const row = this.db
      .prepare('SELECT audio_filename FROM audio_artifacts WHERE id = ?')
      .get(audioId) as { audio_filename: string } | undefined;

    if (!row) return false;
    const res = this.db.prepare('DELETE FROM audio_artifacts WHERE id = ?').run(audioId);
    if (res.changes > 0) {
      const fullPath = path.join(this.audioDir, path.basename(row.audio_filename));
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      return true;
    }
    return false;
  }

  /* ---------------- Kenar notları ---------------- */

  createNote(record: {
    id: string;
    documentId: string | null;
    kind: NoteKind;
    question?: string;
    body?: string;
    model?: ChatModel | null;
    quote?: string | null;
    anchor?: NoteAnchor | null;
    citations?: SearchHit[];
  }): Note {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO notes (id, document_id, kind, question, body, model, quote, anchor_json, citations_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.documentId,
        record.kind,
        record.question ?? '',
        record.body ?? '',
        record.model ?? null,
        record.quote ?? null,
        record.anchor ? JSON.stringify(record.anchor) : null,
        JSON.stringify(record.citations ?? []),
        now,
        now,
      );
    return this.getNote(record.id)!;
  }

  getNote(id: string): Note | null {
    const row = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return row ? rowToNote(row) : null;
  }

  /** Belgenin notları (eskiden yeniye). `documentId` null ise rafa sorulan sorular. */
  listNotes(documentId: string | null): Note[] {
    const rows = (
      documentId === null
        ? this.db.prepare('SELECT * FROM notes WHERE document_id IS NULL ORDER BY created_at ASC').all()
        : this.db.prepare('SELECT * FROM notes WHERE document_id = ? ORDER BY created_at ASC').all(documentId)
    ) as Array<Record<string, unknown>>;
    return rows.map(rowToNote);
  }

  updateNote(id: string, patch: { body?: string }): Note | null {
    if (typeof patch.body === 'string') {
      this.db.prepare('UPDATE notes SET body = ?, updated_at = ? WHERE id = ?').run(patch.body, new Date().toISOString(), id);
    }
    return this.getNote(id);
  }

  deleteNote(id: string): boolean {
    return this.db.prepare('DELETE FROM notes WHERE id = ?').run(id).changes > 0;
  }

  countNotes(documentId: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE document_id = ?').get(documentId) as { n: number };
    return Number(row.n);
  }
}

function rowToNote(r: Record<string, unknown>): Note {
  return {
    id: String(r.id),
    documentId: r.document_id === null || r.document_id === undefined ? null : String(r.document_id),
    kind: String(r.kind) as NoteKind,
    question: String(r.question ?? ''),
    body: String(r.body ?? ''),
    model: r.model ? (String(r.model) as ChatModel) : null,
    quote: r.quote ? String(r.quote) : null,
    anchor: r.anchor_json ? (JSON.parse(String(r.anchor_json)) as NoteAnchor) : null,
    citations: JSON.parse(String(r.citations_json ?? '[]')) as SearchHit[],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}
