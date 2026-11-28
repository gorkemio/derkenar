import { useSyncExternalStore } from 'react';

/**
 * Adres çubuğuna bağlı küçük yönlendirici (hash tabanlı, geri tuşu çalışır).
 *   #/            → Raf
 *   #/b/:id       → Belge   (isteğe bağlı ?s=sayfa&p=blok: o paragrafa git)
 *   #/_kit        → Tasarım kiti (geliştirme)
 */
export type Route =
  | { name: 'shelf' }
  | { name: 'doc'; id: string; page?: number; block?: number }
  | { name: 'kit' };

function parse(hash: string): Route {
  const h = hash.replace(/^#/, '') || '/';
  if (h.startsWith('/_kit')) return { name: 'kit' };
  const m = h.match(/^\/b\/([^/?]+)(?:\?(.*))?$/);
  if (m) {
    const q = new URLSearchParams(m[2] ?? '');
    const page = Number(q.get('s'));
    const block = Number(q.get('p'));
    return {
      name: 'doc',
      id: decodeURIComponent(m[1]),
      page: Number.isFinite(page) && page > 0 ? page : undefined,
      block: q.has('p') && Number.isFinite(block) ? block : undefined,
    };
  }
  return { name: 'shelf' };
}

let current = typeof window === 'undefined' ? '' : window.location.hash;
const subs = new Set<() => void>();

function subscribe(cb: () => void) {
  subs.add(cb);
  const on = () => {
    current = window.location.hash;
    for (const s of subs) s();
  };
  window.addEventListener('hashchange', on);
  return () => {
    subs.delete(cb);
    window.removeEventListener('hashchange', on);
  };
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => current, () => '');
  return parse(hash);
}

export function hrefFor(route: Route): string {
  if (route.name === 'kit') return '#/_kit';
  if (route.name === 'doc') {
    const q = new URLSearchParams();
    if (route.page) q.set('s', String(route.page));
    if (route.block !== undefined) q.set('p', String(route.block));
    const qs = q.toString();
    return `#/b/${encodeURIComponent(route.id)}${qs ? `?${qs}` : ''}`;
  }
  return '#/';
}

export function navigate(route: Route, opts: { replace?: boolean } = {}) {
  const href = hrefFor(route);
  if (opts.replace) {
    window.history.replaceState(null, '', href);
    current = href;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = href;
  }
}
