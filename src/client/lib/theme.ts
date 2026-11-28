import { useCallback, useSyncExternalStore } from 'react';

/**
 * Derkenar teması: Gece (varsayılan, koyu), Kâğıt (açık), Sistem (işletim sistemini izler).
 *
 * Tercih `<meta name="color-scheme">` içeriğine yansıtılır (CSS bunu `color-scheme`e geri bağlar);
 * renkler `light-dark()` ile kendiliğinden çözülür. index.html'deki küçük satır içi betik ilk
 * boyamadan önce aynı şeyi yapar, böylece yanlış tema hiç görünmez.
 */
export type Theme = 'gece' | 'kagit' | 'sistem';
export type ThemeMode = 'gece' | 'kagit';
export type ReadingSize = 'kucuk' | 'orta' | 'buyuk';

const THEME_KEY = 'derkenar:tema';
const READING_KEY = 'derkenar:okuma';

function readStoredTheme(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'kagit' || v === 'sistem' ? v : 'gece';
  } catch {
    return 'gece';
  }
}

function readStoredReading(): ReadingSize {
  try {
    const v = localStorage.getItem(READING_KEY);
    return v === 'kucuk' || v === 'buyuk' ? v : 'orta';
  } catch {
    return 'orta';
  }
}

function systemIsDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(theme: Theme): ThemeMode {
  if (theme === 'sistem') return systemIsDark() ? 'gece' : 'kagit';
  return theme;
}

let currentTheme: Theme = typeof window === 'undefined' ? 'gece' : readStoredTheme();
let currentReading: ReadingSize = typeof window === 'undefined' ? 'orta' : readStoredReading();

function applyTheme(theme: Theme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme === 'kagit' ? 'light' : theme === 'sistem' ? 'light dark' : 'dark';
  // Geçiş dönemi: eski bileşenlerdeki `dark:` sınıfları için
  document.documentElement.classList.toggle('dark', resolveTheme(theme) === 'gece');
}

function applyReading(size: ReadingSize) {
  if (size === 'orta') delete document.documentElement.dataset.okuma;
  else document.documentElement.dataset.okuma = size;
}

const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystem = () => {
    if (currentTheme === 'sistem') applyTheme('sistem');
    cb();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) {
      currentTheme = readStoredTheme();
      applyTheme(currentTheme);
      cb();
    } else if (e.key === READING_KEY) {
      currentReading = readStoredReading();
      applyReading(currentReading);
      cb();
    }
  };
  mql.addEventListener('change', onSystem);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    mql.removeEventListener('change', onSystem);
    window.removeEventListener('storage', onStorage);
  };
}

export function setTheme(theme: Theme) {
  try {
    // Varsayılan Gece'dir; Gece seçilince kayıt silinir.
    if (theme === 'gece') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Depolama kapalıysa da tema bu oturumda uygulanır.
  }
  currentTheme = theme;
  applyTheme(theme);
  emit();
}

export function setReadingSize(size: ReadingSize) {
  try {
    if (size === 'orta') localStorage.removeItem(READING_KEY);
    else localStorage.setItem(READING_KEY, size);
  } catch {
    // yok say
  }
  currentReading = size;
  applyReading(size);
  emit();
}

function snapshot(): string {
  return `${currentTheme}|${resolveTheme(currentTheme)}|${currentReading}`;
}

/** Tema ve okuma boyutu; değişince bileşen yeniden çizilir. */
export function useAppearance() {
  const snap = useSyncExternalStore(subscribe, snapshot, () => 'gece|gece|orta');
  const [theme, mode, reading] = snap.split('|') as [Theme, ThemeMode, ReadingSize];
  return { theme, mode, reading, setTheme, setReadingSize };
}

/* ---------- Geçiş dönemi: eski bileşenler için iki durumlu arayüz (silinecek) ---------- */

export type ResolvedTheme = 'light' | 'dark';

export function useColorScheme() {
  const { mode } = useAppearance();
  const toggle = useCallback(() => setTheme(mode === 'gece' ? 'kagit' : 'gece'), [mode]);
  const resolved: ResolvedTheme = mode === 'gece' ? 'dark' : 'light';
  return { resolved, isPinned: true, toggle };
}
