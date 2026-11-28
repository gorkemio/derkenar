import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
  VOICE_OPTIONS,
  type AudioArtifact,
  type AudioLength,
  type AudioMode,
  type ChatModel,
  type EpisodeEvent,
  type VoiceId,
} from '../../shared/types.js';
import type { AppDatabase } from '../db.js';
import type { EvrenGateway } from '../evrenClient.js';
import { sanitizeMarkdownForSpeech, splitTextForTts } from '../textProcessing.js';
import { buildWavFromSegments, type RawSpeechSegment } from '../wavBuilder.js';

const MAX_SOURCE_CHARS = 48_000;

const SummaryJsonSchema = z.object({
  title: z.string().min(1).optional(),
  segments: z.array(z.string().min(1)).min(1),
});

const PodcastJsonSchema = z.object({
  title: z.string().min(1).optional(),
  turns: z
    .array(
      z.object({
        speaker: z.string().min(1),
        voice: z.enum(['deniz', 'ece', 'emre', 'kaan']).optional(),
        text: z.string().min(1),
      }),
    )
    .min(2),
});

function voiceLabel(voice: VoiceId): string {
  return VOICE_OPTIONS.find((v) => v.id === voice)?.label ?? voice;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('JSON bulunamadı');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function buildSourceExcerpt(rawText: string): string {
  if (rawText.length <= MAX_SOURCE_CHARS) return rawText;
  const head = rawText.slice(0, Math.floor(MAX_SOURCE_CHARS * 0.7));
  const tail = rawText.slice(-Math.floor(MAX_SOURCE_CHARS * 0.25));
  return `${head}\n\n[... belge uzun olduğu için orta bölüm kısaltıldı ...]\n\n${tail}`;
}

export class AudioService {
  constructor(
    private readonly db: AppDatabase,
    private readonly evren: EvrenGateway,
  ) {}

  async generateAudio(params: {
    documentId: string;
    mode: AudioMode;
    length: AudioLength;
    chatModel: ChatModel;
    primaryVoice: VoiceId;
    secondaryVoice?: VoiceId;
    speed?: number;
    signal?: AbortSignal;
    onEvent?: (e: EpisodeEvent) => void;
  }): Promise<AudioArtifact> {
    const doc = this.db.getDocument(params.documentId);
    if (!doc) {
      throw new Error('Belge bulunamadı.');
    }

    const speed = Math.min(Math.max(params.speed ?? 1.0, 0.75), 1.5);
    const sourceText = buildSourceExcerpt(doc.rawText);

    if (params.mode === 'summary') {
      return this.generateSummaryAudio({
        documentId: doc.id,
        docTitle: doc.title,
        sourceText,
        length: params.length,
        chatModel: params.chatModel,
        voice: params.primaryVoice,
        speed,
        signal: params.signal,
        onEvent: params.onEvent,
      });
    }

    const secondVoice: VoiceId =
      params.secondaryVoice && params.secondaryVoice !== params.primaryVoice
        ? params.secondaryVoice
        : params.primaryVoice === 'deniz'
          ? 'emre'
          : 'deniz';

    return this.generatePodcastAudio({
      documentId: doc.id,
      docTitle: doc.title,
      sourceText,
      length: params.length,
      chatModel: params.chatModel,
      primaryVoice: params.primaryVoice,
      secondaryVoice: secondVoice,
      speed,
      signal: params.signal,
      onEvent: params.onEvent,
    });
  }

  private async generateSummaryAudio(params: {
    documentId: string;
    docTitle: string;
    sourceText: string;
    length: AudioLength;
    chatModel: ChatModel;
    voice: VoiceId;
    speed: number;
    signal?: AbortSignal;
    onEvent?: (e: EpisodeEvent) => void;
  }): Promise<AudioArtifact> {
    params.onEvent?.({ type: 'stage', stage: 'script' });
    const targetWords = params.length === 'short' ? '150-220 kelime (3-4 paragraf)' : '340-480 kelime (5-7 paragraf)';
    const speakerName = voiceLabel(params.voice);

    const raw = await this.evren.chatCompletion({
      model: params.chatModel,
      thinking: false,
      maxTokens: 2048,
      temperature: 0.4,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content:
            'Sen Türkçe sesli özet metni yazan profesyonel bir editörsün. Markdown, madde işareti, yıldız veya parantez içi sahne yönergesi KULLANMA. Sadece doğal, kulağa hoş gelen akıcı konuşma cümleleri yaz. Yanıtı yalnızca şu JSON formatında ver: {"title": "Kısa başlık", "segments": ["1. paragraf", "2. paragraf"]}.',
        },
        {
          role: 'user',
          content: `Belge Başlığı: ${params.docTitle}\nHedef Uzunluk: ${targetWords}\n\nBelge İçeriği:\n${params.sourceText}`,
        },
      ],
    });

    params.signal?.throwIfAborted();
    let title = `${params.docTitle} — Sesli Özet`;
    let textSegments: string[];

    try {
      const parsed = SummaryJsonSchema.parse(extractJsonObject(raw));
      if (parsed.title) title = parsed.title.trim();
      textSegments = parsed.segments
        .map((s) => sanitizeMarkdownForSpeech(s))
        .filter(Boolean)
        .flatMap((s) => splitTextForTts(s, 3600));
    } catch {
      const fallbackText = sanitizeMarkdownForSpeech(raw);
      textSegments = splitTextForTts(fallbackText, 3600);
    }

    if (textSegments.length === 0) {
      throw new Error('Seslendirilecek özet metni üretilemedi.');
    }
    params.onEvent?.({
      type: 'script',
      title,
      lines: textSegments.map((text) => ({ speaker: speakerName, voice: params.voice, text })),
    });

    const rawSegments: RawSpeechSegment[] = [];
    for (const [i, seg] of textSegments.entries()) {
      params.signal?.throwIfAborted();
      params.onEvent?.({ type: 'stage', stage: 'voice', done: i, total: textSegments.length });
      const pcm = await this.evren.synthesizePcm({
        input: seg,
        voice: params.voice,
        speed: params.speed,
      });
      rawSegments.push({
        speaker: speakerName,
        voice: params.voice,
        text: seg,
        pcm,
      });
    }

    params.signal?.throwIfAborted();
    params.onEvent?.({ type: 'stage', stage: 'mix' });
    const built = buildWavFromSegments(rawSegments, 450);
    const audioId = crypto.randomUUID();
    const audioFilename = `${audioId}.wav`;
    await fs.writeFile(path.join(this.db.audioDir, audioFilename), built.wavBuffer);

    return this.db.createAudioArtifact({
      id: audioId,
      documentId: params.documentId,
      mode: 'summary',
      title,
      chatModel: params.chatModel,
      voices: [params.voice],
      durationSec: built.durationSec,
      audioFilename,
      transcript: built.timeline,
    });
  }

  private async generatePodcastAudio(params: {
    documentId: string;
    docTitle: string;
    sourceText: string;
    length: AudioLength;
    chatModel: ChatModel;
    primaryVoice: VoiceId;
    secondaryVoice: VoiceId;
    speed: number;
    signal?: AbortSignal;
    onEvent?: (e: EpisodeEvent) => void;
  }): Promise<AudioArtifact> {
    params.onEvent?.({ type: 'stage', stage: 'script' });
    const hostA = voiceLabel(params.primaryVoice);
    const hostB = voiceLabel(params.secondaryVoice);
    const turnCount = params.length === 'short' ? '8 ile 10 replik' : '14 ile 18 replik';

    const raw = await this.evren.chatCompletion({
      model: params.chatModel,
      thinking: false,
      maxTokens: 3072,
      temperature: 0.6,
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: `Sen Türkçe mini podcast senaristi olarak çalışıyorsun. İki sunucu (${hostA} ve ${hostB}) arasında belgedeki en önemli kavramları, örnekleri ve çıkarımları doğal, merak uyandıran ve öğretici bir sohbet şeklinde anlatan bir diyalog yaz.
Kurallar:
- Markdown, yıldız, parantez içi ses efekti/yönerge (ör. "(güler)") KULLANMA.
- Her replik 1-3 doğal Türkçe cümle olsun.
- Sadece belge içeriğine sadık kal.
- Yanıtı YALNIZCA şu JSON biçiminde döndür:
{"title": "Bölüm başlığı", "turns": [{"speaker": "${hostA}", "voice": "${params.primaryVoice}", "text": "..."}, {"speaker": "${hostB}", "voice": "${params.secondaryVoice}", "text": "..."}]}`,
        },
        {
          role: 'user',
          content: `Belge Başlığı: ${params.docTitle}\nHedef Uzunluk: ${turnCount}\nSunucular: ${hostA} (voice: "${params.primaryVoice}") ve ${hostB} (voice: "${params.secondaryVoice}")\n\nBelge İçeriği:\n${params.sourceText}`,
        },
      ],
    });

    params.signal?.throwIfAborted();
    let title = `${params.docTitle} — Mini Podcast`;
    let turns: Array<{ speaker: string; voice: VoiceId; text: string }>;

    try {
      const parsed = PodcastJsonSchema.parse(extractJsonObject(raw));
      if (parsed.title) title = parsed.title.trim();
      turns = parsed.turns
        .map((t, idx) => {
          const defaultVoice = idx % 2 === 0 ? params.primaryVoice : params.secondaryVoice;
          const matchedVoice: VoiceId =
            t.voice === params.primaryVoice || t.voice === params.secondaryVoice
              ? t.voice
              : t.speaker.toLowerCase().includes(hostB.toLowerCase())
                ? params.secondaryVoice
                : t.speaker.toLowerCase().includes(hostA.toLowerCase())
                  ? params.primaryVoice
                  : defaultVoice;
          return {
            speaker: matchedVoice === params.primaryVoice ? hostA : hostB,
            voice: matchedVoice,
            text: sanitizeMarkdownForSpeech(t.text),
          };
        })
        .filter((t) => t.text.length > 0);
    } catch {
      const lines = raw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      turns = lines
        .map((line, idx) => {
          const voice = idx % 2 === 0 ? params.primaryVoice : params.secondaryVoice;
          const clean = sanitizeMarkdownForSpeech(line.replace(/^[^:]{1,20}:\s*/, ''));
          return {
            speaker: voice === params.primaryVoice ? hostA : hostB,
            voice,
            text: clean,
          };
        })
        .filter((t) => t.text.length > 0);
    }

    if (turns.length === 0) {
      throw new Error('Podcast diyaloğu üretilemedi.');
    }
    params.onEvent?.({ type: 'script', title, lines: turns });

    const work = turns.flatMap((turn) => splitTextForTts(turn.text, 3600).map((piece) => ({ turn, piece })));
    const rawSegments: RawSpeechSegment[] = [];
    for (const [i, { turn, piece }] of work.entries()) {
      params.signal?.throwIfAborted();
      params.onEvent?.({ type: 'stage', stage: 'voice', done: i, total: work.length });
      const pcm = await this.evren.synthesizePcm({
        input: piece,
        voice: turn.voice,
        speed: params.speed,
      });
      rawSegments.push({
        speaker: turn.speaker,
        voice: turn.voice,
        text: piece,
        pcm,
      });
    }

    params.signal?.throwIfAborted();
    params.onEvent?.({ type: 'stage', stage: 'mix' });
    const built = buildWavFromSegments(rawSegments, 350);
    const audioId = crypto.randomUUID();
    const audioFilename = `${audioId}.wav`;
    await fs.writeFile(path.join(this.db.audioDir, audioFilename), built.wavBuffer);

    return this.db.createAudioArtifact({
      id: audioId,
      documentId: params.documentId,
      mode: 'podcast',
      title,
      chatModel: params.chatModel,
      voices: [params.primaryVoice, params.secondaryVoice],
      durationSec: built.durationSec,
      audioFilename,
      transcript: built.timeline,
    });
  }
}
