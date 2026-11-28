import {
  BookOpen,
  CornerDownLeft,
  FileText,
  Headphones,
  MessagesSquare,
  Moon,
  Plus,
  Shapes,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useState } from 'react';
import type { CenterTab } from '@/App';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import type { ResolvedTheme } from '@/lib/theme';
import type { DocumentDetail, DocumentSummary } from '../../shared/types.js';

interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: DocumentSummary[];
  selectedDoc: DocumentDetail | null;
  studioOpen: boolean;
  resolvedTheme: ResolvedTheme;
  onSelectDoc: (id: string) => void;
  onSelectTab: (tab: CenterTab) => void;
  onAsk: (question: string) => void;
  onUpload: () => void;
  onToggleStudio: () => void;
  onToggleTheme: () => void;
}

export function CommandMenu({
  open,
  onOpenChange,
  documents,
  selectedDoc,
  studioOpen,
  resolvedTheme,
  onSelectDoc,
  onSelectTab,
  onAsk,
  onUpload,
  onToggleStudio,
  onToggleTheme,
}: CommandMenuProps) {
  const [query, setQuery] = useState('');

  const run = (fn: () => void) => {
    onOpenChange(false);
    setQuery('');
    fn();
  };

  const trimmed = query.trim();

  return (
    <CommandDialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setQuery('');
      }}
      title="Komut paleti"
      description="Belge arayın, soru sorun veya bir komut çalıştırın"
      showCloseButton={false}
      className="top-[18%] translate-y-0 rounded-xl border-border bg-popover shadow-[0_24px_64px_-16px_rgb(0_0_0/0.4)] sm:max-w-[560px]"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={selectedDoc ? `${selectedDoc.title} hakkında sor veya ara…` : 'Belge ara veya komut yaz…'}
      />
      <CommandList className="max-h-[min(420px,60vh)] p-1.5">
        {!(selectedDoc && trimmed.length > 2) ? (
          <CommandEmpty className="py-8 text-center text-[13px] text-muted-foreground">
            Sonuç yok.
          </CommandEmpty>
        ) : null}

        {selectedDoc && trimmed.length > 2 ? (
          <CommandGroup heading="Sor" forceMount>
            <CommandItem
              value={`ask ${trimmed}`}
              forceMount
              onSelect={() => run(() => onAsk(trimmed))}
            >
              <Sparkles className="text-accent" />
              <span className="truncate">
                “{trimmed}”
                <span className="text-muted-foreground"> · bu belgeye sor</span>
              </span>
              <CommandShortcut>
                <CornerDownLeft className="size-3.5" />
              </CommandShortcut>
            </CommandItem>
          </CommandGroup>
        ) : null}

        {documents.length > 0 ? (
          <CommandGroup heading="Belgeler">
            {documents.map((doc) => (
              <CommandItem
                key={doc.id}
                value={`doc ${doc.title} ${doc.filename}`}
                onSelect={() => run(() => onSelectDoc(doc.id))}
              >
                <FileText />
                <span className="truncate">{doc.title}</span>
                <span className="ml-auto shrink-0 font-mono text-2xs text-muted-foreground">
                  {doc.pageCount} sf
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {selectedDoc ? (
          <>
            <CommandSeparator className="my-1" />
            <CommandGroup heading="Görünüm">
              <CommandItem value="view okuyucu reader" onSelect={() => run(() => onSelectTab('reader'))}>
                <BookOpen />
                Okuyucu
              </CommandItem>
              <CommandItem value="view diyagramlar diagrams şema" onSelect={() => run(() => onSelectTab('diagrams'))}>
                <Shapes />
                Diyagramlar
              </CommandItem>
              <CommandItem value="view sohbet chat soru" onSelect={() => run(() => onSelectTab('qa'))}>
                <MessagesSquare />
                Ara &amp; Sor
              </CommandItem>
              <CommandItem value="studio stüdyo podcast ses" onSelect={() => run(onToggleStudio)}>
                <Headphones />
                {studioOpen ? 'Ses stüdyosunu kapat' : 'Ses stüdyosunu aç'}
              </CommandItem>
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator className="my-1" />
        <CommandGroup heading="Genel">
          <CommandItem value="upload kaynak ekle yükle" onSelect={() => run(onUpload)}>
            <Plus />
            Kaynak ekle
          </CommandItem>
          <CommandItem value="theme tema karanlık aydınlık" onSelect={() => run(onToggleTheme)}>
            {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
            {resolvedTheme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
          </CommandItem>
        </CommandGroup>
      </CommandList>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <kbd className="rounded border border-border px-1 font-mono">↑↓</kbd> gez
          <kbd className="ml-2 rounded border border-border px-1 font-mono">↵</kbd> seç
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className="rounded border border-border px-1 font-mono">esc</kbd> kapat
        </span>
      </div>
    </CommandDialog>
  );
}
