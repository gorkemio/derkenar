import {
  BookOpen,
  ChevronRight,
  Command as CommandIcon,
  Headphones,
  MessagesSquare,
  Shapes,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { toast, Toaster } from 'sonner';
import { api, ClientApiError } from '@/api';
import { AudioDock } from '@/components/AudioDock';
import { CommandMenu } from '@/components/CommandMenu';
import { DocumentReader } from '@/components/DocumentReader';
import { EmptyState } from '@/components/EmptyState';
import { PodcastStudio, type PlaybackController } from '@/components/PodcastStudio';
import { SearchAndQA } from '@/components/SearchAndQA';
import { Sidebar } from '@/components/Sidebar';
import { UploadDialog } from '@/components/UploadDialog';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { buildFallbackPeaks, extractAudioPeaks } from '@/lib/audioPeaks';
import { useColorScheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import type {
  ApiStatus,
  AudioArtifact,
  DocumentDetail,
  DocumentSummary,
  OcrModel,
} from '../shared/types.js';

export type CenterTab = 'reader' | 'diagrams' | 'qa';

const PLAYBACK_RATES = [1, 1.25, 1.5, 2];

export function App() {
  const { resolved: resolvedTheme, toggle: toggleTheme } = useColorScheme();

  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
  const [audioItems, setAudioItems] = useState<AudioArtifact[]>([]);

  const [centerTab, setCenterTab] = useState<CenterTab>('reader');
  const [readerPage, setReaderPage] = useState(1);
  const [studioOpen, setStudioOpen] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 1280px)').matches,
  );
  const [uploadOpen, setUploadOpen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [acceptingTerms, setAcceptingTerms] = useState(false);
  const [uploadSeedFile, setUploadSeedFile] = useState<File | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);

  // Errors surface as toasts; components still call onError('') to "clear", which is a no-op.
  const setErrorMsg = useCallback((msg: string) => {
    if (msg) toast.error(msg, { id: msg });
  }, []);

  // Global persistent audio engine (survives view & document switches)
  const audioElRef = useRef<HTMLAudioElement>(null);
  const [activeAudio, setActiveAudio] = useState<AudioArtifact | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [volume, setVolumeState] = useState(0.9);
  const [peaks, setPeaks] = useState<number[]>(() => buildFallbackPeaks('derkenar', 72));
  const [decodingPeaks, setDecodingPeaks] = useState(false);

  const tabRefs = useRef<Record<CenterTab, HTMLButtonElement | null>>({
    reader: null,
    diagrams: null,
    qa: null,
  });

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await api.getStatus());
    } catch {
      // Transient status poll failure
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    const list = await api.listDocuments();
    setDocuments(list);
    setSelectedDocId((prev) => {
      if (prev && list.some((d) => d.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    void refreshStatus();
    void refreshDocuments().catch((err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Belgeler yüklenemedi.');
    });
  }, [refreshDocuments, refreshStatus, setErrorMsg]);

  // ⌘K / Ctrl+K opens the command palette from anywhere
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!selectedDocId) {
      setSelectedDoc(null);
      setAudioItems([]);
      return;
    }
    let cancelled = false;
    void Promise.all([api.getDocument(selectedDocId), api.listAudio(selectedDocId)])
      .then(([doc, audio]) => {
        if (cancelled) return;
        setSelectedDoc(doc);
        setAudioItems(audio);
        setReaderPage(doc.pages[0]?.page ?? 1);
        // Load first episode into idle player if nothing is currently playing
        setActiveAudio((curr) => {
          if (curr) return curr;
          return audio[0] ?? null;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Belge detayı alınamadı.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDocId, setErrorMsg]);

  // Decode real WAV waveform peaks whenever activeAudio changes
  useEffect(() => {
    if (!activeAudio) {
      setPeaks(buildFallbackPeaks('empty', 72));
      setDecodingPeaks(false);
      return;
    }
    setPeaks(buildFallbackPeaks(activeAudio.id, 72));
    setDecodingPeaks(true);
    const ac = new AbortController();

    void extractAudioPeaks(activeAudio.audioUrl, 72, ac.signal)
      .then((decoded) => {
        if (!ac.signal.aborted) setPeaks(decoded);
      })
      .catch(() => {
        // Fallback peaks already displayed
      })
      .finally(() => {
        if (!ac.signal.aborted) setDecodingPeaks(false);
      });

    return () => ac.abort();
  }, [activeAudio]);

  // Keep native HTMLAudioElement rate & volume in sync
  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate, activeAudio]);

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.volume = volume;
  }, [volume]);

  const selectAudio = useCallback((artifact: AudioArtifact | null, autoPlay = false) => {
    setActiveAudio(artifact);
    setCurrentTime(0);
    setDuration(artifact?.durationSec ?? 0);
    if (!artifact) {
      setPlaying(false);
      return;
    }
    if (autoPlay) {
      window.setTimeout(() => {
        const el = audioElRef.current;
        if (el) {
          el.currentTime = 0;
          void el.play().catch(() => {});
        }
      }, 40);
    }
  }, []);

  const togglePlay = useCallback(() => {
    const el = audioElRef.current;
    if (!el || !activeAudio) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [activeAudio]);

  const seek = useCallback((seconds: number) => {
    const el = audioElRef.current;
    if (!el) return;
    const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
    const clamped = Math.min(Math.max(0, seconds), Math.max(0, maxDur));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const skip = useCallback(
    (deltaSeconds: number) => {
      const el = audioElRef.current;
      const base = el ? el.currentTime : currentTime;
      seek(base + deltaSeconds);
    },
    [currentTime, seek],
  );

  const cycleRate = useCallback(() => {
    setRate((prev) => {
      const idx = PLAYBACK_RATES.indexOf(prev);
      return PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length] ?? 1;
    });
  }, []);

  const setVolume = useCallback((vol: number) => {
    setVolumeState(Math.min(1, Math.max(0, vol)));
  }, []);

  const player = useMemo<PlaybackController>(
    () => ({
      activeAudio,
      currentTime,
      duration,
      playing,
      rate,
      volume,
      peaks,
      decodingPeaks,
      selectAudio,
      togglePlay,
      seek,
      skip,
      cycleRate,
      setVolume,
    }),
    [
      activeAudio,
      currentTime,
      duration,
      playing,
      rate,
      volume,
      peaks,
      decodingPeaks,
      selectAudio,
      togglePlay,
      seek,
      skip,
      cycleRate,
      setVolume,
    ],
  );

  const handleUpload = async (file: File, ocrModel: OcrModel, title?: string) => {
    setUploading(true);
    setErrorMsg('');
    try {
      const created = await api.uploadDocument({ file, ocrModel, title });
      await refreshDocuments();
      setSelectedDocId(created.id);
      setSelectedDoc(created);
      setAudioItems([]);
      setReaderPage(created.pages[0]?.page ?? 1);
      setCenterTab('reader');
      setUploadOpen(false);
      setUploadSeedFile(null);
      toast.success('Kaynak eklendi', {
        description: `${created.title} · ${created.pageCount} sayfa işlendi`,
      });
      void refreshStatus();
    } catch (err) {
      if (err instanceof ClientApiError && err.code === 'terms_not_accepted') {
        setErrorMsg(
          'EVREN kullanım şartları henüz onaylanmamış. Sol paneldeki "Şartları onayla" düğmesini kullanın.',
        );
        void refreshStatus();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Belge yüklenirken hata oluştu.');
      }
      setUploadOpen(false);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    setErrorMsg('');
    try {
      await api.deleteDocument(id);
      if (activeAudio?.documentId === id) {
        selectAudio(null, false);
      }
      await refreshDocuments();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Belge silinemedi.');
    }
  };

  const handleAcceptTerms = async (version: number) => {
    setAcceptingTerms(true);
    setErrorMsg('');
    try {
      await api.acceptTerms(version);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kullanım şartları onaylanamadı.');
    } finally {
      setAcceptingTerms(false);
    }
  };

  const handleJumpToPage = (documentId: string, pageNumber: number) => {
    if (documentId !== selectedDocId) {
      setSelectedDocId(documentId);
    }
    setReaderPage(pageNumber);
    setCenterTab('reader');
  };

  const openUpload = (file?: File) => {
    setUploadSeedFile(file ?? null);
    setUploadOpen(true);
  };

  const askFromCommand = (question: string) => {
    setPendingQuestion(question);
    setCenterTab('qa');
  };

  const tabs: ReadonlyArray<{ id: CenterTab; label: string; icon: typeof BookOpen; count?: number }> = [
    { id: 'reader', label: 'Okuyucu', icon: BookOpen },
    { id: 'diagrams', label: 'Diyagramlar', icon: Shapes, count: selectedDoc?.diagrams.length ?? 0 },
    { id: 'qa', label: 'Ara & Sor', icon: MessagesSquare },
  ];

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = tabs.findIndex((t) => t.id === centerTab);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const next = tabs[nextIdx].id;
      setCenterTab(next);
      tabRefs.current[next]?.focus();
      tabRefs.current[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const showBottomDock =
    activeAudio !== null && (!studioOpen || !selectedDoc || activeAudio.documentId !== selectedDoc.id);

  return (
    <TooltipProvider delayDuration={250}>
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Persistent global audio element */}
      <audio
        ref={audioElRef}
        src={activeAudio?.audioUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        className="hidden"
      />

      {/* Zone 1: Library sidebar */}
      <Sidebar
        status={status}
        documents={documents}
        selectedDocId={selectedDocId}
        acceptingTerms={acceptingTerms}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onOpenUpload={() => openUpload()}
        onOpenCommand={() => setCommandOpen(true)}
        onSelectDoc={setSelectedDocId}
        onDeleteDoc={handleDeleteDoc}
        onAcceptTerms={handleAcceptTerms}
      />

      {/* Zone 2: Main canvas */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {!selectedDoc ? (
          <EmptyState onUpload={openUpload} />
        ) : (
          <>
            <header className="flex h-13 shrink-0 items-center gap-3 border-b border-border px-4 sm:px-6">
              <nav aria-label="Konum" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]">
                <span className="hidden shrink-0 text-muted-foreground sm:inline">Kütüphane</span>
                <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/60 sm:block" aria-hidden="true" />
                <h1 className="truncate font-medium tracking-[-0.01em] text-foreground">{selectedDoc.title}</h1>
              </nav>

              <div
                role="tablist"
                aria-label="Belge görünümleri"
                onKeyDown={handleTabKeyDown}
                className="flex shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.05] p-0.5"
              >
                {tabs.map((tab) => {
                  const selected = centerTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[tab.id] = el;
                      }}
                      id={`center-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setCenterTab(tab.id)}
                      className={cn(
                        'relative flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap outline-none transition-[color,background-color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring',
                        selected
                          ? 'bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.06)] dark:bg-foreground/[0.1] dark:shadow-none'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      <span className="hidden md:inline">{tab.label}</span>
                      {typeof tab.count === 'number' && tab.count > 0 ? (
                        <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                          {tab.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCommandOpen(true)}
                  className="hidden gap-1.5 lg:inline-flex"
                  aria-label="Komut paletini aç"
                >
                  <CommandIcon className="size-3.5" aria-hidden="true" />
                  <span className="font-mono text-2xs">K</span>
                </Button>
                <Button
                  variant={studioOpen ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setStudioOpen((v) => !v)}
                  aria-expanded={studioOpen}
                  className="shrink-0"
                >
                  {playing ? (
                    <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                      <span className="eq-bar h-full w-[2px] rounded-full bg-accent" />
                      <span className="eq-bar h-full w-[2px] rounded-full bg-accent [animation-delay:-0.3s]" />
                      <span className="eq-bar h-full w-[2px] rounded-full bg-accent [animation-delay:-0.6s]" />
                    </span>
                  ) : (
                    <Headphones className="size-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">Stüdyo</span>
                </Button>
              </div>
            </header>

            <main className="studio-scroll relative min-h-0 flex-1 overflow-y-auto">
              <div role="tabpanel" aria-labelledby="center-tab-reader" hidden={centerTab !== 'reader'}>
                {centerTab === 'reader' ? (
                  <DocumentReader
                    document={selectedDoc}
                    activePage={readerPage}
                    onPageChange={setReaderPage}
                    onOpenDiagrams={() => setCenterTab('diagrams')}
                    view="reader"
                  />
                ) : null}
              </div>

              <div
                role="tabpanel"
                aria-labelledby="center-tab-diagrams"
                hidden={centerTab !== 'diagrams'}
              >
                {centerTab === 'diagrams' ? (
                  <DocumentReader
                    document={selectedDoc}
                    activePage={readerPage}
                    onPageChange={setReaderPage}
                    view="diagrams"
                  />
                ) : null}
              </div>

              <div
                role="tabpanel"
                aria-labelledby="center-tab-qa"
                hidden={centerTab !== 'qa'}
                className="h-full"
              >
                {centerTab === 'qa' ? (
                  <SearchAndQA
                    key={selectedDoc.id}
                    document={selectedDoc}
                    pendingQuestion={pendingQuestion}
                    onPendingQuestionConsumed={() => setPendingQuestion(null)}
                    onError={setErrorMsg}
                    onQuotaRefresh={() => void refreshStatus()}
                    onJumpToPage={handleJumpToPage}
                  />
                ) : null}
              </div>
            </main>
          </>
        )}

        {showBottomDock ? (
          <AudioDock player={player} onOpenStudio={() => setStudioOpen(true)} />
        ) : null}
      </div>

      {/* Zone 3: Podcast studio rail (desktop side pane / narrow overlay drawer) */}
      {selectedDoc && studioOpen ? (
        <div className="fixed inset-y-0 right-0 z-30 w-[min(380px,92vw)] shadow-2xl xl:static xl:z-auto xl:w-[380px] xl:shrink-0 xl:shadow-none">
          <PodcastStudio
            document={selectedDoc}
            audioItems={audioItems}
            player={player}
            onAudioCreated={(artifact) => {
              setAudioItems((prev) => [artifact, ...prev]);
              toast.success('Yeni bölüm hazır', { description: artifact.title });
              void refreshDocuments();
            }}
            onAudioDeleted={(audioId) => {
              setAudioItems((prev) => prev.filter((a) => a.id !== audioId));
              void refreshDocuments();
            }}
            onError={setErrorMsg}
            onQuotaRefresh={() => void refreshStatus()}
            onCloseRail={() => setStudioOpen(false)}
          />
        </div>
      ) : null}

      <UploadDialog
        open={uploadOpen}
        uploading={uploading}
        initialFile={uploadSeedFile}
        onClose={() => {
          setUploadOpen(false);
          setUploadSeedFile(null);
        }}
        onUpload={handleUpload}
      />

      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        documents={documents}
        selectedDoc={selectedDoc}
        studioOpen={studioOpen}
        resolvedTheme={resolvedTheme}
        onSelectDoc={(id) => {
          setSelectedDocId(id);
          setCenterTab('reader');
        }}
        onSelectTab={setCenterTab}
        onAsk={askFromCommand}
        onUpload={() => openUpload()}
        onToggleStudio={() => setStudioOpen((v) => !v)}
        onToggleTheme={toggleTheme}
      />

      <Toaster
        position="bottom-right"
        theme={resolvedTheme}
        closeButton
        toastOptions={{
          classNames: {
            toast:
              '!rounded-xl !border !border-border !bg-popover !text-popover-foreground !shadow-[0_12px_32px_-12px_rgb(0_0_0/0.3)] !text-[13px]',
            description: '!text-muted-foreground',
          },
        }}
      />
    </div>
    </TooltipProvider>
  );
}
