import { CaretDown, Check, DotsThree, MagnifyingGlass, Plus, Trash } from '@phosphor-icons/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { EBRU_PALETTES, EBRU_PATTERN_NAMES, type EbruPattern } from '@/design/ebru';
import { EbruCover } from '@/design/EbruCover';
import { Lockup, Mark, type MarkVariant } from '@/design/Mark';
import { useAppearance, type Theme } from '@/lib/theme';
import { Button } from '@/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/ui/dialog';
import { PauseGlyph, PlayGlyph, SkipGlyph } from '@/ui/glyphs';
import { Kbd } from '@/ui/kbd';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/ui/menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import { Segmented } from '@/ui/segmented';
import { Toaster } from '@/ui/toaster';
import { Tip, TooltipProvider } from '@/ui/tooltip';

const TITLES = [
  'Hafta 5 — Transformer ve RAG',
  'Organik Kimya: Alkenler',
  'Osmanlı Diplomatikası',
  'Lineer Cebir Özeti',
  'Makroekonomi Final Notları',
  'Hücre Biyolojisi',
  'Termodinamiğin Yasaları',
  'Tanzimat Edebiyatı',
  'Veri Yapıları ve Algoritmalar',
  'Anayasa Hukuku',
  'Mikrobiyoloji Laboratuvarı',
  'Sinyaller ve Sistemler',
  'Felsefeye Giriş',
  'İstatistik II: Regresyon',
  'Sanat Tarihi: Barok',
  'Ders Notu, 12 Mart',
  'Kuantum Mekaniği I',
  'Pazarlama Yönetimi',
  'Biyokimya: Enzimler',
  'Divan Şiiri Okumaları',
  'Elektrik Devreleri',
  'Sosyolojiye Giriş',
  'Farmakoloji Özeti',
  'Bilgisayar Ağları',
];

const PATTERNS: EbruPattern[] = ['battal', 'gelgit', 'tarakli', 'bulbul'];

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-rule pt-8 md:grid-cols-[12rem_minmax(0,1fr)]">
      <header>
        <h2 className="text-ui font-medium text-ink">{title}</h2>
        {note ? <p className="mt-1 text-meta text-ink-3 pretty">{note}</p> : null}
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="size-9 shrink-0 rounded-[6px] shadow-[inset_0_0_0_1px_var(--rule)]" style={{ background: `var(${varName})` }} />
      <span className="min-w-0">
        <span className="block text-ui text-ink">{name}</span>
        <span className="block text-meta text-ink-3">{varName}</span>
      </span>
    </div>
  );
}

export default function Kit() {
  const { theme, mode, setTheme } = useAppearance();
  const [variant, setVariant] = useState<MarkVariant>('a');
  const [playing, setPlaying] = useState(false);
  const [model, setModel] = useState('gemma');

  return (
    <TooltipProvider>
      <div className="min-h-dvh">
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-10 sm:px-10">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <Lockup variant={variant} className="text-[1.375rem]" />
            <div className="flex items-center gap-3">
              <span className="text-meta text-ink-3">Kontrol noktası 1 · tasarım kiti</span>
              <Segmented<Theme>
                label="Tema"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: 'gece', label: 'Gece' },
                  { value: 'kagit', label: 'Kâğıt' },
                  { value: 'sistem', label: `Sistem (${mode === 'gece' ? 'Gece' : 'Kâğıt'})` },
                ]}
              />
            </div>
          </header>

          <div className="grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
            <h1 className="display text-display text-ink">
              Ders notlarını oku, <span className="text-mark">sorgula</span>, dinle.
            </h1>
            <p className="max-w-xs text-body text-ink-2 pretty">
              Belge sahnede kalır; sorular, yanıtlar ve notlar sayfanın kenarına düşer. Her belgenin kendine ait bir ebru kapağı vardır.
            </p>
          </div>

          <Section title="İşaret" note="Dikey çevrilmiş paragraf işareti (¶): kenara düşülen not, çift gövdeli bir d.">
            <div className="grid gap-4 sm:grid-cols-3">
              {(['a', 'b', 'c'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVariant(v)}
                  aria-pressed={variant === v}
                  className="group flex cursor-pointer flex-col gap-5 rounded-float border border-rule p-5 text-left transition-colors hover:border-rule-strong aria-pressed:border-mark"
                >
                  <div className="flex items-end gap-5 text-ink">
                    <Mark variant={v} className="size-24" />
                    <Mark variant={v} className="size-8" />
                    <Mark variant={v} className="size-4" />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ui text-ink">
                      {v === 'a' ? 'A · Geometrik' : v === 'b' ? 'B · Kalem' : 'C · Simge'}
                    </span>
                    {variant === v ? <Check size={16} className="text-mark" /> : null}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-8">
              <Lockup variant={variant} className="text-[2.75rem]" />
              <Lockup variant={variant} className="text-[1.125rem]" />
            </div>
          </Section>

          <Section title="Yazı" note="Başlık: Bricolage Grotesque. Arayüz: Instrument Sans. Okuma: Literata.">
            <div className="grid gap-10">
              <div className="grid gap-3">
                <p className="font-display text-h1 font-[640] tracking-[-0.03em] text-ink balance">Geri getirme destekli üretim</p>
                <p className="font-read text-h2 font-semibold tracking-[-0.01em] text-ink">1. Transformer mimarisi ve öz-dikkat</p>
                <p className="font-ui text-h3 font-semibold text-ink">Matryoshka gömme ve maliyet dengesi</p>
              </div>
              <div className="read max-w-(--measure) text-ink pretty">
                <p>
                  RAG yaklaşımı, dil modellerinin halüsinasyon riskini azaltmak için yanıt üretmeden önce harici bilgi tabanından ilgili belgeleri çeker.{' '}
                  <mark className="rounded-[2px] bg-mark-wash text-inherit">İki aşamalı aramada önce gömme modeliyle en yakın 20 aday parça bulunur,</mark>
                  <sup className="ml-0.5 font-ui text-[0.65em] font-semibold text-mark">a</sup> ardından yeniden sıralayıcı en alakalı beş kaynağı seçer.
                  Çağdaş, ölçülü, ığdır, şöyle, İstanbul, Üsküdar, ğ ü ş ı ö ç İ Ğ Ü Ş Ö Ç.
                </p>
                <p className="mt-4 italic text-ink-2">RAG halüsinasyonu gerçekten azaltır mı, yoksa yalnızca kaynağı mı gösterir?</p>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 text-ink-2">
                <span className="text-body">Arayüz 15 · Gövde</span>
                <span className="text-ui">Arayüz 13 · Denetim</span>
                <span className="text-meta">Arayüz 12 · Künye</span>
                <span className="tnum text-ui">0:42 / 1:10 · 12 sayfa · 3 şekil</span>
              </div>
            </div>
          </Section>

          <Section title="Renk" note="Tek vurgu: işaret. Kâğıt'ta sürh, Gece'de altın. Sesler dört ebru pigmentiyle tanınır.">
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              <Swatch name="Zemin" varName="--paper" />
              <Swatch name="Yükselti" varName="--raised" />
              <Swatch name="Çukur" varName="--sunken" />
              <Swatch name="Çizgi" varName="--rule-strong" />
              <Swatch name="Mürekkep" varName="--ink" />
              <Swatch name="İkincil" varName="--ink-2" />
              <Swatch name="Üçüncül" varName="--ink-3" />
              <Swatch name="İşaret" varName="--mark" />
              <Swatch name="Deniz · çivit" varName="--deniz" />
              <Swatch name="Ece · gülbahar" varName="--ece" />
              <Swatch name="Emre · zümrüt" varName="--emre" />
              <Swatch name="Kaan · zırnık" varName="--kaan" />
            </div>
          </Section>

          <Section title="Bileşenler">
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="md">
                  <Plus /> Yeni kaynak
                </Button>
                <Button variant="secondary">Bölüm oluştur</Button>
                <Button variant="ghost">
                  <MagnifyingGlass /> Ara
                </Button>
                <Button variant="quiet">Örnek notla dene</Button>
                <Button variant="danger" size="sm">
                  <Trash /> Sil
                </Button>
                <Tip label="Daha fazla" keys={['⌘', 'K']}>
                  <Button variant="ghost" size="icon" aria-label="Daha fazla">
                    <DotsThree size={18} weight="bold" />
                  </Button>
                </Tip>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Segmented
                  label="Uzunluk"
                  value="kisa"
                  onChange={() => {}}
                  options={[
                    { value: 'kisa', label: '~1 dk' },
                    { value: 'orta', label: '~3 dk' },
                  ]}
                />
                <Menu>
                  <MenuTrigger asChild>
                    <Button variant="ghost" size="sm">
                      {model === 'gemma' ? 'Hızlı' : 'Derin'} <CaretDown size={12} />
                    </Button>
                  </MenuTrigger>
                  <MenuContent align="start">
                    <MenuLabel>Yanıt modeli</MenuLabel>
                    <MenuRadioGroup value={model} onValueChange={setModel}>
                      <MenuRadioItem value="gemma">Hızlı · gemma-4-31b</MenuRadioItem>
                      <MenuRadioItem value="glm">Derin akıl yürütme · glm-5.3</MenuRadioItem>
                    </MenuRadioGroup>
                    <MenuSeparator />
                    <MenuItem>Model hakkında</MenuItem>
                  </MenuContent>
                </Menu>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="font-read text-[0.95rem]">
                      Aa
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 p-3">
                    <p className="mb-2 text-meta text-ink-3">Okuma</p>
                    <Segmented
                      label="Okuma boyutu"
                      value="orta"
                      onChange={() => {}}
                      options={[
                        { value: 'kucuk', label: 'A' },
                        { value: 'orta', label: 'A' },
                        { value: 'buyuk', label: 'A' },
                      ]}
                    />
                  </PopoverContent>
                </Popover>
                <span className="flex items-center gap-1.5 text-meta text-ink-3">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd> komutlar
                </span>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="secondary" size="sm">
                      Pencere aç
                    </Button>
                  </DialogTrigger>
                  <DialogContent title="Kaynak ekle" description="Metin ve şemalar çıkarılır, Türkçe anlamsal dizine eklenir." className="p-5">
                    <div className="mt-5 flex justify-end gap-2">
                      <Button variant="ghost">Vazgeç</Button>
                      <Button variant="primary">Yükle</Button>
                    </div>
                  </DialogContent>
                </Dialog>
                <Button variant="secondary" size="sm" onClick={() => toast('Kaynak eklendi', { description: 'Hafta 5 — Transformer ve RAG · 12 sayfa' })}>
                  Bildirim
                </Button>
              </div>
              <div className="flex flex-col gap-2 text-ui">
                <span className="sheen font-medium">Kaynaklar aranıyor</span>
                <span className="text-danger">EVREN'e ulaşılamadı. Bağlantını kontrol edip yeniden dene.</span>
              </div>
            </div>
          </Section>

          <Section title="Malzeme" note="Kenar notu ve yüzen oynatıcı. Gece'de buzlu cam, Kâğıt'ta düz kâğıt.">
            <div className="relative grid min-h-80 gap-0 overflow-hidden rounded-float border border-rule md:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="read p-8 text-ink pretty">
                <p className="mb-3 font-ui text-meta text-ink-3">s. 1</p>
                <p>
                  <span className="rounded-[2px] bg-mark-wash">İki aşamalı aramada önce gömme modeliyle en yakın 20 aday parça bulunur,</span> ardından yeniden sıralayıcı
                  en alakalı 5 kaynağı seçer.
                </p>
              </div>
              <aside className="border-l border-rule p-6">
                <div className="flex gap-3">
                  <span className="mt-0.5 font-ui text-meta font-semibold text-mark tnum">1</span>
                  <div className="min-w-0">
                    <p className="font-read text-[1rem] leading-snug italic text-ink">RAG halüsinasyonu nasıl azaltır?</p>
                    <p className="mt-2 text-body leading-relaxed text-ink-2 pretty">
                      Model yalnızca kendi hafızasına güvenmez; önce belgeden ilgili parçaları çeker ve yanıtı bu parçalara dayandırır
                      <sup className="ml-0.5 cursor-pointer font-semibold text-mark">a</sup>.
                    </p>
                    <p className="mt-2 text-meta text-ink-3">a · s. 1, 2. paragraf</p>
                  </div>
                </div>
              </aside>
              <div className="absolute bottom-4 left-1/2 flex w-[min(30rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 overflow-hidden rounded-full border border-float-border bg-float py-1.5 pr-4 pl-1.5 shadow-float backdrop-blur-xl">
                <EbruCover seed="kit-bolum" label={false} className="w-8 shrink-0 rounded-full!" rounded={false} shadow={false} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ui font-medium text-ink">Transformer ve RAG dünyası</p>
                  <p className="truncate text-meta text-ink-3">
                    <span className="text-deniz">Deniz</span> · Selam Emre, bugün yapay zekânın kalbine bakıyoruz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? 'Duraklat' : 'Oynat'}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95"
                >
                  {playing ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
                </button>
                <span className="tnum shrink-0 text-meta text-ink-3">0:42 / 1:10</span>
                <span className="absolute inset-x-6 bottom-0 h-px bg-rule">
                  <span className="block h-full w-[58%] bg-mark" />
                </span>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-4 text-ink-2">
              <SkipGlyph direction="back" />
              <SkipGlyph direction="forward" />
            </div>
          </Section>

          <Section title="Ebru" note="Kapaklar belge kimliğinden üretilir. İlk 20'si dört desen × beş palet, son dördü rastgele tohum.">
            <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-6">
              {TITLES.map((title, i) => {
                const fixed = i < 20;
                const pattern = fixed ? PATTERNS[i % 4] : undefined;
                const palette = fixed ? Math.floor(i / 4) % 5 : undefined;
                return (
                  <figure key={title} className="flex flex-col gap-2.5">
                    <EbruCover seed={`kit-${title}`} title={title} pattern={pattern} palette={palette} />
                    <figcaption className="text-meta text-ink-3">
                      {fixed ? `${EBRU_PALETTES[palette!].name} · ${EBRU_PATTERN_NAMES[pattern!]}` : 'Rastgele tohum'}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </Section>
        </div>
        <Toaster />
      </div>
    </TooltipProvider>
  );
}
