// ============================================================
// AutoQuill — Tests: tokenize.ts & similarity.ts
// ============================================================
import { describe, it, expect } from 'vitest';
import { tokenize, buildTokenSet } from '../../src/engine/tokenize';
import {
  jaccardSimilarity,
  levenshteinDistance,
  levenshteinRatio,
  tokenSubstringMatch,
} from '../../src/engine/similarity';

describe('tokenize', () => {
  it('splits words and removes stopwords', () => {
    const tokens = tokenize('what is your full name please');
    expect(tokens).toEqual(['full', 'name']);
  });

  it('filters out single character noise while preserving digits', () => {
    const tokens = tokenize('line 1 a b c address');
    expect(tokens).toEqual(['line', '1', 'address']);
  });

  it('buildTokenSet aggregates display label and aliases without duplicates', () => {
    const tokenSet = buildTokenSet('Full Name', ['Your Name', 'Candidate Full Name']);
    expect(tokenSet.has('full')).toBe(true);
    expect(tokenSet.has('name')).toBe(true);
    expect(tokenSet.has('candidate')).toBe(true);
    expect(tokenSet.has('your')).toBe(false); // stopword
  });
});

describe('similarity', () => {
  it('calculates Jaccard similarity', () => {
    const a = new Set(['full', 'name']);
    const b = new Set(['full', 'legal', 'name']);
    // intersection = 2 (full, name), union = 3 (full, name, legal)
    expect(jaccardSimilarity(a, b)).toBeCloseTo(2 / 3, 2);
  });

  it('calculates Levenshtein distance & ratio', () => {
    expect(levenshteinDistance('name', 'name')).toBe(0);
    expect(levenshteinRatio('name', 'name')).toBe(1.0);

    expect(levenshteinDistance('fullname', 'full name')).toBe(1);
    expect(levenshteinRatio('fullname', 'full name')).toBeCloseTo(1 - 1 / 9, 2);
  });

  it('evaluates tokenSubstringMatch', () => {
    expect(tokenSubstringMatch(['name'], ['full', 'name'])).toBe(true);
    expect(tokenSubstringMatch(['full', 'name'], ['full', 'legal', 'name'])).toBe(true);
    expect(tokenSubstringMatch(['email'], ['phone', 'number'])).toBe(false);
  });
});
