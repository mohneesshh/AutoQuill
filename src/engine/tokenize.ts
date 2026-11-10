// ============================================================
// AutoQuill — Matching Engine: Tokenizer
// ============================================================
// Splits a normalized label into meaningful tokens,
// removing common stopwords.

/** Words that carry no discriminative value for field matching */
const STOPWORDS = new Set([
  'your', 'the', 'a', 'an', 'please', 'enter', 'provide',
  'what', 'whats', 'is', 'are', 'of', 'for', 'in', 'on',
  'to', 'and', 'or', 'my', 'me', 'i', 'we', 'our',
  'write', 'type', 'input', 'fill', 'give', 'us',
  'here', 'below', 'above', 'this', 'that',
  'do', 'does', 'did', 'will', 'would', 'should',
  'can', 'could', 'have', 'has', 'had',
  'be', 'been', 'being', 'with',
]);

/**
 * Tokenize a normalized label string into an array of meaningful words.
 * Removes stopwords and single-character tokens (except meaningful ones
 * like digits that may be part of field identifiers).
 */
export function tokenize(normalized: string): string[] {
  const words = normalized.split(/\s+/).filter(Boolean);

  return words.filter((word) => {
    // Remove stopwords
    if (STOPWORDS.has(word)) return false;
    // Remove single-character non-digit tokens
    if (word.length === 1 && !/\d/.test(word)) return false;
    return true;
  });
}

/**
 * Build a token set from a display label and its aliases.
 * Used for Jaccard similarity computation.
 */
export function buildTokenSet(displayLabel: string, aliases: string[]): Set<string> {
  const allText = [displayLabel, ...aliases].join(' ').toLowerCase();
  // Quick normalize: strip non-alphanumeric, split, filter stopwords
  const words = allText
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  return new Set(words);
}
