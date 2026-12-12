import englishWords from "@/lib/english-words.json";

import { sanitizeWord } from "@/lib/types";

/** Common textbook names, abbreviations and contractions missing from some dictionaries. */
const EXTRA_ENGLISH_WORDS = [
  "a", "i", "t", "x", "ok", "mr", "mrs", "ms", "dr", "tv", "pe", "ppt",
  "cd", "dvd", "uk", "us", "usa", "un", "am", "pm", "o'clock",
  "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't",
  "can't", "cannot", "couldn't", "won't", "wouldn't", "shouldn't", "mustn't",
  "i'm", "you're", "he's", "she's", "it's", "we're", "they're", "that's",
  "there's", "here's", "what's", "who's", "let's", "i've", "you've", "we've",
  "they've", "i'll", "you'll", "he'll", "she'll", "we'll", "they'll", "i'd",
  "you'd", "he'd", "she'd", "we'd", "they'd", "daming", "lingling", "xiaoyong",
  "xiaoming", "lihua", "chenjie", "wuyifan", "zhangpeng", "binbin", "amy", "sam",
  "mike", "john", "sarah", "oliver", "robin",
] as const;

const BLOCKED_OCR_TOKENS = new Set([
  "http", "https", "www", "com", "net", "org", "jpg", "jpeg", "png", "pdf",
]);

const ENGLISH_DICTIONARY = new Set<string>(englishWords);
for (const word of EXTRA_ENGLISH_WORDS) {
  ENGLISH_DICTIONARY.add(word);
}

function isDictionaryWord(word: string): boolean {
  if (BLOCKED_OCR_TOKENS.has(word)) {
    return false;
  }

  if (ENGLISH_DICTIONARY.has(word)) {
    return true;
  }

  // Accept possessives and compounds only when every component is a real word.
  const possessiveBase = word.match(/^([a-z]+)'s$/)?.[1];
  if (possessiveBase) {
    return ENGLISH_DICTIONARY.has(possessiveBase);
  }

  if (word.includes("-") || word.includes("'")) {
    return word
      .split(/[-']/)
      .filter(Boolean)
      .every((part) => ENGLISH_DICTIONARY.has(part));
  }

  return false;
}

/**
 * OCR-only validation. Manual entry intentionally uses the more permissive sanitizeWord.
 * No spell correction is performed: uncertain OCR candidates are discarded instead.
 */
export function isValidOcrWord(raw: string): boolean {
  const word = sanitizeWord(raw);
  if (!word) {
    return false;
  }

  return word.split(" ").every(isDictionaryWord);
}

export function filterOcrWords(candidates: string[]): {
  words: string[];
  rejectedCount: number;
} {
  const words: string[] = [];
  const seen = new Set<string>();
  let rejectedCount = 0;

  for (const candidate of candidates) {
    const word = sanitizeWord(candidate);
    if (!word || !isValidOcrWord(word) || seen.has(word)) {
      rejectedCount += 1;
      continue;
    }

    seen.add(word);
    words.push(word);
    if (words.length >= 80) {
      break;
    }
  }

  return { words, rejectedCount };
}
