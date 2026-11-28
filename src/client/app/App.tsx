import { lazy, Suspense, useEffect, useState } from 'react';
import { Dialog, DialogContent } from '@/ui/dialog';
import { Kbd } from '@/ui/kbd';
import { Toaster } from '@/ui/toaster';
import { TooltipProvider } from '@/ui/tooltip';
import { CommandMenu } from '../features/command/CommandMenu';
import { ImportProvider } from '../features/import/ImportProvider';
import { Shelf } from '../features/library/Shelf';
import { PlayerProvider } from '../features/listen/PlayerProvider';
import { Room } from '../features/listen/Room';
import { DocumentRoute } from '../features/reader/DocumentView';
import { useRoute } from './router';
import { LibraryProvider } from './store';

const Kit = import.meta.env.DEV ? lazy(() => import('../features/kit/Kit')) : null;

const SHORTCUTS: Array<[string[], string]> = [
  [['⌘', 'K'], 'Komut paleti, arama'],
  [['/'], 'Kenara sor (belgede)'],
  [['?'], 'Bu liste'],
  [['boşluk'], 'Oynat, duraklat (odada)'],
  [['←', '→'], '5 saniye geri, ileri (dalga formunda)'],
  [['esc'], 'Odayı küçült, pencereyi kapat'],
];

function Shortcuts() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '?' && !t.closest('input, textarea, [contenteditable="true"]')) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent title="Kısayollar" className="w-[min(24rem,calc(100vw-2rem))] p-5">
        <dl className="mt-4 flex flex-col gap-2.5">
          {SHORTCUTS.map(([keys, label]) => (
            <div key={label} className="flex items-center justify-between gap-4 text-ui">
              <dt className="text-ink-2">{label}</dt>
              <dd className="flex gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

function Screens() {
  const route = useRoute();
  if (route.name === 'doc') return <DocumentRoute key={route.id} id={route.id} page={route.page} block={route.block} />;
  if (route.name === 'kit' && Kit) {
    return (
      <Suspense fallback={null}>
        <Kit />
      </Suspense>
    );
  }
  return <Shelf />;
}

/** Derkenar kabuğu: rotalar ve uygulama genelindeki sağlayıcılar. */
export function App() {
  return (
    <TooltipProvider>
      <LibraryProvider>
        <PlayerProvider>
          <ImportProvider>
            <Screens />
            <Room />
            <CommandMenu />
            <Shortcuts />
            <Toaster />
          </ImportProvider>
        </PlayerProvider>
      </LibraryProvider>
    </TooltipProvider>
  );
}
