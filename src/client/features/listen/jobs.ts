import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import type { AudioArtifact, AudioLength, AudioMode, ChatModel, EpisodeStage, VoiceId } from '../../../shared/types.js';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';

/**
 * Bölüm üretim işleri. Pencere kapansa, sayfa değişse de sürer; ilerleme buradan okunur.
 */
export interface EpisodeJob {
  docId: string;
  stage: EpisodeStage;
  done: number;
  total: number;
  title?: string;
  lines: Array<{ speaker: string; voice: VoiceId; text: string }>;
  error?: string;
  result?: AudioArtifact;
}

export interface EpisodeRequest {
  mode: AudioMode;
  length: AudioLength;
  chatModel: ChatModel;
  primaryVoice: VoiceId;
  secondaryVoice?: VoiceId;
  speed: number;
}

const jobs = new Map<string, EpisodeJob>();
const controllers = new Map<string, AbortController>();
const subs = new Set<() => void>();
const doneListeners = new Set<(a: AudioArtifact) => void>();
let version = 0;

function emit() {
  version++;
  for (const s of subs) s();
}

function set(docId: string, patch: Partial<EpisodeJob>) {
  const prev = jobs.get(docId);
  if (!prev) return;
  jobs.set(docId, { ...prev, ...patch });
  emit();
}

export function onEpisodeCreated(cb: (a: AudioArtifact) => void) {
  doneListeners.add(cb);
  return () => doneListeners.delete(cb);
}

export async function startEpisode(docId: string, req: EpisodeRequest, onListen?: (a: AudioArtifact) => void) {
  controllers.get(docId)?.abort();
  const ac = new AbortController();
  controllers.set(docId, ac);
  jobs.set(docId, { docId, stage: 'script', done: 0, total: 0, lines: [] });
  emit();
  try {
    await api.createEpisode(docId, req, {
      signal: ac.signal,
      onEvent: (e) => {
        if (e.type === 'stage') set(docId, { stage: e.stage, done: e.done ?? 0, total: e.total ?? jobs.get(docId)?.total ?? 0 });
        else if (e.type === 'script') set(docId, { title: e.title, lines: e.lines, total: e.lines.length });
        else if (e.type === 'done') {
          set(docId, { result: e.audio });
          for (const l of doneListeners) l(e.audio);
          toast('Bölüm hazır', {
            description: e.audio.title,
            action: onListen ? { label: 'Dinle', onClick: () => onListen(e.audio) } : undefined,
          });
          jobs.delete(docId);
          emit();
        }
      },
    });
  } catch (err) {
    if (ac.signal.aborted) {
      jobs.delete(docId);
      emit();
      return;
    }
    set(docId, { error: humanError(err) });
  } finally {
    if (controllers.get(docId) === ac) controllers.delete(docId);
  }
}

export function cancelEpisode(docId: string) {
  controllers.get(docId)?.abort();
  jobs.delete(docId);
  emit();
}

export function dismissEpisodeError(docId: string) {
  jobs.delete(docId);
  emit();
}

export function useEpisodeJob(docId: string | undefined): EpisodeJob | undefined {
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => version,
    () => 0,
  );
  return docId ? jobs.get(docId) : undefined;
}

export const STAGE_TEXT: Record<EpisodeStage, string> = {
  script: 'Senaryo yazılıyor',
  voice: 'Seslendiriliyor',
  mix: 'Birleştiriliyor',
};
