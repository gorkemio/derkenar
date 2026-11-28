import type {
  ApiStatus,
  AudioArtifact,
  AudioLength,
  AudioMode,
  ChatModel,
  DocumentDetail,
  DocumentSummary,
  OcrModel,
  QaResponse,
  SearchHit,
  VoiceId,
} from '../shared/types.js';

export class ClientApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requiredTermsVersion?: number;

  constructor(status: number, code: string, message: string, requiredTermsVersion?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.requiredTermsVersion = requiredTermsVersion;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (data.error ?? {}) as Record<string, unknown>;
    throw new ClientApiError(
      res.status,
      typeof err.code === 'string' ? err.code : `http_${res.status}`,
      typeof err.message === 'string' ? err.message : `İstek başarısız oldu (${res.status}).`,
      typeof err.requiredTermsVersion === 'number' ? err.requiredTermsVersion : undefined,
    );
  }
  return data as T;
}

export const api = {
  async getStatus(): Promise<ApiStatus> {
    return parseResponse<ApiStatus>(await fetch('/api/status'));
  },

  async acceptTerms(version: number): Promise<{ acceptedVersion: number; acceptedAt: string }> {
    return parseResponse(
      await fetch('/api/terms/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version }),
      }),
    );
  },

  async listDocuments(): Promise<DocumentSummary[]> {
    const data = await parseResponse<{ documents: DocumentSummary[] }>(await fetch('/api/documents'));
    return data.documents;
  },

  async getDocument(id: string): Promise<DocumentDetail> {
    const data = await parseResponse<{ document: DocumentDetail }>(
      await fetch(`/api/documents/${encodeURIComponent(id)}`),
    );
    return data.document;
  },

  async uploadDocument(params: {
    file: File;
    title?: string;
    ocrModel: OcrModel;
  }): Promise<DocumentDetail> {
    const form = new FormData();
    form.append('file', params.file);
    form.append('ocrModel', params.ocrModel);
    if (params.title?.trim()) {
      form.append('title', params.title.trim());
    }
    const data = await parseResponse<{ document: DocumentDetail }>(
      await fetch('/api/documents', { method: 'POST', body: form }),
    );
    return data.document;
  },

  async deleteDocument(id: string): Promise<void> {
    await parseResponse(
      await fetch(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    );
  },

  async search(params: {
    query: string;
    documentId?: string;
    topK?: number;
  }): Promise<SearchHit[]> {
    const data = await parseResponse<{ hits: SearchHit[] }>(
      await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }),
    );
    return data.hits;
  },

  async askQuestion(params: {
    query: string;
    documentId?: string;
    model: ChatModel;
  }): Promise<QaResponse> {
    return parseResponse<QaResponse>(
      await fetch('/api/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }),
    );
  },

  async listAudio(documentId: string): Promise<AudioArtifact[]> {
    const data = await parseResponse<{ items: AudioArtifact[] }>(
      await fetch(`/api/documents/${encodeURIComponent(documentId)}/audio`),
    );
    return data.items;
  },

  async generateAudio(
    documentId: string,
    params: {
      mode: AudioMode;
      length: AudioLength;
      chatModel: ChatModel;
      primaryVoice: VoiceId;
      secondaryVoice?: VoiceId;
      speed?: number;
    },
  ): Promise<AudioArtifact> {
    const data = await parseResponse<{ audio: AudioArtifact }>(
      await fetch(`/api/documents/${encodeURIComponent(documentId)}/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }),
    );
    return data.audio;
  },

  async deleteAudio(audioId: string): Promise<void> {
    await parseResponse(
      await fetch(`/api/audio/${encodeURIComponent(audioId)}`, { method: 'DELETE' }),
    );
  },
};
