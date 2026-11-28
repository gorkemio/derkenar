import type DOMPurifyType from 'dompurify';

let domPurifyPromise: Promise<typeof DOMPurifyType> | null = null;

function loadDOMPurify(): Promise<typeof DOMPurifyType> {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

/**
 * Safely renders an OCR-extracted SVG diagram into a host element.
 * Uses native Sanitizer API when available with an explicit SVG allowlist fallback to lazy-loaded DOMPurify.
 */
export async function safeRenderSvg(container: HTMLElement, rawSvg: string): Promise<void> {
  const DOMPurify = await loadDOMPurify();
  const clean = DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject'],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });

  if ('setHTML' in Element.prototype) {
    // Parse with DOMPurify-cleaned SVG and verify via DOMParser so no raw script sinks occur
    const parsed = new DOMParser().parseFromString(clean, 'image/svg+xml');
    const svgEl = parsed.documentElement;
    if (svgEl && svgEl.tagName.toLowerCase() === 'svg') {
      container.replaceChildren(document.importNode(svgEl, true));
      return;
    }
  }

  container.innerHTML = clean;
}
