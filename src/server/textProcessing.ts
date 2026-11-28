import type { DocumentPage } from '../shared/types.js';

export interface ExtractedDiagram {
  pageNumber: number;
  title: string;
  svgContent: string;
}

export interface ExtractedDocumentContent {
  pages: DocumentPage[];
  fullText: string;
  diagrams: ExtractedDiagram[];
}

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  content: string;
}

const SVG_REGEX = /<svg\b[^>]*>[\s\S]*?<\/svg>/gi;
const SVG_TITLE_REGEX = /<title[^>]*>([\s\S]*?)<\/title>/i;

function stripUnsafeSvgMarkup(svg: string): string {
  return svg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
}

export function extractSvgDiagrams(pages: readonly DocumentPage[]): ExtractedDocumentContent {
  const diagrams: ExtractedDiagram[] = [];
  let diagramCounter = 0;

  const cleanedPages: DocumentPage[] = pages.map((page) => {
    const cleanedText = page.text.replace(SVG_REGEX, (rawSvg) => {
      diagramCounter += 1;
      const titleMatch = rawSvg.match(SVG_TITLE_REGEX);
      const inferredTitle =
        titleMatch && titleMatch[1].trim().length > 0
          ? titleMatch[1].trim().slice(0, 120)
          : `Diyagram #${diagramCounter} (Sayfa ${page.page})`;

      diagrams.push({
        pageNumber: page.page,
        title: inferredTitle,
        svgContent: stripUnsafeSvgMarkup(rawSvg.trim()),
      });

      return `\n[${inferredTitle}]\n`;
    });

    return {
      ...page,
      text: cleanedText.replace(/\n{3,}/g, '\n\n').trim(),
    };
  });

  const fullText = cleanedPages
    .map((p) => (cleanedPages.length > 1 ? `--- Sayfa ${p.page} ---\n${p.text}` : p.text))
    .filter((t) => t.trim().length > 0)
    .join('\n\n');

  return {
    pages: cleanedPages,
    fullText,
    diagrams,
  };
}

function splitLongBlock(block: string, maxChars: number): string[] {
  if (block.length <= maxChars) return [block];

  const sentences = block
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        pieces.push(current);
        current = '';
      }
      // Hard-wrap very long unbroken text on whitespace when possible
      let remaining = sentence;
      while (remaining.length > maxChars) {
        let cut = remaining.lastIndexOf(' ', maxChars);
        if (cut < Math.floor(maxChars * 0.5)) cut = maxChars;
        pieces.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) current = remaining;
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) pieces.push(current);
      current = sentence;
    }
  }

  if (current) pieces.push(current);
  return pieces;
}

export function chunkPages(
  pages: readonly DocumentPage[],
  maxChars = 1000,
  overlapChars = 150,
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const normalized = page.text.replace(/\r\n/g, '\n').trim();
    if (!normalized) continue;

    const paragraphs = normalized
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .flatMap((p) => splitLongBlock(p, maxChars));

    let buffer = '';

    for (const para of paragraphs) {
      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (candidate.length <= maxChars) {
        buffer = candidate;
      } else {
        if (buffer) {
          chunks.push({
            chunkIndex: chunkIndex++,
            pageNumber: page.page,
            content: buffer,
          });
          const tail = overlapChars > 0 ? buffer.slice(-overlapChars).trim() : '';
          buffer = tail && tail.length + para.length + 2 <= maxChars ? `${tail}\n\n${para}` : para;
        } else {
          buffer = para;
        }
      }
    }

    if (buffer) {
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: page.page,
        content: buffer,
      });
    }
  }

  return chunks;
}

export function splitTextForTts(text: string, maxChars = 3600): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];
  return splitLongBlock(cleaned, maxChars);
}

export function sanitizeMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
