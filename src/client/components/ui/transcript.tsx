'use client';

/**
 * Adapted from 21st.dev `aadixc0de/transcript` (id: 45555)
 * Synchronized speaker-grouped transcript with auto-scroll & click-to-seek.
 */

import * as React from 'react';
import { AudioLines, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PodcastLine } from '../../../shared/types.js';
import { formatAudioTime } from './audio-waveform';

export interface TranscriptProps {
  lines: PodcastLine[];
  activeIndex: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  className?: string;
}

/** First speaker gets the accent, second the teal; anything beyond falls back to neutral. */
const SPEAKER_TONES = [
  { badge: 'bg-accent/12 text-accent', bar: 'bg-accent', name: 'text-accent' },
  { badge: 'bg-teal/15 text-teal', bar: 'bg-teal', name: 'text-teal' },
  { badge: 'bg-foreground/10 text-foreground', bar: 'bg-foreground/50', name: 'text-foreground' },
];

export function Transcript({
  lines,
  activeIndex,
  isPlaying,
  onSeek,
  className,
}: TranscriptProps) {
  const [filter, setFilter] = React.useState('');
  const rowRefs = React.useRef<Map<number, HTMLButtonElement>>(new Map());
  const containerRef = React.useRef<HTMLDivElement>(null);

  const speakerOrder = React.useMemo(() => {
    const order: string[] = [];
    for (const line of lines) if (!order.includes(line.speaker)) order.push(line.speaker);
    return order;
  }, [lines]);
  const toneFor = (speaker: string) =>
    SPEAKER_TONES[Math.min(speakerOrder.indexOf(speaker), SPEAKER_TONES.length - 1)] ?? SPEAKER_TONES[2];

  const normalizedFilter = filter.trim().toLocaleLowerCase('tr');
  const visibleLines = React.useMemo(() => {
    if (!normalizedFilter) return lines;
    return lines.filter(
      (line) =>
        line.text.toLocaleLowerCase('tr').includes(normalizedFilter) ||
        line.speaker.toLocaleLowerCase('tr').includes(normalizedFilter),
    );
  }, [lines, normalizedFilter]);

  // Smoothly keep the actively spoken line visible inside the transcript scroll container
  React.useEffect(() => {
    if (!isPlaying || activeIndex < 0 || normalizedFilter) return;
    const row = rowRefs.current.get(activeIndex);
    const container = containerRef.current;
    if (!row || !container) return;

    const rowRect = row.getBoundingClientRect();
    const boxRect = container.getBoundingClientRect();
    if (rowRect.top < boxRect.top + 16 || rowRect.bottom > boxRect.bottom - 16) {
      const targetTop = row.offsetTop - container.clientHeight * 0.3;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    }
  }, [activeIndex, isPlaying, normalizedFilter]);

  if (lines.length === 0) {
    return (
      <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
        <AudioLines className="size-5 opacity-60" aria-hidden="true" />
        <p className="text-xs">Henüz transkript satırı bulunmuyor.</p>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col gap-2', className)}>
      {lines.length > 5 ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Transkript içinde ara..."
            aria-label="Transkript içinde ara"
            className="h-8 w-full rounded-lg bg-foreground/[0.04] pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          />
        </div>
      ) : null}

      <div
        ref={containerRef}
        role="region"
        aria-label="Senkronize konuşma dökümü"
        className="studio-scroll relative -mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1"
      >
        {visibleLines.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            &ldquo;{filter}&rdquo; ile eşleşen satır bulunamadı.
          </p>
        ) : (
          visibleLines.map((line) => {
            const active = line.index === activeIndex;
            const tone = toneFor(line.speaker);

            return (
              <button
                key={line.index}
                ref={(el) => {
                  if (el) rowRefs.current.set(line.index, el);
                  else rowRefs.current.delete(line.index);
                }}
                type="button"
                data-slot="transcript-segment"
                data-active={active ? 'true' : undefined}
                aria-current={active ? 'true' : undefined}
                onClick={() => onSeek(line.startSec)}
                className={cn(
                  'group relative flex w-full cursor-pointer flex-col gap-1 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  active ? 'bg-foreground/[0.05]' : 'hover:bg-foreground/[0.03]',
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className={cn('absolute inset-y-2.5 left-0 w-[2px] rounded-full', tone.bar)}
                  />
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'grid size-5 place-items-center rounded-full text-[10px] font-semibold uppercase',
                        tone.badge,
                      )}
                    >
                      {line.speaker.slice(0, 1)}
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        active ? tone.name : 'text-foreground',
                      )}
                    >
                      {line.speaker}
                    </span>
                  </div>

                  <time
                    dateTime={`PT${Math.floor(line.startSec)}S`}
                    className={cn(
                      'font-mono text-2xs tabular-nums transition-colors',
                      active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  >
                    {formatAudioTime(line.startSec)}
                  </time>
                </div>

                <p
                  className={cn(
                    'text-[13px] leading-relaxed text-pretty',
                    active ? 'text-foreground' : 'text-foreground/75',
                  )}
                >
                  {line.text}
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default Transcript;
