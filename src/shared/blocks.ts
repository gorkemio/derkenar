/**
 * Sayfa metnini bloklara (başlık, paragraf, alıntı, liste) ayırır.
 *
 * Okuyucu sayfayı bu bloklarla dizer; sunucu da arama sonuçlarının hangi bloklara denk
 * geldiğini aynı fonksiyonla bulur. Böylece bir atıf, okuyucudaki doğru paragrafı işaretler.
 * Blok kimliği: sayfa numarası + sayfa içindeki sıra (0'dan başlar).
 */

export type TextBlock =
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'p'; text: string };

export function parseBlocks(raw: string): TextBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: TextBlock[] = [];
  let paraBuf: string[] = [];

  const flushParagraph = () => {
    if (paraBuf.length === 0) return;
    blocks.push({ kind: 'p', text: paraBuf.join(' ').trim() });
    paraBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      flushParagraph();
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushParagraph();
      blocks.push({ kind: 'h3', text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushParagraph();
      blocks.push({ kind: 'h2', text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushParagraph();
      blocks.push({ kind: 'h1', text: trimmed.slice(2).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph();
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', text: quoteLines.join(' ') });
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    paraBuf.push(trimmed);
    i += 1;
  }

  flushParagraph();
  return blocks;
}

/** Bloğun düz metni (biçim işaretleri olmadan). */
export function blockText(block: TextBlock): string {
  const raw = 'items' in block ? block.items.join(' ') : block.text;
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*(?:[-*•]|\d+\.)\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('tr');
}

/**
 * Bir metin parçasının (ör. arama sonucu) sayfadaki hangi bloklarla örtüştüğünü bulur.
 * Bir blok, başından ya da sonundan alınan kısa bir parçası metinde geçiyorsa (ya da metin
 * bloğun içindeyse) eşleşmiş sayılır. Sıralı blok indeksleri döner.
 */
export function blocksForPassage(pageText: string, passage: string): number[] {
  const hay = normalize(passage);
  if (!hay) return [];
  const blocks = parseBlocks(pageText);
  const out: number[] = [];
  blocks.forEach((b, i) => {
    const t = normalize(blockText(b));
    if (!t) return;
    const probe = 48;
    const head = t.slice(0, probe);
    const tail = t.slice(-probe);
    if (hay.includes(head) || hay.includes(tail) || t.includes(hay.slice(0, probe))) out.push(i);
  });
  return out;
}
