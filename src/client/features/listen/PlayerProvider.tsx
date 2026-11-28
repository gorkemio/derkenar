import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import type { AudioArtifact } from '../../../shared/types.js';
import { buildFallbackPeaks, extractAudioPeaks } from '@/lib/audioPeaks';

const RATES = [1, 1.25, 1.5, 2, 0.8] as const;
export const PEAK_COUNT = 120;

export interface Player {
  episode: AudioArtifact | null;
  playing: boolean;
  duration: number;
  rate: number;
  volume: number;
  peaks: number[];
  roomOpen: boolean;
  load: (episode: AudioArtifact, opts?: { autoplay?: boolean; at?: number }) => void;
  clear: () => void;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  skip: (delta: number) => void;
  cycleRate: () => void;
  setRate: (rate: number) => void;
  setVolume: (v: number) => void;
  openRoom: () => void;
  closeRoom: () => void;
  /** Anlık konum (React dışı okumalar için) */
  getTime: () => number;
  /** Konum değişimlerine abone ol (çalarken kare başına) */
  subscribeTime: (cb: () => void) => () => void;
}

const Ctx = createContext<Player | null>(null);

/**
 * Uygulama genelinde tek oynatıcı. Ses öğesi burada yaşar; sayfa değişse de çalmaya devam eder.
 * Konum güncellemeleri React durumuna değil abonelere gider (60 fps'de yeniden çizim olmasın).
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [episode, setEpisode] = useState<AudioArtifact | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [rate, setRateState] = useState(1);
  const [volume, setVolumeState] = useState(0.9);
  const [peaks, setPeaks] = useState<number[]>(() => buildFallbackPeaks('derkenar', PEAK_COUNT));
  const [roomOpen, setRoomOpen] = useState(false);
  const pendingSeek = useRef<number | null>(null);
  const autoplayRef = useRef(false);

  const timeSubs = useRef(new Set<() => void>());
  const emitTime = useCallback(() => {
    for (const cb of timeSubs.current) cb();
  }, []);

  // Çalarken kare başına konum yayını
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      emitTime();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, emitTime]);

  // Bölüm değişince dalga formunu gerçek sesten çöz
  useEffect(() => {
    if (!episode) return;
    setPeaks(buildFallbackPeaks(episode.id, PEAK_COUNT));
    const ac = new AbortController();
    void extractAudioPeaks(episode.audioUrl, PEAK_COUNT, ac.signal)
      .then((p) => !ac.signal.aborted && setPeaks(p))
      .catch(() => {});
    return () => ac.abort();
  }, [episode]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, episode]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const getTime = useCallback(() => audioRef.current?.currentTime ?? 0, []);
  const subscribeTime = useCallback((cb: () => void) => {
    timeSubs.current.add(cb);
    return () => timeSubs.current.delete(cb);
  }, []);

  const play = useCallback(() => {
    void audioRef.current?.play().catch(() => {});
  }, []);
  const pause = useCallback(() => audioRef.current?.pause(), []);
  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el || !el.src) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }, []);

  const seek = useCallback(
    (seconds: number) => {
      const el = audioRef.current;
      if (!el) return;
      const max = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
      el.currentTime = Math.min(Math.max(0, seconds), Math.max(0, max - 0.05));
      emitTime();
    },
    [duration, emitTime],
  );
  const skip = useCallback((d: number) => seek(getTime() + d), [seek, getTime]);

  const load = useCallback(
    (ep: AudioArtifact, opts: { autoplay?: boolean; at?: number } = {}) => {
      const el = audioRef.current;
      if (episode?.id === ep.id && el) {
        if (opts.at !== undefined) seek(opts.at);
        if (opts.autoplay) void el.play().catch(() => {});
        return;
      }
      pendingSeek.current = opts.at ?? null;
      autoplayRef.current = Boolean(opts.autoplay);
      setDuration(ep.durationSec);
      setEpisode(ep);
    },
    [episode, seek],
  );

  const clear = useCallback(() => {
    audioRef.current?.pause();
    setEpisode(null);
    setRoomOpen(false);
  }, []);

  /** Oynatıcı ↔ oda geçişi: destekleyen tarayıcıda kapak görünüm geçişiyle büyür. */
  const transitionRoom = useCallback((next: boolean) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const focusAfter = () =>
      window.setTimeout(() => {
        const target = next ? document.getElementById('oda-baslik') : document.querySelector<HTMLElement>('[data-dock-open]');
        target?.focus();
      }, 0);
    if (!document.startViewTransition || reduce) {
      setRoomOpen(next);
      focusAfter();
      return;
    }
    const t = document.startViewTransition(() => flushSync(() => setRoomOpen(next)));
    void t.finished.finally(focusAfter);
  }, []);

  const setRate = useCallback((r: number) => setRateState(r), []);
  const cycleRate = useCallback(() => {
    setRateState((r) => {
      const i = RATES.indexOf(r as (typeof RATES)[number]);
      return RATES[(i + 1) % RATES.length];
    });
  }, []);
  const setVolume = useCallback((v: number) => setVolumeState(Math.min(1, Math.max(0, v))), []);

  // Sistem medya tuşları ve kilit ekranı
  useEffect(() => {
    if (!('mediaSession' in navigator) || !episode) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: episode.title, artist: 'Derkenar' });
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => play()],
      ['pause', () => pause()],
      ['seekbackward', () => skip(-10)],
      ['seekforward', () => skip(10)],
      ['seekto', (d) => d.seekTime !== undefined && seek(d.seekTime)],
    ];
    for (const [a, h] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(a, h);
      } catch {
        // desteklenmeyen eylem
      }
    }
  }, [episode, play, pause, skip, seek]);

  const value = useMemo<Player>(
    () => ({
      episode,
      playing,
      duration,
      rate,
      volume,
      peaks,
      roomOpen,
      load,
      clear,
      toggle,
      play,
      pause,
      seek,
      skip,
      cycleRate,
      setRate,
      setVolume,
      openRoom: () => transitionRoom(true),
      closeRoom: () => transitionRoom(false),
      getTime,
      subscribeTime,
    }),
    [episode, playing, duration, rate, volume, peaks, roomOpen, load, clear, toggle, play, pause, seek, skip, cycleRate, setRate, setVolume, getTime, subscribeTime, transitionRoom],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        src={episode?.audioUrl}
        preload="metadata"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          emitTime();
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
          el.playbackRate = rate;
          if (pendingSeek.current !== null) {
            el.currentTime = pendingSeek.current;
            pendingSeek.current = null;
          }
          if (autoplayRef.current) {
            autoplayRef.current = false;
            void el.play().catch(() => {});
          }
          emitTime();
        }}
        onTimeUpdate={emitTime}
        onSeeked={emitTime}
      />
    </Ctx.Provider>
  );
}

export function usePlayer(): Player {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePlayer, PlayerProvider içinde kullanılmalı.');
  return v;
}

/**
 * Oynatma konumu. `fps` ile yeniden çizim sıklığı sınırlanır (varsayılan saniyede 4);
 * söz satırı ve ilerleme çubuğu gibi akıcı olması gerekenler daha yüksek değer verir.
 */
export function useCurrentTime(fps = 4): number {
  const player = usePlayer();
  const last = useRef({ t: 0, at: 0 });
  const interval = 1000 / fps;
  return useSyncExternalStore(
    player.subscribeTime,
    () => {
      const now = performance.now();
      const t = player.getTime();
      if (now - last.current.at >= interval || Math.abs(t - last.current.t) > 1.5) {
        last.current = { t, at: now };
      }
      return last.current.t;
    },
    () => 0,
  );
}
