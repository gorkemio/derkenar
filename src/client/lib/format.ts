/** Saniyeyi "d:ss" biçimine çevirir (1:05). */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

const rtf = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' });

/** "az önce", "3 dakika önce", "dün", "12 Mart" */
export function relativeDate(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diff = (then - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'az önce';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 6) return rtf.format(Math.round(diff / 86400), 'day');
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

/** Belge künyesi: "12 sayfa · 3 şekil · 1 bölüm · 4 not" (sıfır olanlar atlanır, sayfa hep yazılır). */
export function docMeta(d: { pageCount: number; diagramCount: number; audioCount: number; noteCount?: number }): string {
  const parts = [`${d.pageCount} sayfa`];
  if (d.diagramCount) parts.push(`${d.diagramCount} şekil`);
  if (d.audioCount) parts.push(`${d.audioCount} bölüm`);
  if (d.noteCount) parts.push(`${d.noteCount} not`);
  return parts.join(' · ');
}

/** Atıf harfi: 0 → a, 1 → b … */
export function citeLetter(index: number): string {
  return String.fromCharCode(97 + (index % 26));
}

/** Kısa token gösterimi: 14.25 mn, 820 bin */
export function formatTokens(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mn`;
  if (n >= 1_000) return `${Math.round(n / 1_000).toLocaleString('tr-TR')} bin`;
  return n.toLocaleString('tr-TR');
}
