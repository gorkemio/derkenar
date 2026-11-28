import { useCallback, useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';

function getSystemScheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredOverride(): ResolvedTheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyScheme(override: ResolvedTheme | null): ResolvedTheme {
  const resolved = override ?? getSystemScheme();
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = override ?? 'light dark';
    }
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}

/**
 * Two-state smart color-scheme toggle following modern-web-guidance `dark-mode-toggle`:
 * - Defaults to system preference (no stored value, meta="light dark").
 * - Toggling pins the opposite literal scheme only when it diverges from system;
 *   toggling back to match system removes the stored override instead of pinning it.
 * - Never retroactively strips a stored override when the OS schedule changes.
 */
export function useColorScheme() {
  const [override, setOverride] = useState<ResolvedTheme | null>(() => getStoredOverride());
  const [resolved, setResolved] = useState<ResolvedTheme>(() => applyScheme(getStoredOverride()));

  useEffect(() => {
    setResolved(applyScheme(override));
  }, [override]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      // Only update rendered state when following system; never delete a stored override
      if (getStoredOverride() === null) {
        setResolved(applyScheme(null));
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = getStoredOverride();
        setOverride(next);
        setResolved(applyScheme(next));
      }
    };

    mql.addEventListener('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mql.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    const currentRendered = override ?? getSystemScheme();
    const target: ResolvedTheme = currentRendered === 'dark' ? 'light' : 'dark';
    const system = getSystemScheme();

    const nextOverride: ResolvedTheme | null = target === system ? null : target;
    try {
      if (nextOverride === null) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextOverride);
      }
    } catch {
      // Apply in-memory even if storage is restricted
    }
    setOverride(nextOverride);
    setResolved(applyScheme(nextOverride));
  }, [override]);

  return {
    resolved,
    isPinned: override !== null,
    toggle,
  };
}
