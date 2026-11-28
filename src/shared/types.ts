export type OcrModel = 'dots-ocr' | 'deepseek-ocr-2';
export type ChatModel = 'gemma-4-31b' | 'glm-5.3';
export type VoiceId = 'deniz' | 'ece' | 'emre' | 'kaan';
export type AudioMode = 'summary' | 'podcast';
export type AudioLength = 'short' | 'medium';

export interface OcrLayoutBlock {
  bbox: [number, number, number, number];
  category: string;
  text: string;
}

export interface DocumentPage {
  page: number;
  width?: number;
  height?: number;
  text: string;
  blocks?: OcrLayoutBlock[];
}

export interface DiagramItem {
  id: string;
  documentId: string;
  pageNumber: number;
  title: string;
  svgContent: string;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  ocrModel: string;
  pageCount: number;
  chunkCount: number;
  diagramCount: number;
  audioCount: number;
  noteCount: number;
  createdAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  rawText: string;
  pages: DocumentPage[];
  diagrams: DiagramItem[];
}

export interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  content: string;
  vectorScore: number;
  rerankScore: number;
  /** Parçanın sayfada denk geldiği blokların sırası (okuyucudaki paragraflar). */
  blocks?: number[];
}

export interface QaResponse {
  answer: string;
  model: ChatModel;
  citations: SearchHit[];
}

export interface PodcastLine {
  index: number;
  speaker: string;
  voice: VoiceId;
  text: string;
  startSec: number;
  endSec: number;
}

export interface AudioArtifact {
  id: string;
  documentId: string;
  mode: AudioMode;
  title: string;
  chatModel: ChatModel;
  voices: VoiceId[];
  durationSec: number;
  audioUrl: string;
  transcript: PodcastLine[];
  createdAt: string;
}

export interface TermsStatus {
  currentVersion: number;
  isMaterial: boolean;
  docPath: string;
  accepted: boolean;
}

export interface ApiStatus {
  configured: boolean;
  baseUrl: string;
  terms: TermsStatus | null;
  termsError: string | null;
  dailyRemainingTokens: number | null;
  quotaRaw: Record<string, unknown> | null;
}

export const VOICE_OPTIONS: ReadonlyArray<{
  id: VoiceId;
  label: string;
  gender: 'Kadın' | 'Erkek';
  note: string;
}> = [
  { id: 'deniz', label: 'Deniz', gender: 'Kadın', note: 'Akıcı ve sıcak anlatım' },
  { id: 'ece', label: 'Ece', gender: 'Kadın', note: 'Net ve enerjik ton' },
  { id: 'emre', label: 'Emre', gender: 'Erkek', note: 'Dengeli ve açıklayıcı' },
  { id: 'kaan', label: 'Kaan', gender: 'Erkek', note: 'Derin ve sakin ton' },
];

/* ---------------- Kenar notları ---------------- */

/** answer: belgeye sorulan soru · explain: seçili pasajın açıklaması · note: kişisel not */
export type NoteKind = 'answer' | 'explain' | 'note';

/** Notun sayfadaki yeri: sayfa numarası ve sayfa içindeki blok sırası. */
export interface NoteAnchor {
  page: number;
  block: number;
}

export interface Note {
  id: string;
  /** null: bütün rafa sorulan soru */
  documentId: string | null;
  kind: NoteKind;
  question: string;
  body: string;
  model: ChatModel | null;
  quote: string | null;
  anchor: NoteAnchor | null;
  citations: SearchHit[];
  createdAt: string;
  updatedAt: string;
}

/* ---------------- Akış olayları (SSE) ---------------- */

export type AskStage = 'search' | 'rerank' | 'write';

export type AskEvent =
  | { type: 'stage'; stage: AskStage }
  | { type: 'sources'; citations: SearchHit[] }
  | { type: 'delta'; text: string }
  | { type: 'done'; note: Note }
  | { type: 'error'; code: string; message: string; requiredTermsVersion?: number };

export type ImportStage = 'upload' | 'ocr' | 'diagrams' | 'embed' | 'save';

export type ImportEvent =
  | { type: 'stage'; stage: ImportStage; done?: number; total?: number; detail?: string }
  | { type: 'done'; document: DocumentDetail }
  | { type: 'error'; code: string; message: string; requiredTermsVersion?: number };

export type EpisodeStage = 'script' | 'voice' | 'mix';

export type EpisodeEvent =
  | { type: 'stage'; stage: EpisodeStage; done?: number; total?: number }
  | { type: 'script'; title: string; lines: Array<{ speaker: string; voice: VoiceId; text: string }> }
  | { type: 'done'; audio: AudioArtifact }
  | { type: 'error'; code: string; message: string; requiredTermsVersion?: number };
