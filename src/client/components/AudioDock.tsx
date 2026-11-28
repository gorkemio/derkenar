import { AudioLines, PanelRightOpen, Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { formatAudioTime } from '@/components/ui/audio-waveform';
import { Button } from '@/components/ui/button';
import type { PlaybackController } from './PodcastStudio';

interface AudioDockProps {
  player: PlaybackController;
  onOpenStudio: () => void;
}

export function AudioDock({ player, onOpenStudio }: AudioDockProps) {
  const audio = player.activeAudio;
  if (!audio) return null;

  const total = player.duration > 0 ? player.duration : audio.durationSec;
  const pct = total > 0 ? Math.min(100, Math.max(0, (player.currentTime / total) * 100)) : 0;
  const currentTurn = audio.transcript.find(
    (l) => player.currentTime >= l.startSec && player.currentTime < l.endSec + 0.2,
  );

  return (
    <div className="shrink-0 px-3 pt-1 pb-3 sm:px-4">
    <div
      role="region"
      aria-label="Alt ses oynatıcı"
      className="relative mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 overflow-hidden rounded-xl border border-border bg-card/90 px-3 shadow-[0_12px_32px_-14px_rgb(0_0_0/0.25)] backdrop-blur-xl sm:px-4 dark:bg-[color-mix(in_oklch,var(--card)_85%,var(--foreground)_4%)]"
    >
      {/* Top hairline progress track */}
      <button
        type="button"
        aria-label="Ses ilerleme çubuğu"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0) {
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            player.seek(ratio * total);
          }
        }}
        className="group absolute inset-x-0 bottom-0 h-1.5 cursor-pointer bg-transparent"
      >
        <span className="absolute inset-x-0 bottom-0 block h-[2px] w-full bg-foreground/[0.06]">
          <span
            className="block h-full bg-accent transition-[width] duration-100"
            style={{ width: `${pct}%` }}
          />
        </span>
      </button>

      {/* Episode meta */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true">
          {player.playing ? (
            <span className="flex h-3 items-end gap-[2px]">
              <span className="eq-bar h-full w-[2px] rounded-full bg-primary-foreground" />
              <span className="eq-bar h-full w-[2px] rounded-full bg-primary-foreground [animation-delay:-0.3s]" />
              <span className="eq-bar h-full w-[2px] rounded-full bg-primary-foreground [animation-delay:-0.6s]" />
            </span>
          ) : (
            <AudioLines className="size-3.5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-foreground">{audio.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {currentTurn ? `${currentTurn.speaker}: ${currentTurn.text}` : audio.voices.join(' & ')}
          </p>
        </div>
      </div>

      {/* Transport */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => player.skip(-10)}
          aria-label="10 saniye geri"
          className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={player.togglePlay}
          aria-label={player.playing ? 'Duraklat' : 'Oynat'}
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-foreground text-background outline-none hover:bg-foreground/88 focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          {player.playing ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5 translate-x-px" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => player.skip(15)}
          aria-label="15 saniye ileri"
          className="cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <RotateCw className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Time + Open studio */}
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <span className="font-mono text-2xs tabular-nums text-muted-foreground">
          {formatAudioTime(player.currentTime)} / {formatAudioTime(total)}
        </span>
        <button
          type="button"
          onClick={player.cycleRate}
          className="h-6 cursor-pointer rounded-md bg-foreground/[0.06] px-1.5 font-mono text-2xs font-medium tabular-nums text-foreground hover:bg-foreground/[0.1]"
        >
          {player.rate}×
        </button>
        <Button variant="ghost" size="xs" onClick={onOpenStudio}>
          <PanelRightOpen className="size-3.5" aria-hidden="true" />
          <span>Stüdyo</span>
        </Button>
      </div>
    </div>
    </div>
  );
}
