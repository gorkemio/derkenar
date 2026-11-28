import { AnimatePresence, motion } from 'motion/react';
import {
  AudioLines,
  Download,
  FileText,
  Mic,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/api';
import { AudioWaveform, formatAudioTime } from '@/components/ui/audio-waveform';
import { Button } from '@/components/ui/button';
import { Transcript } from '@/components/ui/transcript';
import { cn } from '@/lib/utils';
import {
  VOICE_OPTIONS,
  type AudioArtifact,
  type AudioLength,
  type AudioMode,
  type ChatModel,
  type DocumentDetail,
  type VoiceId,
} from '../../shared/types.js';

export interface PlaybackController {
  activeAudio: AudioArtifact | null;
  currentTime: number;
  duration: number;
  playing: boolean;
  rate: number;
  volume: number;
  peaks: number[];
  decodingPeaks: boolean;
  selectAudio: (artifact: AudioArtifact | null, autoPlay?: boolean) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  skip: (deltaSeconds: number) => void;
  cycleRate: () => void;
  setVolume: (vol: number) => void;
}

interface PodcastStudioProps {
  document: DocumentDetail;
  audioItems: AudioArtifact[];
  player: PlaybackController;
  onAudioCreated: (artifact: AudioArtifact) => void;
  onAudioDeleted: (audioId: string) => void;
  onError: (msg: string) => void;
  onQuotaRefresh: () => void;
  onCloseRail?: () => void;
}

const SPEED_PRESETS = [0.9, 1.0, 1.15];

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  mono = false,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
  mono?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg bg-foreground/[0.05] p-0.5">
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              'h-7 flex-1 cursor-pointer rounded-md px-2 text-xs font-medium whitespace-nowrap outline-none transition-[color,background-color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring',
              mono && 'font-mono tabular-nums',
              selected
                ? 'bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.06)] dark:bg-foreground/[0.1] dark:shadow-none'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between">
      <span className="text-xs font-medium text-foreground">{children}</span>
      {hint ? <span className="font-mono text-2xs text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function VoicePicker({
  value,
  disabledId,
  tone,
  onChange,
  label,
}: {
  value: VoiceId;
  disabledId?: VoiceId;
  tone: 'accent' | 'teal';
  onChange: (v: VoiceId) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-1.5">
      {VOICE_OPTIONS.map((v) => {
        const selected = value === v.id;
        const disabled = v.id === disabledId;
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(v.id)}
            title={v.note}
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left outline-none transition-[border-color,background-color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35',
              selected
                ? tone === 'accent'
                  ? 'border-accent bg-accent/[0.06] shadow-[0_0_0_1px_var(--accent)]'
                  : 'border-teal bg-teal/[0.07] shadow-[0_0_0_1px_var(--teal)]'
                : 'border-border bg-card hover:border-foreground/20 dark:bg-transparent',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full text-2xs font-semibold',
                selected
                  ? tone === 'accent'
                    ? 'bg-accent text-accent-foreground'
                    : 'bg-teal text-white dark:text-zinc-900'
                  : 'bg-foreground/[0.07] text-foreground/70',
              )}
            >
              {v.label.slice(0, 1)}
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-foreground">{v.label}</span>
              <span className="block truncate text-2xs text-muted-foreground">{v.gender} · {v.note.split(' ')[0]}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function downloadTranscriptMd(artifact: AudioArtifact) {
  const md = [
    `# ${artifact.title}`,
    '',
    `- Mod: ${artifact.mode === 'podcast' ? 'Mini Podcast' : 'Sesli Özet'}`,
    `- Model: ${artifact.chatModel} + voxcpm2`,
    `- Süre: ${formatAudioTime(artifact.durationSec)}`,
    '',
    ...artifact.transcript.map(
      (line) => `**[${formatAudioTime(line.startSec)}] ${line.speaker}:** ${line.text}`,
    ),
  ].join('\n');

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement('a');
  a.href = url;
  a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9ğüşıöç-]+/gi, '-')}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PodcastStudio({
  document: doc,
  audioItems,
  player,
  onAudioCreated,
  onAudioDeleted,
  onError,
  onQuotaRefresh,
  onCloseRail,
}: PodcastStudioProps) {
  const [composerOpen, setComposerOpen] = useState(audioItems.length === 0);
  const [mode, setMode] = useState<AudioMode>('podcast');
  const [length, setLength] = useState<AudioLength>('short');
  const [chatModel, setChatModel] = useState<ChatModel>('gemma-4-31b');
  const [primaryVoice, setPrimaryVoice] = useState<VoiceId>('deniz');
  const [secondaryVoice, setSecondaryVoice] = useState<VoiceId>('emre');
  const [speed, setSpeed] = useState(1.0);
  const [generating, setGenerating] = useState(false);

  // Keep composer open when document has zero episodes, collapse once one exists so player + transcript dominate
  useEffect(() => {
    setComposerOpen(audioItems.length === 0);
  }, [doc.id, audioItems.length]);

  // Determine which episode is displayed in this document's studio rail
  const docActiveAudio =
    (player.activeAudio && audioItems.find((a) => a.id === player.activeAudio?.id)) ??
    audioItems[0] ??
    null;

  const isCurrentDocLoadedInPlayer =
    docActiveAudio !== null && player.activeAudio?.id === docActiveAudio.id;

  const activeLineIndex = (() => {
    if (!docActiveAudio || !isCurrentDocLoadedInPlayer) return -1;
    const t = player.currentTime;
    const found = docActiveAudio.transcript.find(
      (line) => t >= line.startSec && t < line.endSec + 0.2,
    );
    return found ? found.index : -1;
  })();

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    onError('');
    try {
      const artifact = await api.generateAudio(doc.id, {
        mode,
        length,
        chatModel,
        primaryVoice,
        secondaryVoice: mode === 'podcast' ? secondaryVoice : undefined,
        speed,
      });
      onAudioCreated(artifact);
      player.selectAudio(artifact, false);
      setComposerOpen(false);
      onQuotaRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ses üretimi sırasında hata oluştu.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (audioId: string) => {
    try {
      await api.deleteAudio(audioId);
      if (player.activeAudio?.id === audioId) {
        const next = audioItems.find((a) => a.id !== audioId) ?? null;
        player.selectAudio(next, false);
      }
      onAudioDeleted(audioId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ses kaydı silinemedi.');
    }
  };

  const handlePlayOrSelect = () => {
    if (!docActiveAudio) return;
    if (isCurrentDocLoadedInPlayer) {
      player.togglePlay();
    } else {
      player.selectAudio(docActiveAudio, true);
    }
  };

  const handleSeek = (sec: number) => {
    if (!docActiveAudio) return;
    if (!isCurrentDocLoadedInPlayer) {
      player.selectAudio(docActiveAudio, true);
      window.setTimeout(() => player.seek(sec), 80);
    } else {
      player.seek(sec);
    }
  };

  return (
    <aside
      aria-label="Ses stüdyosu"
      className="flex h-full w-full flex-col border-l border-border bg-sidebar text-foreground"
    >
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 pr-2.5 pl-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">Ses stüdyosu</h2>
          {audioItems.length > 0 ? (
            <span className="font-mono text-2xs tabular-nums text-muted-foreground">{audioItems.length}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          {audioItems.length > 0 ? (
            <Button
              variant={composerOpen ? 'secondary' : 'ghost'}
              size="xs"
              onClick={() => setComposerOpen((v) => !v)}
              aria-expanded={composerOpen}
            >
              {composerOpen ? (
                <span>Vazgeç</span>
              ) : (
                <>
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Yeni bölüm</span>
                </>
              )}
            </Button>
          ) : null}
          {onCloseRail ? (
            <Button variant="ghost" size="icon-xs" aria-label="Ses stüdyosunu kapat" onClick={onCloseRail}>
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-3 pb-3">
        <AnimatePresence initial={false}>
          {composerOpen ? (
            <motion.section
              key="composer"
              aria-label="Yeni bölüm oluştur"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="studio-scroll max-h-[70%] shrink-0 overflow-y-auto"
            >
              <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-3.5 dark:bg-foreground/[0.03]">
                <div>
                  <FieldLabel>Biçim</FieldLabel>
                  <Segmented
                    label="Biçim"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: 'podcast', label: 'Mini podcast · 2 ses' },
                      { value: 'summary', label: 'Sesli özet · 1 ses' },
                    ]}
                  />
                </div>

                <div>
                  <FieldLabel hint="voxcpm2 · 48 kHz">{mode === 'podcast' ? '1. sunucu' : 'Anlatıcı'}</FieldLabel>
                  <VoicePicker
                    label={mode === 'podcast' ? 'Birinci sunucu' : 'Anlatıcı'}
                    value={primaryVoice}
                    tone="accent"
                    onChange={(id) => {
                      setPrimaryVoice(id);
                      if (id === secondaryVoice) {
                        const fallback = VOICE_OPTIONS.find((o) => o.id !== id);
                        if (fallback) setSecondaryVoice(fallback.id);
                      }
                    }}
                  />
                </div>

                {mode === 'podcast' ? (
                  <div>
                    <FieldLabel>2. sunucu</FieldLabel>
                    <VoicePicker
                      label="İkinci sunucu"
                      value={secondaryVoice}
                      disabledId={primaryVoice}
                      tone="teal"
                      onChange={setSecondaryVoice}
                    />
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel>Uzunluk</FieldLabel>
                    <Segmented
                      label="Uzunluk"
                      value={length}
                      onChange={setLength}
                      options={[
                        { value: 'short', label: '~1 dk' },
                        { value: 'medium', label: '~3 dk' },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Konuşma hızı</FieldLabel>
                    <Segmented
                      label="Konuşma hızı"
                      mono
                      value={speed}
                      onChange={setSpeed}
                      options={SPEED_PRESETS.map((sp) => ({ value: sp, label: `${sp}×` }))}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel hint={chatModel}>Senaryo modeli</FieldLabel>
                  <Segmented
                    label="Senaryo modeli"
                    value={chatModel}
                    onChange={setChatModel}
                    options={[
                      { value: 'gemma-4-31b', label: 'Hızlı' },
                      { value: 'glm-5.3', label: 'Derin akıl yürütme' },
                    ]}
                  />
                </div>

                {generating ? (
                  <div className="flex flex-col gap-2 rounded-lg bg-foreground/[0.04] p-3" aria-live="polite">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                        <span className="eq-bar h-full w-[2px] rounded-full bg-accent" />
                        <span className="eq-bar h-full w-[2px] rounded-full bg-accent [animation-delay:-0.3s]" />
                        <span className="eq-bar h-full w-[2px] rounded-full bg-accent [animation-delay:-0.6s]" />
                      </span>
                      <span className="text-shimmer font-medium">
                        Senaryo yazılıyor, ardından seslendirilecek
                      </span>
                    </div>
                    <p className="text-2xs leading-relaxed text-muted-foreground">
                      {chatModel} metni hazırlıyor, voxcpm2 satırları seslendirip birleştiriyor. Bu
                      birkaç dakika sürebilir; stüdyoyu kapatabilirsiniz.
                    </p>
                  </div>
                ) : null}

                <Button className="w-full" disabled={generating} onClick={() => void handleGenerate()}>
                  <Mic className="size-4" aria-hidden="true" />
                  <span>
                    {generating
                      ? 'Hazırlanıyor…'
                      : mode === 'podcast'
                        ? 'Mini podcast oluştur'
                        : 'Sesli özet oluştur'}
                  </span>
                </Button>
              </div>
            </motion.section>
          ) : null}
        </AnimatePresence>

        {docActiveAudio ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5">
            <AudioWaveform
              title={docActiveAudio.title}
              subtitle={`${docActiveAudio.voices.map((v) => v.charAt(0).toLocaleUpperCase('tr') + v.slice(1)).join(' & ')} · ${docActiveAudio.mode === 'podcast' ? 'Podcast' : 'Özet'}`}
              duration={
                isCurrentDocLoadedInPlayer && player.duration > 0 ? player.duration : docActiveAudio.durationSec
              }
              currentTime={isCurrentDocLoadedInPlayer ? player.currentTime : 0}
              playing={isCurrentDocLoadedInPlayer && player.playing}
              rate={player.rate}
              volume={player.volume}
              peaks={player.peaks}
              decoding={isCurrentDocLoadedInPlayer && player.decodingPeaks}
              onTogglePlay={handlePlayOrSelect}
              onSeek={handleSeek}
              onSkip={(delta) => {
                if (isCurrentDocLoadedInPlayer) player.skip(delta);
                else handleSeek(Math.max(0, delta));
              }}
              onCycleRate={player.cycleRate}
              onVolumeChange={player.setVolume}
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="xs" asChild>
                  <a href={docActiveAudio.audioUrl} download={`${docActiveAudio.id}.wav`}>
                    <Download className="size-3.5" aria-hidden="true" />
                    WAV
                  </a>
                </Button>
                <Button variant="ghost" size="xs" onClick={() => downloadTranscriptMd(docActiveAudio)}>
                  <FileText className="size-3.5" aria-hidden="true" />
                  Transkript
                </Button>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void handleDelete(docActiveAudio.id)}
                aria-label="Bu bölümü sil"
                title="Bölümü sil"
                className="hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {audioItems.length > 1 ? (
              <div className="flex flex-col gap-0.5" role="list" aria-label="Bölümler">
                <span className="px-1 pb-1 text-2xs font-medium text-muted-foreground">Bölümler</span>
                {audioItems.map((item, idx) => {
                  const selected = item.id === docActiveAudio.id;
                  return (
                    <button
                      key={item.id}
                      role="listitem"
                      type="button"
                      onClick={() => player.selectAudio(item, false)}
                      aria-current={selected ? 'true' : undefined}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring',
                        selected ? 'bg-foreground/[0.06]' : 'hover:bg-foreground/[0.03]',
                      )}
                    >
                      <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                        {String(audioItems.length - idx).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs text-foreground">{item.title}</span>
                      <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                        {formatAudioTime(item.durationSec)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="mt-1 flex items-center justify-between px-1">
              <span className="text-2xs font-medium text-muted-foreground">Transkript</span>
              <span className="font-mono text-2xs text-muted-foreground">
                {docActiveAudio.transcript.length} satır
              </span>
            </div>
            <Transcript
              lines={docActiveAudio.transcript}
              activeIndex={activeLineIndex}
              isPlaying={isCurrentDocLoadedInPlayer && player.playing}
              onSeek={handleSeek}
            />
          </div>
        ) : !composerOpen ? null : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <AudioLines className="size-5 text-muted-foreground/70" aria-hidden="true" />
            <p className="text-[13px] font-medium text-foreground">Henüz bölüm yok</p>
            <p className="max-w-[240px] text-xs leading-relaxed text-muted-foreground">
              Sesleri seçin; belgeden iki sunuculu bir Türkçe mini podcast ya da sesli özet hazırlayalım.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
