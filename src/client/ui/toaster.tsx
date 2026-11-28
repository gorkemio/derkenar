import { Toaster as Sonner } from 'sonner';
import { useAppearance } from '@/lib/theme';

/** Bildirimler: sol altta, yüzen malzemede, kısa ve sakin. */
export function Toaster() {
  const { mode } = useAppearance();
  return (
    <Sonner
      position="bottom-left"
      theme={mode === 'gece' ? 'dark' : 'light'}
      gap={8}
      offset={20}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-[22rem] items-start gap-2.5 rounded-float border border-float-border bg-float px-3.5 py-3 font-ui text-ui text-ink shadow-float backdrop-blur-xl',
          title: 'font-medium text-ink',
          description: 'mt-0.5 text-ink-2',
          icon: 'mt-0.5 text-ink-3',
          error: '[&_[data-icon]]:text-danger',
          success: '[&_[data-icon]]:text-ok',
          actionButton:
            'ml-auto shrink-0 cursor-pointer rounded-[5px] px-2 py-1 text-ui font-medium text-mark hover:bg-mark-wash',
          closeButton: 'text-ink-3',
        },
      }}
    />
  );
}
