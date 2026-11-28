import { toast } from 'sonner';

/** Metni panoya kopyalar; yalnızca gerçekten kopyalandıysa "Kopyalandı" der. */
export async function copyText(text: string): Promise<void> {
  try {
    if (!navigator.clipboard) throw new Error('clipboard unavailable');
    await navigator.clipboard.writeText(text);
    toast('Kopyalandı');
  } catch {
    toast.error('Kopyalanamadı. Metni seçip elle kopyalayabilirsin.');
  }
}
