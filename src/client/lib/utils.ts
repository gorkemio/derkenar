import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * Derkenar'ın özel yazı boyutları (text-meta, text-ui…) tailwind-merge'e tanıtılır; aksi hâlde
 * renk sanılıp `text-ink-3` gibi renk sınıflarıyla çakıştığında silinirler.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['meta', 'ui', 'body', 'read', 'h1', 'h2', 'h3', 'display'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
