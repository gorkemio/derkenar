import { ArrowLeft, ArrowRight, ChatsCircle, CircleNotch, Microphone, SpeakerHigh, Stop } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { VOICE_OPTIONS, type AudioLength, type AudioMode, type ChatModel, type VoiceId } from '../../../shared/types.js';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { Dialog, DialogContent } from '@/ui/dialog';
import { Segmented } from '@/ui/segmented';
import { VOICE_TEXT } from './Dock';
import { cancelEpisode, dismissEpisodeError, STAGE_TEXT, startEpisode, useEpisodeJob } from './jobs';
import { usePlayer } from './PlayerProvider';

const VOICE_BG: Record<VoiceId, string> = { deniz: 'bg-deniz', ece: 'bg-ece', emre: 'bg-emre', kaan: 'bg-kaan' };

/** Ses örneğini çalar; ilk istekte sunucu örneği üretir (birkaç saniye). */
function useSample() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<{ voice: VoiceId; status: 'loading' | 'playing' } | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = (voice: VoiceId) => {
    if (state?.voice === voice) {
      audio.current?.pause();
      setState(null);
      return;
    }
    audio.current?.pause();
    const a = new Audio(api.voiceSampleUrl(voice));
    audio.current = a;
    setState({ voice, status: 'loading' });
    a.onplaying = () => setState({ voice, status: 'playing' });
    a.onended = () => setState(null);
    a.onerror = () => setState(null);
    void a.play().catch(() => setState(null));
  };
  return { state, toggle };
}

function StepHeader({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="text-meta text-ink-3 tnum">{step} / 3</span>
      <h3 className="text-body font-semibold text-ink">{title}</h3>
    </div>
  );
}

export function NewEpisode({ docId, docTitle, open, onOpenChange }: { docId: string; docTitle: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const job = useEpisodeJob(docId);
  const player = usePlayer();
  const sample = useSample();
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<AudioMode>('podcast');
  const [voices, setVoices] = useState<VoiceId[]>(['deniz', 'emre']);
  const [length, setLength] = useState<AudioLength>('short');
  const [speed, setSpeed] = useState(1);
  const [model, setModel] = useState<ChatModel>('gemma-4-31b');

  useEffect(() => {
    if (open && !job) setStep(1);
  }, [open, job]);

  const need = mode === 'podcast' ? 2 : 1;
  const chosen = voices.slice(0, need);

  const pickVoice = (v: VoiceId) => {
    if (mode === 'summary') return setVoices([v]);
    setVoices((prev) => {
      const cur = prev.slice(0, 2);
      if (cur.includes(v)) return cur.length > 1 ? cur.filter((x) => x !== v) : cur;
      return cur.length < 2 ? [...cur, v] : [cur[0], v];
    });
  };

  const start = () => {
    void startEpisode(
      docId,
      { mode, length, chatModel: model, primaryVoice: chosen[0], secondaryVoice: mode === 'podcast' ? chosen[1] : undefined, speed },
      (audio) => player.load(audio, { autoplay: true }),
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Yeni bölüm" description={docTitle} hideTitle className="w-[min(36rem,calc(100vw-2rem))] p-0">
        {job ? (
          <Progress docId={docId} onClose={() => onOpenChange(false)} />
        ) : (
          <div className="flex flex-col gap-5 px-6 pt-6 pb-5">
            {step === 1 ? (
              <>
                <StepHeader step={1} title="Biçim" />
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      { id: 'podcast', icon: ChatsCircle, title: 'Sohbet', text: 'İki sunucu notunu konuşarak anlatır. Sorular, örnekler, merak.' },
                      { id: 'summary', icon: Microphone, title: 'Sesli özet', text: 'Tek anlatıcı, akıcı ve derli toplu bir özet.' },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setMode(o.id);
                        if (o.id === 'summary') setVoices((v) => [v[0]]);
                        else setVoices((v) => (v.length > 1 ? v : [v[0], v[0] === 'emre' ? 'deniz' : 'emre']));
                      }}
                      aria-pressed={mode === o.id}
                      className={cn(
                        'flex cursor-pointer flex-col gap-2 rounded-[10px] border p-4 text-left transition-[border-color,background-color]',
                        mode === o.id ? 'border-mark bg-mark-wash' : 'border-rule hover:border-rule-strong',
                      )}
                    >
                      <o.icon size={22} weight={mode === o.id ? 'fill' : 'regular'} className={mode === o.id ? 'text-mark' : 'text-ink-2'} />
                      <span className="text-body font-semibold text-ink">{o.title}</span>
                      <span className="text-ui text-ink-2 pretty">{o.text}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <StepHeader step={2} title={mode === 'podcast' ? 'Sunucular' : 'Anlatıcı'} />
                <p className="-mt-2 text-ui text-ink-2">{mode === 'podcast' ? 'İki ses seç. Önce seçtiğin sohbeti açar.' : 'Bir ses seç.'}</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {VOICE_OPTIONS.map((v) => {
                    const order = chosen.indexOf(v.id);
                    const selected = order >= 0;
                    const s = sample.state?.voice === v.id ? sample.state.status : null;
                    return (
                      <div
                        key={v.id}
                        className={cn(
                          'relative flex items-center gap-3 rounded-[10px] border p-3 transition-[border-color,background-color]',
                          selected ? 'border-ink/40 bg-hover' : 'border-rule hover:border-rule-strong',
                        )}
                      >
                        <button type="button" onClick={() => pickVoice(v.id)} aria-pressed={selected} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
                          <span className={cn('grid size-9 shrink-0 place-items-center rounded-full font-display text-body font-semibold text-paper', VOICE_BG[v.id])}>
                            {selected && mode === 'podcast' ? order + 1 : v.label[0]}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-body font-medium text-ink">{v.label}</span>
                            <span className="block text-meta text-ink-3">{v.note}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sample.toggle(v.id)}
                          aria-label={`${v.label} sesini dinle`}
                          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-press hover:text-ink"
                        >
                          {s === 'loading' ? <CircleNotch size={15} className="animate-spin" /> : s === 'playing' ? <Stop size={14} weight="fill" /> : <SpeakerHigh size={16} />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <StepHeader step={3} title="Ayrıntılar" />
                <div className="grid gap-4">
                  <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
                    <span className="text-ui text-ink-2">Uzunluk</span>
                    <Segmented<AudioLength> label="Uzunluk" value={length} onChange={setLength} options={[{ value: 'short', label: 'Kısa · ~1 dk' }, { value: 'medium', label: 'Orta · ~3 dk' }]} />
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
                    <span className="text-ui text-ink-2">Konuşma hızı</span>
                    <Segmented<number> label="Konuşma hızı" value={speed} onChange={setSpeed} options={[{ value: 0.9, label: 'Sakin' }, { value: 1, label: 'Doğal' }, { value: 1.15, label: 'Hızlı' }]} />
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
                    <span className="text-ui text-ink-2">Senaryo</span>
                    <Segmented<ChatModel> label="Senaryo modeli" value={model} onChange={setModel} options={[{ value: 'gemma-4-31b', label: 'Hızlı' }, { value: 'glm-5.3', label: 'Derin' }]} />
                  </div>
                </div>
                <p className="rounded-[8px] bg-sunken px-3.5 py-3 text-ui text-ink-2 pretty">
                  {mode === 'podcast' ? (
                    <>
                      <span className={VOICE_TEXT[chosen[0]]}>{VOICE_OPTIONS.find((v) => v.id === chosen[0])?.label}</span> ve{' '}
                      <span className={VOICE_TEXT[chosen[1]]}>{VOICE_OPTIONS.find((v) => v.id === chosen[1])?.label}</span> bu notu{' '}
                      {length === 'short' ? 'yaklaşık bir dakikada' : 'üç dakika kadar'} konuşacak.
                    </>
                  ) : (
                    <>
                      <span className={VOICE_TEXT[chosen[0]]}>{VOICE_OPTIONS.find((v) => v.id === chosen[0])?.label}</span> bu notu{' '}
                      {length === 'short' ? 'yaklaşık bir dakikada' : 'üç dakika kadar'} özetleyecek.
                    </>
                  )}{' '}
                  Üretim birkaç dakika sürebilir; pencereyi kapatabilirsin.
                </p>
              </>
            ) : null}

            <div className="mt-1 flex items-center justify-between border-t border-rule pt-4">
              {step > 1 ? (
                <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                  <ArrowLeft /> Geri
                </Button>
              ) : (
                <span />
              )}
              {step < 3 ? (
                <Button variant="secondary" disabled={step === 2 && chosen.length < need} onClick={() => setStep((s) => s + 1)}>
                  Devam <ArrowRight />
                </Button>
              ) : (
                <Button variant="primary" onClick={start}>
                  Bölümü oluştur
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Progress({ docId, onClose }: { docId: string; onClose: () => void }) {
  const job = useEpisodeJob(docId)!;
  const pct = job.stage === 'voice' && job.total ? (job.done / job.total) * 100 : job.stage === 'mix' ? 100 : 6;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-5" aria-live="polite">
      <div>
        <p className="text-meta text-ink-3">Bölüm hazırlanıyor</p>
        <p className="mt-1 font-display text-h2 font-semibold tracking-[-0.02em] text-ink balance">{job.title ?? 'Yeni bölüm'}</p>
      </div>
      {job.error ? (
        <div className="flex flex-col gap-3">
          <p className="text-ui text-danger">{job.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => dismissEpisodeError(docId)}>
              Ayarlara dön
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div>
            <div className="flex items-baseline justify-between text-ui">
              <span className="sheen font-medium">{STAGE_TEXT[job.stage]}</span>
              {job.stage === 'voice' && job.total ? (
                <span className="text-meta text-ink-3 tnum">
                  {job.done + 1} / {job.total}
                </span>
              ) : null}
            </div>
            <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-rule">
              <div className="h-full rounded-full bg-mark transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {job.lines.length ? (
            <ol className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {job.lines.map((l, i) => (
                <li key={i} className={cn('grid grid-cols-[4.5rem_1fr] gap-3 text-ui transition-opacity', job.stage === 'voice' && i > job.done ? 'opacity-45' : 'opacity-100')}>
                  <span className={cn('font-medium', VOICE_TEXT[l.voice])}>{l.speaker}</span>
                  <span className="text-ink-2 pretty">{l.text}</span>
                </li>
              ))}
            </ol>
          ) : null}
          <div className="flex justify-between border-t border-rule pt-4">
            <Button variant="danger" onClick={() => cancelEpisode(docId)}>
              Vazgeç
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Arka planda sürsün
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
