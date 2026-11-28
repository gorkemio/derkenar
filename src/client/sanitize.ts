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
const SVG_PURIFY_OPTIONS = {
  USE_PROFILES: { svg: true, svgFilters: true },
  // `image` ve `use` dış adreslerden içerik çekebilir (belgeyi açtığını üçüncü tarafa bildirir).
  FORBID_TAGS: ['script', 'foreignObject', 'image', 'use'],
  ALLOW_ARIA_ATTR: false,
  ALLOW_DATA_ATTR: false,
  KEEP_CONTENT: false,
};

export async function safeRenderSvg(container: HTMLElement, rawSvg: string): Promise<void> {
  const DOMPurify = await loadDOMPurify();
  const fragment = DOMPurify.sanitize(rawSvg, { ...SVG_PURIFY_OPTIONS, RETURN_DOM_FRAGMENT: true });
  if (!container.isConnected) return;
  container.replaceChildren(fragment);
}

/**
 * İndirilecek SVG dosyası için temizlenmiş metin. Ham OCR çıktısı, tarayıcıda açılınca
 * betik çalıştırabilecek öğeler içerebilir.
 */
export async function sanitizeSvgMarkup(rawSvg: string): Promise<string> {
  const DOMPurify = await loadDOMPurify();
  const fragment = DOMPurify.sanitize(rawSvg, { ...SVG_PURIFY_OPTIONS, RETURN_DOM_FRAGMENT: true });
  const svg = fragment.querySelector('svg');
  if (!svg) return '';
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new XMLSerializer().serializeToString(svg);
}
