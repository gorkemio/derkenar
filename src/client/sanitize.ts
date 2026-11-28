import type DOMPurifyType from 'dompurify';

let domPurifyPromise: Promise<typeof DOMPurifyType> | null = null;

function loadDOMPurify(): Promise<typeof DOMPurifyType> {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

/**
 * OCR'nin çıkardığı SVG şemasını güvenle bir kaba yerleştirir (DOMPurify, yalnızca SVG profili).
 *
 * Temizlenen düğümler doğrudan DOM parçası olarak alınır. Metni XML olarak yeniden ayrıştırmak,
 * `xmlns` özniteliği olmayan SVG'leri ad alanı dışında bırakıp görünmez yapıyordu.
 */
export async function safeRenderSvg(container: HTMLElement, rawSvg: string): Promise<void> {
  const DOMPurify = await loadDOMPurify();
  const fragment = DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject'],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
    RETURN_DOM_FRAGMENT: true,
  });
  if (!container.isConnected) return;
  container.replaceChildren(fragment);
}
