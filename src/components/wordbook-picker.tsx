'use client';

import { useState } from 'react';
import { BookOpenText, LibraryBig, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  loadWordbook,
  loadWordbooksIndex,
  type WordbookData,
  type WordbooksIndex,
} from '@/lib/wordbooks';

type WordbookPickerProps = {
  /** 选词完成后回调（整本或随机抽词后的单词列表） */
  onPick: (words: string[]) => void;
};

type PickMode = 'all' | '20' | '50';

function shuffle<T>(list: T[]): T[] {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function WordbookPicker({ onPick }: WordbookPickerProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState<WordbooksIndex | null>(null);
  const [catId, setCatId] = useState<string | null>(null);
  const [bookId, setBookId] = useState<string | null>(null);
  const [book, setBook] = useState<WordbookData | null>(null);
  const [pick, setPick] = useState<PickMode>('all');
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = async (value: boolean) => {
    setOpen(value);
    if (value && !index) {
      setLoading(true);
      setError(null);
      try {
        const idx = await loadWordbooksIndex();
        setIndex(idx);
        setCatId(idx.categories[0]?.id ?? null);
      } catch {
        setError('词库加载失败，请刷新后重试');
      } finally {
        setLoading(false);
      }
    }
  };

  const selectBook = async (id: string) => {
    setBookId(id);
    setPick('all');
    setError(null);
    setLoading(true);
    try {
      setBook(await loadWordbook(id));
    } catch {
      setError('词书加载失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const confirm = () => {
    if (!book) return;
    let words = book.words.map(w => w.w);
    if (pick !== 'all') {
      words = shuffle(words).slice(0, Number(pick));
    }
    onPick(words);
    setOpen(false);
  };

  const categories = index?.categories ?? [];
  const activeCat = categories.find(c => c.id === catId) ?? categories[0];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className="w-full border-dashed">
          <LibraryBig />
          从内置词库选词（45 本词书 · 2.3 万词）
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpenText className="size-5" />
            内置词库
          </DialogTitle>
        </DialogHeader>

        {error && (
          <div className="rounded-xl border border-wrong/30 bg-wrong-soft px-3 py-2 text-sm text-wrong">
            {error}
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            加载中...
          </div>
        )}

        {index && (
          <>
            {/* 分类 */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatId(c.id)}
                  className={cn(
                    'shrink-0 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors',
                    activeCat?.id === c.id &&
                      'border-primary bg-primary text-primary-foreground',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {/* 词书网格 */}
            <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {activeCat?.books.map(id => {
                const meta = index.books[id];
                if (!meta) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectBook(id)}
                    className={cn(
                      'rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm transition-colors hover:border-primary',
                      bookId === id && 'border-primary bg-secondary',
                    )}
                  >
                    {meta.title}
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {meta.count} 词
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 词条预览 + 数量选择 */}
            {book && (
              <>
                <ScrollArea className="h-40 rounded-xl border border-border bg-secondary/30 px-3">
                  <div className="py-2">
                    {book.words.map((w, i) => (
                      <div
                        key={`${w.w}-${i}`}
                        className="border-b border-dashed border-border/60 py-1 text-sm last:border-none"
                      >
                        <span className="font-medium">{w.w}</span>
                        {w.p && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            /{w.p}/
                          </span>
                        )}
                        {w.t && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {w.t}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>

                <RadioGroup
                  value={pick}
                  onValueChange={v => setPick(v as PickMode)}
                  className="flex flex-wrap gap-2"
                >
                  {(
                    [
                      ['all', `全部 ${book.count} 词`],
                      ...(book.count > 20 ? [['20', '随机 20 词'] as const] : []),
                      ...(book.count > 50 ? [['50', '随机 50 词'] as const] : []),
                    ] as [PickMode, string][]
                  ).map(([value, label]) => (
                    <Label
                      key={value}
                      className={cn(
                        'flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-normal',
                        pick === value && 'border-primary bg-secondary',
                      )}
                    >
                      <RadioGroupItem value={value} />
                      {label}
                    </Label>
                  ))}
                </RadioGroup>

                <Button size="lg" onClick={confirm}>
                  载入词表（{pick === 'all' ? book.count : pick} 词）
                </Button>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
