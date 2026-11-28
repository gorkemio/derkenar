import { DotsThree, DownloadSimple, Headphones, Plus, Trash } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { AudioArtifact } from '../../../shared/types.js';
import { EbruCover } from '@/design/EbruCover';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';
import { formatTime, relativeDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/ui/button';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/ui/menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import { useDoc } from '../reader/DocContext';
import { onEpisodeCreated, STAGE_TEXT, useEpisodeJob } from './jobs';
import { NewEpisode } from './NewEpisode';
import { usePlayer } from './PlayerProvider';

function Equalizer() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className="eq-bar h-full w-[2px] rounded-full bg-mark" style={{ animationDelay: `${-i * 0.3}s` }} />
      ))}
    </span>
  );
}

/** Üst çubukta "Dinle": belgenin bölümleri ve yeni bölüm. */
export function ListenButton() {
  const { doc, episodes, setEpisodes } = useDoc();
  const player = usePlayer();
  const job = useEpisodeJob(doc.id);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const off = onEpisodeCreated((a) => {
      if (a.documentId === doc.id) setEpisodes((list) => [a, ...list.filter((x) => x.id !== a.id)]);
    });
    return () => {
      off();
    };
  }, [doc.id, setEpisodes]);

  const remove = async (ep: AudioArtifact) => {
    try {
      await api.deleteEpisode(ep.id);
      setEpisodes((list) => list.filter((x) => x.id !== ep.id));
      if (player.episode?.id === ep.id) player.clear();
      toast('Bölüm silindi');
    } catch (err) {
      toast.error(humanError(err));
    }
  };

  const busy = Boolean(job && !job.error);

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" aria-label="Dinle">
            {busy ? (
              <span className="relative grid size-4 place-items-center" aria-hidden="true">
                <span className="absolute inset-0 animate-spin rounded-full border-[1.5px] border-mark/25 border-t-mark motion-reduce:animate-none" />
              </span>
            ) : player.playing && player.episode?.documentId === doc.id ? (
              <Equalizer />
            ) : (
              <Headphones size={16} />
            )}
            <span>Dinle</span>
            {episodes.length ? <span className="text-ink-3 tnum">{episodes.length}</span> : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[22rem] p-1.5">
          {busy && job ? (
            <button
              type="button"
              onClick={() => (setOpen(false), setCreating(true))}
              className="mb-1 flex w-full cursor-pointer items-center gap-3 rounded-[7px] bg-mark-wash px-3 py-2.5 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-ui font-medium text-ink">{job.title ?? 'Yeni bölüm'}</span>
                <span className="block text-meta text-ink-2">
                  {STAGE_TEXT[job.stage]}
                  {job.stage === 'voice' && job.total ? ` · ${job.done + 1}/${job.total}` : ''}
                </span>
              </span>
            </button>
          ) : null}
          {episodes.length === 0 && !busy ? (
            <div className="px-3 pt-3 pb-2">
              <p className="font-read text-[1rem] text-ink italic">Bu notu dinlemek ister misin?</p>
              <p className="mt-1.5 text-ui text-ink-2 pretty">İki sunucunun sohbeti ya da tek sesli bir özet. Yolda, yürürken, tekrar ederken.</p>
            </div>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {episodes.map((ep) => {
                const active = player.episode?.id === ep.id;
                return (
                  <li key={ep.id} className="group/ep relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (active) player.toggle();
                        else player.load(ep, { autoplay: true });
                      }}
                      className={cn('flex w-full cursor-pointer items-center gap-3 rounded-[7px] px-2 py-2 pr-10 text-left transition-colors hover:bg-hover', active && 'bg-hover')}
                    >
                      <EbruCover seed={ep.id} label={false} shadow={false} className="w-9 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-ui font-medium text-ink">{ep.title}</span>
                        <span className="block text-meta text-ink-3">
                          {ep.mode === 'podcast' ? 'Sohbet' : 'Sesli özet'} · {formatTime(ep.durationSec)} · {relativeDate(ep.createdAt)}
                        </span>
                      </span>
                      {active && player.playing ? <Equalizer /> : null}
                    </button>
                    <div className="absolute top-1/2 right-1 -translate-y-1/2 opacity-0 transition-opacity group-focus-within/ep:opacity-100 group-hover/ep:opacity-100">
                      <Menu>
                        <MenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Bölüm seçenekleri">
                            <DotsThree size={18} weight="bold" />
                          </Button>
                        </MenuTrigger>
                        <MenuContent align="end">
                          <MenuItem asChild>
                            <a href={ep.audioUrl} download={`${ep.title}.wav`}>
                              <DownloadSimple /> WAV indir
                            </a>
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem onSelect={() => void remove(ep)} className="text-danger data-highlighted:text-danger">
                            <Trash /> Sil
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!busy ? (
            <div className="mt-1 border-t border-rule p-1.5 pt-2">
              <Button variant={episodes.length ? 'ghost' : 'primary'} className="w-full" onClick={() => (setOpen(false), setCreating(true))}>
                <Plus /> Yeni bölüm
              </Button>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
      <NewEpisode docId={doc.id} docTitle={doc.title} open={creating} onOpenChange={setCreating} />
    </>
  );
}
