/**
 * 内置词库加载器。
 * 词库文件位于 public/wordbooks/，以 <script> 注入方式按需加载（静态托管 / file:// 均可用）。
 * 数据挂载在 window.WORDBOOKS_INDEX / window.WORDBOOKS_DATA 上。
 */

export type WordbookEntry = {
  /** 单词或短语 */
  w: string;
  /** 音标（可选） */
  p?: string;
  /** 中文释义（可选） */
  t?: string;
};

export type WordbookData = {
  id: string;
  title: string;
  count: number;
  words: WordbookEntry[];
};

export type WordbookCategory = {
  id: string;
  name: string;
  books: string[];
};

export type WordbooksIndex = {
  categories: WordbookCategory[];
  books: Record<string, { title: string; count: number }>;
};

declare global {
  interface Window {
    WORDBOOKS_INDEX?: WordbooksIndex;
    WORDBOOKS_DATA?: Record<string, WordbookData>;
  }
}

const scriptCache = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  const cached = scriptCache.get(src);
  if (cached) return cached;
  const promise = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      scriptCache.delete(src);
      reject(new Error(`资源加载失败：${src}`));
    };
    document.head.appendChild(el);
  });
  scriptCache.set(src, promise);
  return promise;
}

export async function loadWordbooksIndex(): Promise<WordbooksIndex> {
  if (window.WORDBOOKS_INDEX) return window.WORDBOOKS_INDEX;
  await loadScript('/wordbooks/index.js');
  if (!window.WORDBOOKS_INDEX) throw new Error('词库索引加载失败');
  return window.WORDBOOKS_INDEX;
}

export async function loadWordbook(id: string): Promise<WordbookData> {
  const cached = window.WORDBOOKS_DATA?.[id];
  if (cached) return cached;
  await loadScript(`/wordbooks/${id}.js`);
  const book = window.WORDBOOKS_DATA?.[id];
  if (!book) throw new Error('词书加载失败');
  return book;
}
