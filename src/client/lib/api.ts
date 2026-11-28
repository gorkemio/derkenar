import type {
  ApiStatus,
  AskEvent,
  AudioArtifact,
  AudioLength,
  AudioMode,
  ChatModel,
  DocumentDetail,
  DocumentSummary,
  EpisodeEvent,
  ImportEvent,
  Note,
  NoteAnchor,
  OcrModel,
  SearchHit,
  VoiceId,
} from '../../shared/types.js';
import { errorFromResponse } from './errors';
import { postEvents } from './sse';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw await errorFromResponse(res);
  return (await res.json()) as T;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const api = {
  status: async () => json<ApiStatus>(await fetch('/api/status')),

  acceptTerms: async (version: number) =>
    json<{ acceptedVersion: number }>(
      await fetch('/api/terms/accept', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ version }) }),
    ),

  documents: async () => (await json<{ documents: DocumentSummary[] }>(await fetch('/api/documents'))).documents,

  document: async (id: string) =>
    (await json<{ document: DocumentDetail }>(await fetch(`/api/documents/${encodeURIComponent(id)}`))).document,

  deleteDocument: async (id: string) => {
    await json(await fetch(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }));
  },

  search: async (params: { query: string; documentId?: string; topK?: number }) =>
    (
      await json<{ hits: SearchHit[] }>(
        await fetch('/api/search', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(params) }),
      )
    ).hits,

  /* Kenar notları */
  notes: async (documentId: string) =>
    (await json<{ notes: Note[] }>(await fetch(`/api/documents/${encodeURIComponent(documentId)}/notes`))).notes,

  shelfNotes: async () => (await json<{ notes: Note[] }>(await fetch('/api/notes'))).notes,

  addNote: async (documentId: string, body: { body: string; quote?: string; anchor?: NoteAnchor }) =>
    (
      await json<{ note: Note }>(
        await fetch(`/api/documents/${encodeURIComponent(documentId)}/notes`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify(body),
        }),
      )
    ).note,

  updateNote: async (id: string, body: string) =>
    (
      await json<{ note: Note }>(
        await fetch(`/api/notes/${encodeURIComponent(id)}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ body }) }),
      )
    ).note,

  deleteNote: async (id: string) => {
    await json(await fetch(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }));
  },

  /* Ses */
  episodes: async (documentId: string) =>
    (await json<{ items: AudioArtifact[] }>(await fetch(`/api/documents/${encodeURIComponent(documentId)}/audio`))).items,

  deleteEpisode: async (id: string) => {
    await json(await fetch(`/api/audio/${encodeURIComponent(id)}`, { method: 'DELETE' }));
  },

  voiceSampleUrl: (voice: VoiceId) => `/api/voices/${voice}/sample`,

  /* Akışlar */
  ask: (
    body: { query: string; kind?: 'answer' | 'explain'; documentId?: string; model?: ChatModel; quote?: string; anchor?: NoteAnchor },
    opts: { signal?: AbortSignal; onEvent: (e: AskEvent) => void },
  ) => postEvents<AskEvent>('/api/qa/stream', body, opts),

  importDocument: (
    params: { file: File; title?: string; ocrModel: OcrModel },
    opts: { signal?: AbortSignal; onEvent: (e: ImportEvent) => void },
  ) => {
    const form = new FormData();
    form.append('file', params.file);
    form.append('ocrModel', params.ocrModel);
    if (params.title?.trim()) form.append('title', params.title.trim());
    return postEvents<ImportEvent>('/api/documents/stream', form, opts);
  },

  createEpisode: (
    documentId: string,
    body: {
      mode: AudioMode;
      length: AudioLength;
      chatModel: ChatModel;
      primaryVoice: VoiceId;
      secondaryVoice?: VoiceId;
      speed?: number;
    },
    opts: { signal?: AbortSignal; onEvent: (e: EpisodeEvent) => void },
  ) => postEvents<EpisodeEvent>(`/api/documents/${encodeURIComponent(documentId)}/audio/stream`, body, opts),
};
