// ============================================================
// AutoQuill — Matching Engine: Similarity Functions
// ============================================================
// Pure functions for computing string/set similarity scores.
// No dependencies.

/**
 * Compute the Jaccard similarity index between two sets.
 * J(A, B) = |A ∩ B| / |A ∪ B|
 * Returns 0 if both sets are empty.
 */
export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;

  let intersectionSize = 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;

  for (const item of smaller) {
    if (larger.has(item)) intersectionSize++;
  }

  const unionSize = a.size + b.size - intersectionSize;
  return unionSize === 0 ? 0 : intersectionSize / unionSize;
}

/**
 * Compute the Levenshtein (edit) distance between two strings.
 * Classic dynamic-programming implementation.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;

  // Optimisation: if one string is empty, distance = length of the other
  if (m === 0) return n;
  if (n === 0) return m;

  // Use a 1D array (rolling row) to save memory
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,       // deletion
        curr[j - 1] + 1,   // insertion
        prev[j - 1] + cost, // substitution
      );
    }
    // Copy curr to prev
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }

  return prev[n];
}

/**
 * Compute a normalised Levenshtein similarity ratio (0–1).
 * ratio = 1 - (distance / max(len(a), len(b)))
 * Returns 1 for identical strings, 0 for completely different strings.
 */
export function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

/**
 * Check if all tokens from `queryTokens` appear as substrings
 * within any of the `candidateTokens`. This is a softer match
 * than exact token equality.
 */
export function tokenSubstringMatch(
  queryTokens: string[],
  candidateTokens: string[],
): boolean {
  if (queryTokens.length === 0 || candidateTokens.length === 0) return false;

  const candidateJoined = candidateTokens.join(' ');
  return queryTokens.every((qt) => candidateJoined.includes(qt));
}
