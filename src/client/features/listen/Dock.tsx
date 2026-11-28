import { ArrowsOutSimple, X } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import type { PodcastLine, VoiceId } from '../../../shared/types.js';
import { EbruCover } from '@/design/EbruCover';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PauseGlyph, PlayGlyph } from '@/ui/glyphs';
import { Tip } from '@/ui/tooltip';
import { useCurrentTime, usePlayer } from './PlayerProvider';

export const VOICE_TEXT: Record<VoiceId, string> = {
  deniz: 'text-deniz',
  ece: 'text-ece',
  emre: 'text-emre',
  kaan: 'text-kaan',
};

export function lineAt(lines: PodcastLine[], t: number): PodcastLine | undefined {
  let found: PodcastLine | undefined;
  for (const l of lines) {
    if (l.startSec <= t + 0.05) found = l;
    else break;
  }
  return found;
}

/**
 * Yüzen oynatıcı: bulunduğu sütunun altında ortalanır. Alt kenarı ilerleme çizgisidir
 * (kare başına, React dışında güncellenir). Kapağa ya da büyütme düğmesine basınca oda açılır.
 */
export function Dock({ className }: { className?: string }) {
  const player = usePlayer();
  const t = useCurrentTime(4);
  const barRef = useRef<HTMLSpanElement>(null);
  const ep = player.episode;

  useEffect(() => {
    const update = () => {
      if (!barRef.current) return;
      const d = player.duration || ep?.durationSec || 1;
      barRef.current.style.transform = `scaleX(${Math.min(1, player.getTime() / d)})`;
    };
    update();
    return player.subscribeTime(update);
  }, [player, ep]);

  if (!ep || player.roomOpen) return null;
  const line = lineAt(ep.transcript, t);

  return (
    <div
      className={cn(
        'absolute bottom-5 left-1/2 z-30 w-[min(34rem,calc(100%-2rem))] -translate-x-1/2 animate-[rise_var(--dur-3)_var(--ease-out)]',
        className,
      )}
      role="region"
      aria-label="Oynatıcı"
    >
      <div className="group/dock relative flex items-center gap-3 overflow-hidden rounded-full border border-float-border bg-float py-1.5 pr-2 pl-1.5 shadow-float backdrop-blur-xl backdrop-saturate-150">
        <button type="button" onClick={player.openRoom} data-dock-open aria-label="Dinleme odasını aç" className="shrink-0 cursor-pointer rounded-full">
          <EbruCover seed={ep.id} label={false} rounded={false} shadow={false} className="size-9 rounded-full" style={{ viewTransitionName: 'bolum-kapak' }} />
        </button>
        <button type="button" onClick={player.openRoom} className="min-w-0 flex-1 cursor-pointer text-left">
          <p className="truncate text-ui font-medium text-ink">{ep.title}</p>
          <p className="truncate text-meta text-ink-3">
            {line ? (
              <>
                <span className={cn('font-medium', VOICE_TEXT[line.voice])}>{line.speaker}</span> · {line.text}
              </>
            ) : (
              `${ep.mode === 'podcast' ? 'Sohbet' : 'Sesli özet'} · ${formatTime(ep.durationSec)}`
            )}
          </p>
        </button>
        <span className="hidden shrink-0 text-meta text-ink-3 tnum sm:block">
          {formatTime(t)} / {formatTime(player.duration || ep.durationSec)}
        </span>
        <button
          type="button"
          onClick={player.toggle}
          aria-label={player.playing ? 'Duraklat' : 'Oynat'}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95"
        >
          {player.playing ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
        </button>
        <Tip label="Dinleme odası">
          <button
            type="button"
            onClick={player.openRoom}
            aria-label="Dinleme odası"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            <ArrowsOutSimple size={15} />
          </button>
        </Tip>
        <Tip label="Kapat">
          <button
            type="button"
            onClick={player.clear}
            aria-label="Oynatıcıyı kapat"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-3 transition-colors hover:bg-hover hover:text-ink max-sm:hidden"
          >
            <X size={14} />
          </button>
        </Tip>
        <span aria-hidden="true" className="absolute inset-x-5 bottom-0 h-[1.5px] overflow-hidden rounded-full bg-rule">
          <span ref={barRef} className="block h-full origin-left bg-mark" style={{ transform: 'scaleX(0)' }} />
        </span>
      </div>
    </div>
  );
}
