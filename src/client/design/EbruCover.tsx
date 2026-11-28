import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { ebruBaseColor, type EbruPattern } from './ebru';
import { drawEbru, getEbru } from './ebruGpu';

const BUCKET = 16;

/**
 * Ebru kapak. Belge ya da bölüm kimliğinden üretilen ebru kâğıdı, sırt gölgesi ve
 * isteğe bağlı çift çizgili kâğıt etiket. Görüntü hazır olana kadar paletin zemin rengi görünür.
 *
 * `reveal`: kapak ilk kez gösterilirken son tarak hareketi canlandırılır ("taranma").
 */
export function EbruCover({
  seed,
  title,
  className,
  style,
  label = true,
  reveal = false,
  pattern,
  palette,
  rounded = true,
  shadow = true,
}: {
  seed: string;
  title?: string;
  className?: string;
  style?: CSSProperties;
  label?: boolean;
  reveal?: boolean;
  pattern?: EbruPattern;
  palette?: number;
  rounded?: boolean;
  shadow?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  // Boyutu izle; yeniden çizimi azaltmak için 16 piksellik adımlara yuvarla
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const w = Math.max(BUCKET, Math.ceil((r.width * dpr) / BUCKET) * BUCKET);
      const h = Math.max(BUCKET, Math.round((w * r.height) / r.width));
      setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let raf = 0;
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reveal && !reduce) {
      // Taranma: son hareket 0'dan 1'e, yaklaşık 1,1 saniyede (yumuşak bitiş)
      const start = performance.now();
      const duration = 1100;
      setReady(true);
      const frame = async (now: number) => {
        if (cancelled) return;
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - t) ** 3;
        const bmp = await drawEbru({ seed, width: size.w, height: size.h, progress: eased, pattern, palette });
        if (cancelled) return bmp.close();
        ctx.drawImage(bmp, 0, 0, size.w, size.h);
        bmp.close();
        if (t < 1) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    } else {
      void getEbru({ seed, width: size.w, height: size.h, pattern, palette }).then((bmp) => {
        if (cancelled) return;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0, size.w, size.h);
        setReady(true);
      });
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [size, seed, reveal, pattern, palette]);

  return (
    <div
      ref={boxRef}
      className={cn(
        'relative isolate aspect-[3/4] overflow-hidden [container-type:inline-size]',
        rounded && 'rounded-cover',
        shadow && 'shadow-cover',
        className,
      )}
      style={{ backgroundColor: ebruBaseColor(seed), ...style }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn(
          'absolute inset-0 size-full transition-opacity duration-(--dur-3) ease-out',
          ready ? 'opacity-100' : 'opacity-0',
        )}
      />
      {/* Sırt: sol kenarda hafif kıvrım gölgesi ve ışık çizgisi */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[8%] bg-[linear-gradient(90deg,rgb(0_0_0/0.28),rgb(0_0_0/0.06)_55%,rgb(255_255_255/0.07)_70%,transparent)]"
      />
      <span
        aria-hidden="true"
        className={cn('pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)]', rounded && 'rounded-cover')}
      />
      {label && title ? (
        <span className="absolute top-[22%] right-[11%] left-[16%] flex justify-center">
          <span className="relative block w-full bg-label-paper px-[7%] py-[8%] text-center shadow-[0_1px_2px_rgb(0_0_0/0.18)] outline outline-1 -outline-offset-[3px] outline-label-ink/55 ring-1 ring-label-ink/70">
            <span
              className="line-clamp-3 font-display leading-[1.06] font-[620] tracking-[-0.02em] text-balance break-words text-label-ink"
              style={{ fontSize: 'clamp(0.5rem, 8.2cqi, 1.5rem)', fontVariationSettings: '"wdth" 92' }}
            >
              {title}
            </span>
          </span>
        </span>
      ) : null}
    </div>
  );
}
