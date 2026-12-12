export type DictationWord = {
  id: string;
  word: string;
  correct: boolean | null;
  attempts: number;
};

export type DictationRecord = {
  id: string;
  createdAt: string;
  total: number;
  correct: number;
  wrong: number;
  wrongWords: string[];
};

export type Stage = "upload" | "practice" | "result";

export type WordResult = {
  word: string;
  spelling: string;
  correct: boolean;
};

export const DEFAULT_SPEECH_RATE = 0;

export const SPEECH_RATES: { value: number; label: string }[] = [
  { value: -20, label: "慢速" },
  { value: 0, label: "标准" },
  { value: 30, label: "快速" },
];

export type OcrResponse = {
  words: string[];
  uncertain?: string[];
  rejectedCount?: number;
  error?: string;
};

export type TtsResponse = {
  audioUri?: string;
  error?: string;
};

/**
 * Structural cleanup shared by OCR and manual entry.
 * It removes list labels and punctuation, but never repairs a suspicious spelling.
 */
export function sanitizeWord(raw: string): string {
  const word = raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/^\s*\d{1,3}\s*[.)、:：-]\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[^a-z0-9]+/, "")
    .replace(/[^a-z0-9]+$/, "");

  if (!word || word.length > 48 || /\d/.test(word)) {
    return "";
  }

  const parts = word.split(" ");
  if (parts.length > 4) {
    return "";
  }

  for (const part of parts) {
    if (
      !part ||
      part.length > 24 ||
      !/^[a-z]+(?:['-][a-z]+)*$/.test(part) ||
      /(.)\1\1/.test(part) ||
      (part.length === 1 && part !== "a" && part !== "i")
    ) {
      return "";
    }
  }

  return word;
}
