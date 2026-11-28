'use client';

/**
 * Adapted from 21st.dev `infiniterraetincelle/audio-waveform` (id: 47827)
 * Wired to live HTMLAudioElement playback + Web Audio API decoded WAV peaks.
 */

import * as React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AudioWaveformProps extends Omit<React.ComponentProps<'div'>, 'onVolumeChange'> {
  title: string;
  subtitle?: string;
  duration: number;
  currentTime: number;
  playing: boolean;
  rate: number;
  volume: number;
  peaks: number[];
  decoding?: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onSkip: (deltaSeconds: number) => void;
  onCycleRate: () => void;
  onVolumeChange: (volume: number) => void;
}

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function AudioWaveform({
  title,
  subtitle,
  duration,
  currentTime,
  playing,
  rate,
  volume,
  peaks,
  decoding = false,
  onTogglePlay,
  onSeek,
  onSkip,
  onCycleRate,
  onVolumeChange,
  className,
  ...props
}: AudioWaveformProps) {
  const reduce = useReducedMotion() ?? false;
  const waveformRef = React.useRef<HTMLDivElement>(null);
  const scrubbing = React.useRef(false);
  const [previousVolume, setPreviousVolume] = React.useState(0.85);
  const [hoverRatio, setHoverRatio] = React.useState<number | null>(null);
  const [showRemaining, setShowRemaining] = React.useState(false);

  const safeDuration = Math.max(0.1, duration);
  const ratio = Math.min(1, Math.max(0, currentTime / safeDuration));
  const remaining = Math.max(0, safeDuration - currentTime);

  const seekFromClientX = (clientX: number) => {
    const node = waveformRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0) return;
    const nextRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(nextRatio * safeDuration);
  };

  const toggleMute = () => {
    if (volume > 0) {
      setPreviousVolume(volume);
      onVolumeChange(0);
    } else {
      onVolumeChange(previousVolume > 0 ? previousVolume : 0.85);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      onTogglePlay();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onSkip(-5);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onSkip(5);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      onSkip(-10);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      onSkip(10);
    } else if (event.key === 'Home') {
      event.preventDefault();
      onSeek(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      onSeek(safeDuration);
    }
  };

  return (
    <div
      data-slot="audio-waveform"
      data-playing={playing ? 'true' : 'false'}
      className={cn(
        'flex w-full flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:bg-foreground/[0.03] dark:shadow-none',
        className,
      )}
      {...props}
    >
      {/* Header: Broadcast badge + Title + live status */}
      <div className="flex items-center gap-3">
        <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]">
          <Headphones className="size-4" aria-hidden="true" />
          <div className="absolute right-1 bottom-1 flex h-2.5 items-end gap-[2px]">
            {[0, 1, 2].map((bar) => (
              <motion.span
                key={bar}
                className="w-[2px] rounded-full bg-primary-foreground/80"
                style={{ transformOrigin: 'bottom', height: `${4 + bar * 2.5}px` }}
                animate={
                  playing && !reduce
                    ? { scaleY: [0.35, 1, 0.4, 0.85, 0.35] }
                    : { scaleY: bar === 1 ? 0.75 : 0.4 }
                }
                transition={
                  playing && !reduce
                    ? {
                        duration: 1.05,
                        repeat: Number.POSITIVE_INFINITY,
                        delay: bar * 0.14,
                        ease: 'easeInOut',
                      }
                    : { duration: 0 }
                }
                initial={false}
              />
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] leading-snug font-semibold tracking-[-0.01em] text-foreground">
            {title}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                'size-1.5 rounded-full',
                playing ? 'bg-accent' : 'bg-muted-foreground/45',
                playing && !reduce && 'animate-pulse',
              )}
              aria-hidden="true"
            />
            <span className={cn(playing && 'font-medium text-accent')}>
              {playing ? 'Oynatılıyor' : decoding ? 'Dalga çözülüyor' : 'Hazır'}
            </span>
            {subtitle ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{subtitle}</span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Scrubbable real waveform slider */}
      <div className="flex flex-col gap-1.5">
        <div
          ref={waveformRef}
          role="slider"
          tabIndex={0}
          aria-label={`${title} içinde zaman çizelgesi`}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeDuration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatAudioTime(currentTime)} / ${formatAudioTime(safeDuration)}`}
          onKeyDown={handleKeyDown}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            scrubbing.current = true;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            seekFromClientX(event.clientX);
          }}
          onPointerMove={(event) => {
            const node = waveformRef.current;
            if (node) {
              const rect = node.getBoundingClientRect();
              if (rect.width > 0) {
                setHoverRatio(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
              }
            }
            if (scrubbing.current) seekFromClientX(event.clientX);
          }}
          onPointerUp={(event) => {
            scrubbing.current = false;
            try {
              event.currentTarget.releasePointerCapture(event.pointerId);
            } catch {
              // Browser already released pointer capture
            }
          }}
          onPointerCancel={() => {
            scrubbing.current = false;
          }}
          onPointerLeave={() => setHoverRatio(null)}
          className="group relative flex h-12 cursor-pointer touch-none items-center gap-[2px] rounded-lg px-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          {peaks.map((peak, index) => {
            const pos = (index + 0.5) / peaks.length;
            const filled = pos <= ratio;
            const hovered = hoverRatio !== null && pos <= hoverRatio && !filled;
            return (
              <span
                key={`peak-${index}`}
                className={cn(
                  'min-w-0 flex-1 rounded-full',
                  filled
                    ? 'bg-accent'
                    : hovered
                      ? 'bg-accent/40'
                      : 'bg-foreground/15',
                  reduce ? 'transition-none' : 'transition-colors duration-100',
                )}
                style={{ height: `${Math.max(12, Math.round(peak * 100))}%` }}
                aria-hidden="true"
              />
            );
          })}

          {/* Playhead hairline + studio needle cap */}
          <span
            className="pointer-events-none absolute inset-y-0.5 w-[1.5px] bg-accent/80"
            style={{ left: `${ratio * 100}%` }}
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute top-0 size-2 -translate-x-1/2 rounded-full bg-accent shadow-xs"
            style={{ left: `${ratio * 100}%` }}
            aria-hidden="true"
          />

          {/* Hover time tooltip */}
          {hoverRatio !== null ? (
            <span
              className="pointer-events-none absolute inset-y-0 w-px bg-foreground/30"
              style={{ left: `${hoverRatio * 100}%` }}
              aria-hidden="true"
            >
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-background shadow-xs">
                {formatAudioTime(hoverRatio * safeDuration)}
              </span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center justify-between font-mono text-2xs tabular-nums text-muted-foreground">
          <span>{formatAudioTime(currentTime)}</span>
          <button
            type="button"
            onClick={() => setShowRemaining((v) => !v)}
            aria-label={showRemaining ? 'Toplam süreyi göster' : 'Kalan süreyi göster'}
            className="cursor-pointer rounded px-1 py-0.5 transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {showRemaining ? `-${formatAudioTime(remaining)}` : formatAudioTime(safeDuration)}
          </button>
        </div>
      </div>

      {/* Transport + Speed + Volume */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSkip(-10)}
            aria-label="10 saniye geri"
            title="10 sn geri"
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Duraklat' : 'Oynat'}
            className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-foreground text-background transition-transform hover:bg-foreground/88 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring motion-safe:active:scale-95"
          >
            {playing ? (
              <Pause className="size-4" aria-hidden="true" />
            ) : (
              <Play className="size-4 translate-x-px" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onSkip(15)}
            aria-label="15 saniye ileri"
            title="15 sn ileri"
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            <RotateCw className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCycleRate}
            aria-label={`Oynatma hızı ${rate} kat`}
            title="Oynatma hızını değiştir"
            className="ml-1 h-6 min-w-9 cursor-pointer rounded-md bg-foreground/[0.06] px-1.5 font-mono text-2xs font-medium tabular-nums text-foreground transition-colors hover:bg-foreground/[0.1] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {rate}×
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={volume > 0 ? 'Sesi kapat' : 'Sesi aç'}
            className="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {volume > 0 ? (
              <Volume2 className="size-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="size-3.5" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(event) => {
              const next = Number(event.target.value) / 100;
              if (next > 0) setPreviousVolume(next);
              onVolumeChange(next);
            }}
            aria-label="Ses düzeyi"
            className="h-1 w-16 cursor-pointer accent-accent"
          />
        </div>
      </div>
    </div>
  );
}

export default AudioWaveform;
