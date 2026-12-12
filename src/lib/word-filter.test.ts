import assert from "node:assert/strict";
import test from "node:test";

import { filterOcrWords, isValidOcrWord } from "@/lib/word-filter";
import { sanitizeWord } from "@/lib/types";

test("removes list labels and normalizes typography", () => {
  assert.equal(sanitizeWord("1. Apple"), "apple");
  assert.equal(sanitizeWord("  GOOD   MORNING! "), "good morning");
  assert.equal(sanitizeWord("Teacher’s"), "teacher's");
});

test("rejects digits, letter-number mixtures and non-English symbols", () => {
  for (const value of ["38", "2026", "a1pple", "word1", "第1题", "hello_world", "a/b"]) {
    assert.equal(sanitizeWord(value), "", value);
    assert.equal(isValidOcrWord(value), false, value);
  }
});

test("accepts real words and common phrases without correcting spelling", () => {
  for (const value of ["apple", "beautiful", "good morning", "don't", "teacher's", "Daming"]) {
    assert.equal(isValidOcrWord(value), true, value);
  }
});

test("rejects gibberish, isolated letters, URLs and repeated characters", () => {
  for (const value of ["zzzzzz", "qjvxk", "flarbenizzle", "b", "https", "www", "aaaaaa"]) {
    assert.equal(isValidOcrWord(value), false, value);
  }
});

test("deduplicates OCR candidates and reports every omitted candidate", () => {
  const result = filterOcrWords([
    "1. Apple",
    "apple",
    "38",
    "qjvxk",
    "world",
    "good morning",
  ]);

  assert.deepEqual(result.words, ["apple", "world", "good morning"]);
  assert.equal(result.rejectedCount, 3);
});
