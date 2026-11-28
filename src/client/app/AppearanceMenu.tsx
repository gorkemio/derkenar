import { useAppearance, type ReadingSize, type Theme } from '@/lib/theme';
import { Button } from '@/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import { Segmented } from '@/ui/segmented';
import { Tip } from '@/ui/tooltip';

/** "Aa": tema (Gece, Kâğıt, Sistem) ve okuma boyutu. Kalıcı tema düğmesi yerine ayar yüzeyi. */
export function AppearanceMenu() {
  const { theme, mode, reading, setTheme, setReadingSize } = useAppearance();
  return (
    <Popover>
      <Tip label="Görünüm">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Görünüm ayarları" className="font-read text-[0.95rem] font-medium">
            Aa
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="w-72 p-3.5">
        <p className="mb-2 text-meta text-ink-3">Tema</p>
        <Segmented<Theme>
          label="Tema"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'gece', label: 'Gece' },
            { value: 'kagit', label: 'Kâğıt' },
            { value: 'sistem', label: 'Sistem', hint: `Şu an ${mode === 'gece' ? 'Gece' : 'Kâğıt'}` },
          ]}
        />
        {theme === 'sistem' ? <p className="mt-1.5 text-meta text-ink-3">Şu an {mode === 'gece' ? 'Gece' : 'Kâğıt'}</p> : null}
        <p className="mt-4 mb-2 text-meta text-ink-3">Okuma boyutu</p>
        <Segmented<ReadingSize>
          label="Okuma boyutu"
          value={reading}
          onChange={setReadingSize}
          options={[
            { value: 'kucuk', label: <span className="font-read text-[0.8rem]">A</span>, hint: 'Küçük' },
            { value: 'orta', label: <span className="font-read text-[0.95rem]">A</span>, hint: 'Orta' },
            { value: 'buyuk', label: <span className="font-read text-[1.15rem]">A</span>, hint: 'Büyük' },
          ]}
        />
      </PopoverContent>
    </Popover>
  );
}
