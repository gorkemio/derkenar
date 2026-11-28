import { ArrowsInSimple, DownloadSimple, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { VOICE_OPTIONS, type PodcastLine, type VoiceId } from '../../../shared/types.js';
import { hrefFor } from '@/app/router';
import { useLibrary } from '@/app/store';
import { EbruCover } from '@/design/EbruCover';
import { ebruColors } from '@/design/ebruGpu';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { PauseGlyph, PlayGlyph, SkipGlyph } from '@/ui/glyphs';
import { Tip } from '@/ui/tooltip';
import { VOICE_TEXT } from './Dock';
import { useCurrentTime, usePlayer } from './PlayerProvider';

const VOICE_VAR: Record<VoiceId, string> = { deniz: 'var(--deniz)', ece: 'var(--ece)', emre: 'var(--emre)', kaan: 'var(--kaan)' };

function voiceName(v: VoiceId) {
  return VOICE_OPTIONS.find((o) => o.id === v)?.label ?? v;
}

/** Konuşmacı renkleriyle boyanmış dalga formu; tıkla/sürükle ile konum, oklarla 5 saniye. */
function Scrubber() {
  const player = usePlayer();
  const ep = player.episode!;
  const playedRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const duration = player.duration || ep.durationSec || 1;
  const t = useCurrentTime(2);

  const colors = useMemo(() => {
    const n = player.peaks.length;
    return player.peaks.map((_, i) => {
      const at = ((i + 0.5) / n) * duration;
      const line = ep.transcript.find((l) => at >= l.startSec && at <= l.endSec + 0.35);
      return line ? VOICE_VAR[line.voice] : 'var(--ink-3)';
    });
  }, [player.peaks, ep.transcript, duration]);

  useEffect(() => {
    const update = () => {
      const p = Math.min(1, player.getTime() / duration);
      if (playedRef.current) playedRef.current.style.clipPath = `inset(0 ${100 - p * 100}% 0 0)`;
    };
    update();
    return player.subscribeTime(update);
  }, [player, duration]);

  const seekAt = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    player.seek(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duration);
  };

  const bars = (played: boolean) =>
    player.peaks.map((p, i) => (
      <span
        key={i}
        className="min-w-0 flex-1 rounded-full"
        style={{ height: `${Math.max(8, Math.round(p * 100))}%`, background: played ? colors[i] : 'rgb(255 255 255 / 0.13)' }}
      />
    ));

  return (
    <div>
      <div
        ref={boxRef}
        role="slider"
        tabIndex={0}
        aria-label="Konum"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(t)}
        aria-valuetext={`${formatTime(t)} / ${formatTime(duration)}`}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'ArrowLeft') (e.preventDefault(), player.skip(-5));
          if (e.key === 'ArrowRight') (e.preventDefault(), player.skip(5));
          if (e.key === 'Home') (e.preventDefault(), player.seek(0));
          if (e.key === 'End') (e.preventDefault(), player.seek(duration));
        }}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          seekAt(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && seekAt(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        className="relative h-14 cursor-pointer touch-none rounded-[4px]"
      >
        <div className="absolute inset-0 flex items-center gap-[2px]">{bars(false)}</div>
        <div ref={playedRef} className="absolute inset-0 flex items-center gap-[2px]" style={{ clipPath: 'inset(0 100% 0 0)' }}>
          {bars(true)}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-meta text-ink-3 tnum">
        <span>{formatTime(t)}</span>
        <span>−{formatTime(Math.max(0, duration - t))}</span>
      </div>
    </div>
  );
}

/** Şarkı sözü gibi akan transkript. Elle kaydırınca takip durur, "Canlıya dön" çıkar. */
function Lyrics({ lines }: { lines: PodcastLine[] }) {
  const player = usePlayer();
  const t = useCurrentTime(10);
  const boxRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const [follow, setFollow] = useState(true);
  const programmatic = useRef(false);

  let active = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i].startSec <= t + 0.05) active = i;

  useEffect(() => {
    if (!follow || active < 0) return;
    const box = boxRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-line="${active}"]`);
    if (!box || !el) return;
    programmatic.current = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.32, behavior: reduce ? 'auto' : 'smooth' });
    const timer = window.setTimeout(() => (programmatic.current = false), 700);
    return () => window.clearTimeout(timer);
  }, [active, follow]);

  // Etkin satırın altındaki ince ilerleme çizgisi (kare başına)
  useEffect(() => {
    const update = () => {
      const l = lines[active];
      if (!l || !progressRef.current) return;
      const p = Math.min(1, Math.max(0, (player.getTime() - l.startSec) / Math.max(0.1, l.endSec - l.startSec)));
      progressRef.current.style.transform = `scaleX(${p})`;
    };
    update();
    return player.subscribeTime(update);
  }, [player, active, lines]);

  return (
    <div className="relative h-full">
      <div
        ref={boxRef}
        onScroll={() => !programmatic.current && setFollow(false)}
        className="h-full overflow-y-auto [mask-image:linear-gradient(transparent,black_14%,black_80%,transparent)] [scrollbar-width:none]"
      >
        <ol className="flex flex-col gap-7 py-[30vh] pr-4">
          {lines.map((l, i) => {
            const speakerChanged = i === 0 || lines[i - 1].speaker !== l.speaker;
            const state = i === active ? 'now' : i < active ? 'past' : 'next';
            return (
              <li key={l.index} data-line={i}>
                {speakerChanged ? <p className={cn('mb-1.5 text-meta font-semibold tracking-wide', VOICE_TEXT[l.voice])}>{l.speaker}</p> : null}
                <button
                  type="button"
                  onClick={() => {
                    player.seek(l.startSec);
                    setFollow(true);
                  }}
                  className={cn(
                    'relative block cursor-pointer text-left font-display text-[clamp(1.35rem,1rem+1.1vw,2rem)] leading-[1.22] font-[620] tracking-[-0.02em] text-balance transition-[color,opacity,filter] duration-500 ease-out',
                    state === 'now' && 'text-ink',
                    state === 'past' && 'text-ink/35 hover:text-ink/60',
                    state === 'next' && 'text-ink/22 blur-[0.4px] hover:text-ink/50 hover:blur-none',
                  )}
                >
                  {l.text}
                  {state === 'now' ? (
                    <span aria-hidden="true" className="absolute -bottom-2 left-0 h-[2px] w-16 overflow-hidden rounded-full bg-white/10">
                      <span ref={progressRef} className="block h-full origin-left rounded-full" style={{ background: VOICE_VAR[l.voice], transform: 'scaleX(0)' }} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {!follow ? (
        <Button size="sm" variant="secondary" className="absolute bottom-6 left-0 rounded-full" onClick={() => setFollow(true)}>
          Canlıya dön
        </Button>
      ) : null}
    </div>
  );
}

/** Ortam ışığı: bölümün ebru renkleri, dalga formuna göre hafifçe nefes alır. */
function Ambient({ seed }: { seed: string }) {
  const player = usePlayer();
  const ref = useRef<HTMLDivElement>(null);
  const colors = useMemo(() => {
    const all = ebruColors(seed);
    const vivid = all.filter((c) => {
      const v = Number.parseInt(c.slice(1), 16);
      const r = (v >> 16) & 255;
      const g = (v >> 8) & 255;
      const b = v & 255;
      return Math.max(r, g, b) - Math.min(r, g, b) > 40;
    });
    return (vivid.length >= 2 ? vivid : all).slice(0, 3);
  }, [seed]);

  useEffect(() => {
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const d = player.duration || 1;
      const i = Math.floor((player.getTime() / d) * player.peaks.length);
      const level = player.playing ? (player.peaks[Math.min(player.peaks.length - 1, Math.max(0, i))] ?? 0) : 0;
      el.style.setProperty('--level', String(level));
    };
    update();
    return player.subscribeTime(update);
  }, [player]);

  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ ['--level' as string]: 0 }}>
      {colors.map((c, i) => (
        <span
          key={c + i}
          className="absolute size-[60vmax] rounded-full opacity-[calc(0.22+var(--level)*0.16)] blur-[90px] transition-opacity duration-300 motion-safe:animate-[drift_24s_ease-in-out_infinite_alternate]"
          style={{
            background: c,
            left: ['-18%', '48%', '18%'][i],
            top: ['-22%', '-12%', '46%'][i],
            animationDelay: `${-i * 7}s`,
            transform: 'scale(calc(1 + var(--level) * 0.06))',
          }}
        />
      ))}
      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(8_7_6/0.55))]" />
    </div>
  );
}

/** Dinleme odası: her temada Gece. Oynatıcı kapağı buraya büyür. */
export function Room() {
  const player = usePlayer();
  const { documents } = useLibrary();
  const ep = player.episode;

  useEffect(() => {
    if (!player.roomOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === 'Escape') player.closeRoom();
      else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') {
        e.preventDefault();
        player.toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [player.roomOpen, player]);

  if (!player.roomOpen || !ep) return null;
  const doc = documents?.find((d) => d.id === ep.documentId);
  const voices = ep.voices.map(voiceName).join(' ve ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="oda-baslik"
      className="fixed inset-0 z-50 overflow-hidden bg-[#0b0a09] text-ink [color-scheme:only_dark]"
      style={{ color: 'var(--ink)' }}
    >
      <Ambient seed={ep.id} />
      <div className="relative grid h-full grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:grid-rows-1 lg:gap-16 lg:px-16">
        <div className="flex flex-col justify-center gap-7 px-6 pt-16 lg:px-0 lg:pt-0">
          <EbruCover seed={ep.id} label={false} className="w-40 sm:w-56 lg:w-72" style={{ viewTransitionName: 'bolum-kapak' }} />
          <div>
            <h2 id="oda-baslik" tabIndex={-1} className="font-display text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)] leading-[1.08] font-[640] tracking-[-0.03em] text-ink outline-none balance">
              {ep.title}
            </h2>
            <p className="mt-2 text-ui text-ink-2">
              {ep.mode === 'podcast' ? 'Sohbet' : 'Sesli özet'} · {voices}
              {doc ? (
                <>
                  {' · '}
                  <a href={hrefFor({ name: 'doc', id: doc.id })} onClick={player.closeRoom} className="underline decoration-white/20 underline-offset-4 hover:text-ink">
                    {doc.title}
                  </a>
                </>
              ) : null}
            </p>
          </div>
          <div className="hidden lg:block">
            <Scrubber />
          </div>
          <div className="hidden items-center justify-between lg:flex">
            <div className="flex items-center gap-2">
              <Tip label="10 sn geri">
                <button type="button" onClick={() => player.skip(-10)} aria-label="10 saniye geri" className="grid size-11 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/8 hover:text-ink">
                  <SkipGlyph direction="back" size={24} />
                </button>
              </Tip>
              <button
                type="button"
                onClick={player.toggle}
                aria-label={player.playing ? 'Duraklat' : 'Oynat'}
                className="grid size-14 cursor-pointer place-items-center rounded-full bg-ink text-[#0b0a09] transition-transform active:scale-95"
              >
                {player.playing ? <PauseGlyph size={20} /> : <PlayGlyph size={20} />}
              </button>
              <Tip label="10 sn ileri">
                <button type="button" onClick={() => player.skip(10)} aria-label="10 saniye ileri" className="grid size-11 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/8 hover:text-ink">
                  <SkipGlyph direction="forward" size={24} />
                </button>
              </Tip>
            </div>
            <div className="flex items-center gap-1">
              <Tip label="Oynatma hızı">
                <button type="button" onClick={player.cycleRate} className="min-h-8 cursor-pointer rounded-full px-2.5 text-ui font-semibold text-ink-2 tnum transition-colors hover:bg-white/8 hover:text-ink">
                  {player.rate.toLocaleString('tr-TR')}×
                </button>
              </Tip>
              <Tip label={player.volume > 0 ? 'Sesi kapat' : 'Sesi aç'}>
                <button
                  type="button"
                  onClick={() => player.setVolume(player.volume > 0 ? 0 : 0.9)}
                  aria-label={player.volume > 0 ? 'Sesi kapat' : 'Sesi aç'}
                  className="grid size-8 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/8 hover:text-ink"
                >
                  {player.volume > 0 ? <SpeakerHigh size={17} /> : <SpeakerSlash size={17} />}
                </button>
              </Tip>
              <Tip label="WAV indir">
                <a href={ep.audioUrl} download={`${ep.title}.wav`} aria-label="WAV indir" className="grid size-8 place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/8 hover:text-ink">
                  <DownloadSimple size={17} />
                </a>
              </Tip>
            </div>
          </div>
        </div>

        <div className="min-h-0 px-6 lg:px-0">
          <Lyrics lines={ep.transcript} />
        </div>

        {/* Dar ekran denetimleri */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-[#0b0a09] via-[#0b0a09]/95 to-transparent px-6 pt-10 pb-6 lg:hidden">
          <Scrubber />
          <div className="flex items-center justify-center gap-6">
            <button type="button" onClick={() => player.skip(-10)} aria-label="10 saniye geri" className="text-ink-2">
              <SkipGlyph direction="back" size={26} />
            </button>
            <button type="button" onClick={player.toggle} aria-label={player.playing ? 'Duraklat' : 'Oynat'} className="grid size-14 place-items-center rounded-full bg-ink text-[#0b0a09]">
              {player.playing ? <PauseGlyph size={20} /> : <PlayGlyph size={20} />}
            </button>
            <button type="button" onClick={() => player.skip(10)} aria-label="10 saniye ileri" className="text-ink-2">
              <SkipGlyph direction="forward" size={26} />
            </button>
          </div>
        </div>
      </div>

      <Tip label="Küçült" keys={['esc']}>
        <button
          type="button"
          onClick={player.closeRoom}
          aria-label="Odayı küçült"
          className="absolute top-5 right-5 grid size-10 cursor-pointer place-items-center rounded-full bg-white/6 text-ink-2 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-ink"
        >
          <ArrowsInSimple size={18} />
        </button>
      </Tip>
    </div>
  );
}
