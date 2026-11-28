/**
 * Ebru motoru — her belge ve bölüm için kimliğinden türeyen, benzersiz bir ebru kâğıdı.
 *
 * Yöntem: Aubrey Jaffer'in matematiksel ebru dönüşümleri (https://people.csail.mit.edu/jaffer/Marbling/).
 * Tekneye boya damlatılır, sonra tarak/dalga/girdap hareketleri uygulanır. Her hareket
 * tersinir bir eşlemedir; görüntü, her piksel için hareketlerin TERSİ sondan başa uygulanıp
 * noktanın ilk hangi damlaya düştüğü bulunarak üretilir.
 *
 *  Damla (merkez C, yarıçap r):   P' = C + (P−C)·√(1 + r²/|P−C|²)
 *  Tarak (yön M, normal N):       P' = P + z·e^(−d/λ)·M,  d = tarak dişine dik uzaklık
 *  Dalga:                          P' = P + A·sin(ω·(P·N) + φ)·M
 *  Girdap (merkez C):              P' = C + R(a·e^(−r/ρ))·(P−C)
 *
 * Tarak, dalga ve girdabın tersi, kaymayı ters yönde uygulamaktır (dik uzaklık ya da yarıçap
 * hareket boyunca değişmez). Bu dosya saf TypeScript'tir: tarayıcıda Worker içinde, testte Node'da çalışır.
 */

export type EbruPattern = 'battal' | 'gelgit' | 'tarakli' | 'bulbul';

export interface EbruPalette {
  name: string;
  base: string;
  pigments: string[];
}

export const EBRU_PALETTES: readonly EbruPalette[] = [
  { name: 'Çivit ve sürh', base: '#ece2cd', pigments: ['#24407f', '#b23a26', '#d7a442', '#f3ecdf', '#17224a'] },
  { name: 'Gülbahar', base: '#f0e4d1', pigments: ['#c05a72', '#2e6c5c', '#e6c7a2', '#26385f', '#f6eee2'] },
  { name: 'Toprak', base: '#e5d6bc', pigments: ['#6a4830', '#b25f2e', '#d6a048', '#4e5a32', '#f1e6d2'] },
  { name: 'Lâciverd', base: '#14213f', pigments: ['#2e5ca6', '#9cbade', '#efe5d2', '#c8a348', '#8c3a2d'] },
  { name: 'Menekşe', base: '#eadfcf', pigments: ['#4c2e5b', '#8b6a9f', '#3d7a66', '#d6a340', '#f4ebdd'] },
];

export const EBRU_PATTERN_NAMES: Record<EbruPattern, string> = {
  battal: 'Battal',
  gelgit: 'Gelgit',
  tarakli: 'Taraklı',
  bulbul: 'Bülbül yuvası',
};

interface Drop {
  x: number;
  y: number;
  r: number;
  r2: number;
  color: number;
}

type Stroke =
  | { kind: 'comb'; mx: number; my: number; nx: number; ny: number; offset: number; spacing: number; z: number; lambda: number }
  | { kind: 'wave'; mx: number; my: number; nx: number; ny: number; amp: number; freq: number; phase: number }
  | { kind: 'swirl'; cx: number; cy: number; angle: number; radius: number };

export interface EbruRecipe {
  seed: string;
  aspect: number; // yükseklik / genişlik
  palette: EbruPalette;
  pattern: EbruPattern;
  drops: Drop[];
  strokes: Stroke[];
}

/* ---------------- Tohumlu rastgelelik ---------------- */

function hashString(s: string): number {
  // FNV-1a 32 bit
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- Tarif üretimi ---------------- */

function comb(angle: number, offset: number, spacing: number, z: number, lambda: number): Stroke {
  const mx = Math.cos(angle);
  const my = Math.sin(angle);
  return { kind: 'comb', mx, my, nx: -my, ny: mx, offset, spacing, z, lambda };
}

function wave(angle: number, amp: number, freq: number, phase: number): Stroke {
  const mx = Math.cos(angle);
  const my = Math.sin(angle);
  return { kind: 'wave', mx, my, nx: -my, ny: mx, amp, freq, phase };
}

/**
 * Tohumdan tarif üretir. Aynı tohum her zaman aynı ebruyu verir.
 * `options.pattern` ve `options.palette` örnek sayfası ve testler içindir.
 */
export function createRecipe(
  seed: string,
  options: { aspect?: number; pattern?: EbruPattern; palette?: number } = {},
): EbruRecipe {
  const aspect = options.aspect ?? 4 / 3;
  const h = hashString(seed);
  const rand = mulberry32(h);

  const palette = EBRU_PALETTES[options.palette ?? h % EBRU_PALETTES.length];
  const patterns: EbruPattern[] = ['battal', 'gelgit', 'tarakli', 'bulbul'];
  const pattern = options.pattern ?? patterns[(h >>> 8) % patterns.length];
  const nColors = palette.pigments.length;

  // 1) Boya serpme. Ebrucu gibi: her renk ayrı bir turda bütün yüzeye serpilir. Sonraki turlar
  //    öncekileri iter; ilk renkler taşların arasında ince damarlara sıkışır, son renk iri taş olur.
  const drops: Drop[] = [];
  const order = palette.pigments.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const passes = Math.min(nColors, pattern === 'battal' ? 4 : 4 + Math.floor(rand() * 2));
  const margin = 0.12;
  const areaW = 1 + margin * 2;
  const areaH = aspect + margin * 2;
  // Battal'da taşlar iri; desenli türlerde ince çizgiler için daha küçük ve çok damla
  const baseR = pattern === 'battal' ? 0.075 : 0.058;
  for (let p = 0; p < passes; p++) {
    const color = order[p % order.length];
    const r0 = baseR * (0.85 + rand() * 0.35) * (p === passes - 1 && pattern === 'battal' ? 1.15 : 1);
    // Damla sayısı: bu turun toplam alanı yüzeyin yaklaşık yarısı kadar olsun. Battal'ın son turu
    // yoğundur: taşlar birbirine değer, önceki renkler aralarındaki damarlara sıkışır.
    const coverage = pattern === 'battal' && p === passes - 1 ? 0.95 : 0.5;
    const count = Math.round((areaW * areaH * coverage) / (Math.PI * r0 * r0));
    const cell = Math.sqrt((areaW * areaH) / count);
    const cols = Math.ceil(areaW / cell);
    const rows = Math.ceil(areaH / cell);
    const passDrops: Drop[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (rand() > 0.92) continue; // ara sıra boşluk: düzenli ızgara hissi kalmasın
        const r = r0 * (0.6 + rand() * 0.75);
        passDrops.push({
          x: -margin + (col + rand()) * cell,
          y: -margin + (row + rand()) * cell,
          r,
          r2: r * r,
          color,
        });
      }
    }
    // Tur içinde sıra karışık olsun
    for (let i = passDrops.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [passDrops[i], passDrops[j]] = [passDrops[j], passDrops[i]];
    }
    drops.push(...passDrops);
  }

  // 2) Hareketler
  const strokes: Stroke[] = [];
  const tilt = (rand() - 0.5) * 0.18; // hafif eğim: elle yapılmış hissi
  if (pattern === 'battal') {
    strokes.push(wave(Math.PI / 2 + tilt, 0.004 + rand() * 0.004, 4 + rand() * 3, rand() * Math.PI * 2));
  } else {
    // Gelgit: yatay yönde bir gidip bir gelen iri tarak
    const spacing = 0.13 + rand() * 0.07;
    const z = 0.1 + rand() * 0.06;
    const lambda = 0.022 + rand() * 0.014;
    const off = rand() * spacing;
    strokes.push(comb(0 + tilt, off, spacing, z, lambda));
    strokes.push(comb(Math.PI + tilt, off + spacing / 2, spacing, z, lambda));
    if (pattern === 'tarakli') {
      // Taraklı: dik yönde ince tarak
      const fine = 0.034 + rand() * 0.018;
      strokes.push(comb(Math.PI / 2 + tilt * 0.5, rand() * fine, fine, 0.038 + rand() * 0.02, 0.009 + rand() * 0.004));
    } else if (pattern === 'bulbul') {
      // Bülbül yuvası: ızgaraya dizilmiş, dönüş yönü değişen girdaplar
      const cols = 2;
      const rows = aspect > 1.2 ? 3 : 2;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const dir = (row + col) % 2 === 0 ? 1 : -1;
          strokes.push({
            kind: 'swirl',
            cx: (col + 0.5) / cols + (rand() - 0.5) * 0.06,
            cy: ((row + 0.5) / rows) * aspect + (rand() - 0.5) * 0.06,
            angle: dir * (4.2 + rand() * 2.2),
            radius: 0.11 + rand() * 0.04,
          });
        }
      }
    } else {
      strokes.push(wave(Math.PI / 2, 0.01 + rand() * 0.012, 7 + rand() * 5, rand() * Math.PI * 2));
    }
  }

  return { seed, aspect, palette, pattern, drops, strokes };
}

/* ---------------- Görüntüleme ---------------- */

function hexToRgb(hex: string): [number, number, number] {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

const RIM = 16;
const RIM_INNER = 0.86; // (1 − halka kalınlığı)²

/** Bir rengin kenar halkası tonu: açık renkler koyulaşır, koyu renkler açılır. */
export function rimColor(rgb: [number, number, number], base: [number, number, number]): [number, number, number] {
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum < 0.22) return [rgb[0] * 0.6 + base[0] * 0.4, rgb[1] * 0.6 + base[1] * 0.4, rgb[2] * 0.6 + base[2] * 0.4];
  return [rgb[0] * 0.62, rgb[1] * 0.62, rgb[2] * 0.62];
}

/** Bir noktanın, bütün hareketler geri alındığında hangi boyaya düştüğünü bulur (-1 = zemin). */
function sampleColor(recipe: EbruRecipe, px: number, py: number, progress: number): number {
  let x = px;
  let y = py;
  const strokes = recipe.strokes;
  const last = strokes.length - 1;

  for (let i = last; i >= 0; i--) {
    const s = strokes[i];
    // Son hareket `progress` ile ölçeklenir: kapağın "taranarak" belirmesi için
    const k = i === last ? progress : 1;
    if (s.kind === 'comb') {
      let t = x * s.nx + y * s.ny - s.offset;
      t -= Math.floor(t / s.spacing) * s.spacing;
      const d = Math.min(t, s.spacing - t);
      const disp = k * s.z * Math.exp(-d / s.lambda);
      x -= disp * s.mx;
      y -= disp * s.my;
    } else if (s.kind === 'wave') {
      const t = x * s.nx + y * s.ny;
      const disp = k * s.amp * Math.sin(s.freq * Math.PI * 2 * t + s.phase);
      x -= disp * s.mx;
      y -= disp * s.my;
    } else {
      const dx = x - s.cx;
      const dy = y - s.cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const a = -k * s.angle * Math.exp(-r / s.radius);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      x = s.cx + dx * ca - dy * sa;
      y = s.cy + dx * sa + dy * ca;
    }
  }

  const drops = recipe.drops;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    const dx = x - d.x;
    const dy = y - d.y;
    const dist2 = dx * dx + dy * dy;
    // Damlanın kenarındaki ince halka ("öd" çizgisi): +RIM ile işaretlenir
    if (dist2 <= d.r2) return dist2 > d.r2 * RIM_INNER ? d.color + RIM : d.color;
    const f = Math.sqrt(1 - d.r2 / dist2);
    x = d.x + dx * f;
    y = d.y + dy * f;
  }
  return -1;
}

export interface EbruImage {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  /** Alan payına göre sıralı renkler (en baskın önce), zemin dahil. */
  dominant: string[];
}

/**
 * Tarifi `width × height` piksellik RGBA görüntüye çevirir.
 * `ss` örnekleme (kenar yumuşatma) çarpanıdır; 2 → piksel başına 4 örnek.
 */
export function renderEbru(
  recipe: EbruRecipe,
  width: number,
  height: number,
  options: { ss?: number; progress?: number } = {},
): EbruImage {
  const ss = Math.max(1, Math.min(3, Math.round(options.ss ?? 2)));
  const progress = options.progress ?? 1;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const colors = recipe.palette.pigments.map(hexToRgb);
  const base = hexToRgb(recipe.palette.base);
  const rims = colors.map((c) => rimColor(c, base));
  const counts = new Array(colors.length + 1).fill(0);

  // Normalize koordinat: genişlik 1, yükseklik `aspect`. Görüntü oranı farklıysa ortalanarak kırpılır.
  const viewAspect = height / width;
  let scale: number;
  let ox = 0;
  let oy = 0;
  if (viewAspect > recipe.aspect) {
    scale = recipe.aspect / height;
    ox = (1 - width * scale) / 2;
  } else {
    scale = 1 / width;
    oy = (recipe.aspect - height * scale) / 2;
  }

  const inv = 1 / (ss * ss);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = ox + (i + (sx + 0.5) / ss) * scale;
          const y = oy + (j + (sy + 0.5) / ss) * scale;
          const raw = sampleColor(recipe, x, y, progress);
          const isRim = raw >= RIM;
          const c = isRim ? raw - RIM : raw;
          const rgb = c < 0 ? base : isRim ? rims[c] : colors[c];
          counts[c + 1]++;
          r += rgb[0];
          g += rgb[1];
          b += rgb[2];
        }
      }
      const o = (j * width + i) * 4;
      pixels[o] = r * inv;
      pixels[o + 1] = g * inv;
      pixels[o + 2] = b * inv;
      pixels[o + 3] = 255;
    }
  }

  const all = [recipe.palette.base, ...recipe.palette.pigments];
  const dominant = all
    .map((hex, idx) => ({ hex, n: counts[idx] }))
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((c) => c.hex);

  return { width, height, pixels, dominant };
}

/** Kısa yol: tohumdan doğrudan görüntü. */
export function renderEbruFromSeed(
  seed: string,
  width: number,
  height: number,
  options: { ss?: number; progress?: number; aspect?: number; pattern?: EbruPattern; palette?: number } = {},
): EbruImage {
  const recipe = createRecipe(seed, { aspect: options.aspect ?? height / width, pattern: options.pattern, palette: options.palette });
  return renderEbru(recipe, width, height, options);
}

/** Kapak yüklenene kadar gösterilecek zemin rengi (eşzamanlı, ucuz). */
export function ebruBaseColor(seed: string): string {
  return EBRU_PALETTES[hashString(seed) % EBRU_PALETTES.length].base;
}

/** Bir rengin algısal parlaklığı (0–1); kapak üstü yazı/etiket kararları için. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
