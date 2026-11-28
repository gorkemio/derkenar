import { memo } from 'react';
import { cn } from '@/lib/utils';
import { useDoc } from './DocContext';
import { Figure } from './Figure';
import { blockId, Inline, type TypesetBlock } from './typeset';

/** Tek bir blok: başlık, paragraf, alıntı, liste ya da yerinde şekil. */
const BlockBody = memo(function BlockBody({ b }: { b: TypesetBlock }) {
  if (b.figure) return <Figure diagram={b.figure.diagram} number={b.figure.number} />;
  const block = b.block;
  switch (block.kind) {
    case 'h1':
      return <h2 className="mt-12 mb-4 text-[1.55em] leading-[1.18] font-semibold tracking-[-0.015em] text-ink balance">{block.text}</h2>;
    case 'h2':
      return <h3 className="mt-10 mb-3 text-[1.28em] leading-[1.25] font-semibold tracking-[-0.01em] text-ink balance">{block.text}</h3>;
    case 'h3':
      return <h4 className="mt-8 mb-2 text-[1.06em] leading-snug font-semibold text-ink balance">{block.text}</h4>;
    case 'quote':
      return (
        <blockquote className="my-5 border-l-2 border-mark/70 pl-5 text-ink-2 italic pretty">
          <Inline text={block.text} />
        </blockquote>
      );
    case 'ul':
    case 'ol': {
      const List = block.kind === 'ul' ? 'ul' : 'ol';
      return (
        <List className={cn('my-4 space-y-1.5 pl-6 marker:text-ink-3', block.kind === 'ul' ? 'list-disc' : 'list-decimal marker:font-ui marker:text-[0.82em]')}>
          {block.items.map((item, i) => (
            <li key={i} className="pl-1.5 pretty">
              <Inline text={item} />
            </li>
          ))}
        </List>
      );
    }
    default:
      return (
        <p className="my-[0.85em] pretty">
          <Inline text={block.text} />
        </p>
      );
  }
});

/**
 * Bir sayfa: sol kenarda folyo (sayfa numarası), sağ kenarda bağlı not numaraları.
 * Bloklar `b-sayfa-sıra` kimliğiyle işaretlenir; atıflar ve notlar bu kimliklere bağlanır.
 */
export function Page({
  page,
  blocks,
  markers,
  showFolio,
}: {
  page: number;
  blocks: TypesetBlock[];
  markers: Map<string, Array<{ id: string; n: number }>>;
  showFolio: boolean;
}) {
  const { highlight, focusNote } = useDoc();

  return (
    <section aria-label={`Sayfa ${page}`} data-page={page} className="relative">
      {showFolio ? (
        <div className="mt-14 mb-8 flex items-center gap-4" aria-hidden="true">
          <span className="h-px flex-1 bg-rule" />
          <span className="font-ui text-meta text-ink-3 tnum">{page}</span>
          <span className="h-px flex-1 bg-rule" />
        </div>
      ) : null}
      {blocks.map((b) => {
        const lit = highlight?.page === page && highlight.blocks.includes(b.index);
        const marks = markers.get(`${page}:${b.index}`);
        return (
          <div key={b.index} id={blockId(page, b.index)} data-page={page} data-block={b.index} data-lit={lit || undefined} className="blk relative">
            <BlockBody b={b} />
            {marks?.length ? (
              <span className="absolute top-[0.35em] -right-11 flex flex-col items-start gap-1 max-lg:-right-7">
                {marks.slice(0, 3).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => focusNote(m.id)}
                    aria-label={`Not ${m.n}`}
                    className="grid min-w-5 cursor-pointer place-items-center rounded-full px-1 font-ui text-[0.6875rem] leading-5 font-semibold text-mark transition-colors hover:bg-mark-wash tnum"
                  >
                    {m.n}
                  </button>
                ))}
              </span>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
