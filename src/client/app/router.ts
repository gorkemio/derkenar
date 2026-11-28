import { useSyncExternalStore } from 'react';

/**
 * Adres çubuğuna bağlı küçük yönlendirici (hash tabanlı, geri tuşu çalışır).
 *   #/            → Raf
 *   #/b/:id       → Belge   (isteğe bağlı ?s=sayfa&p=blok: o paragrafa git)
 */
export type Route =
  | { name: 'shelf' }
  | { name: 'doc'; id: string; page?: number; block?: number };

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    // Bozuk "%" dizisi: olduğu gibi kullan (belge bulunamadı ekranı görünür, uygulama çökmez)
    return s;
  }
}

function parse(hash: string): Route {
  const h = hash.replace(/^#/, '') || '/';
  const m = h.match(/^\/b\/([^/?]+)(?:\?(.*))?$/);
  if (m) {
    const q = new URLSearchParams(m[2] ?? '');
    const page = Number(q.get('s'));
    const block = Number(q.get('p'));
    return {
      name: 'doc',
      id: safeDecode(m[1]),
      page: Number.isFinite(page) && page > 0 ? page : undefined,
      block: q.has('p') && Number.isFinite(block) ? block : undefined,
    };
  }
  return { name: 'shelf' };
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return parse(hash);
}

export function hrefFor(route: Route): string {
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
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = href;
  }
}
