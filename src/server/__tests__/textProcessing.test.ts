import { describe, expect, it } from 'vitest';
import {
  chunkPages,
  extractSvgDiagrams,
  sanitizeMarkdownForSpeech,
  splitTextForTts,
} from '../textProcessing.js';

describe('textProcessing', () => {
  it('extracts and sanitizes SVG diagrams while keeping page numbers intact', () => {
    const pages = [
      {
        page: 1,
        text: 'Giriş metni.\n<svg viewBox="0 0 100 100"><title>Sinir Ağı Akışı</title><script>alert(1)</script><rect onclick="evil()" width="10" height="10"/></svg>\nSonuç metni.',
      },
      {
        page: 2,
        text: 'İkinci sayfa.\n<svg><circle r="5"/></svg>',
      },
    ];

    const res = extractSvgDiagrams(pages);
    expect(res.diagrams).toHaveLength(2);
    expect(res.diagrams[0].title).toBe('Sinir Ağı Akışı');
    expect(res.diagrams[0].pageNumber).toBe(1);
    expect(res.diagrams[0].svgContent).not.toContain('<script>');
    expect(res.diagrams[0].svgContent).not.toContain('onclick');
    expect(res.diagrams[1].title).toBe('Diyagram #2 (Sayfa 2)');
    expect(res.pages[0].text).toContain('[Sinir Ağı Akışı]');
    expect(res.fullText).toContain('--- Sayfa 2 ---');
  });

  it('chunks Turkish pages with overlap and preserves page metadata', () => {
    const longParagraph = 'Türkiye yapay zeka ekosistemi hızla gelişmektedir. '.repeat(25).trim();
    const chunks = chunkPages(
      [
        { page: 1, text: longParagraph },
        { page: 2, text: 'Kısa ikinci sayfa notu.' },
      ],
      400,
      60,
    );

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.some((c) => c.pageNumber === 1)).toBe(true);
    expect(chunks[chunks.length - 1].pageNumber).toBe(2);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(400);
    }
  });

  it('splits TTS text below the 4096-character voxcpm2 limit and strips markdown', () => {
    const noisy = '# Başlık\n**Önemli** bir `kod` ve [bağlantı](https://example.com).';
    expect(sanitizeMarkdownForSpeech(noisy)).toBe('Başlık Önemli bir kod ve bağlantı.');

    const huge = 'Bu cümle sesli özet için uzun bir test metnidir. '.repeat(120);
    const parts = splitTextForTts(huge, 3600);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(3600);
    }
  });
});
