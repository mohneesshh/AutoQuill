// ============================================================
// AutoQuill — Matching Engine: Choice Mapper
// ============================================================
import { jaccardSimilarity } from './similarity';
import { tokenize } from './tokenize';

const CHOICE_SYNONYMS: Record<string, string[]> = {
  male: ['m', 'man', 'he/him', 'boy'],
  female: ['f', 'woman', 'she/her', 'girl'],
  yes: [
    'true',
    'y',
    'agree',
    'authorized',
    'i agree',
    'i am authorized',
    'confirm',
    'authorized to work',
    'authorized to work without sponsorship',
    'legally authorized',
  ],
  no: [
    'false',
    'n',
    'disagree',
    'not authorized',
    'i do not agree',
    'sponsorship required',
    'require sponsorship',
  ],
  usa: ['united states', 'us', 'united states of america'],
  uk: ['united kingdom', 'great britain', 'england'],
  india: ['in', 'bharat'],
  immediate: ['immediately', '0 days', 'available immediately', 'now'],
};

/**
 * Find the best matching option from a list of choice options for a stored value
 */
export function findBestChoiceOption(
  storedValue: string,
  options: string[]
): { option: string; score: number } | null {
  if (!storedValue || !options || options.length === 0) return null;

  const valNorm = storedValue.trim().toLowerCase();
  const valTokens = new Set(tokenize(valNorm));

  let bestOption: string | null = null;
  let bestScore = 0;

  for (const rawOpt of options) {
    const optNorm = rawOpt.trim().toLowerCase();

    // 1. Exact match
    if (optNorm === valNorm) {
      return { option: rawOpt, score: 1.0 };
    }

    // 2. Choice synonyms
    const synList = CHOICE_SYNONYMS[valNorm] || [];
    if (synList.includes(optNorm)) {
      return { option: rawOpt, score: 0.95 };
    }

    // Reverse synonym check
    const optSynList = CHOICE_SYNONYMS[optNorm] || [];
    if (optSynList.includes(valNorm)) {
      return { option: rawOpt, score: 0.95 };
    }

    // 3. Substring match
    if (valNorm.length > 2 && optNorm.length > 2) {
      if (optNorm.includes(valNorm)) {
        // e.g. "India" → "India (+91)": containment is a strong signal even with extra text
        const score = 0.45 + 0.4 * (valNorm.length / optNorm.length);
        if (score > bestScore) {
          bestScore = score;
          bestOption = rawOpt;
        }
      } else if (valNorm.includes(optNorm)) {
        const score = 0.45 + 0.4 * (optNorm.length / valNorm.length);
        if (score > bestScore) {
          bestScore = score;
          bestOption = rawOpt;
        }
      }
    }

    // 4. Token Jaccard similarity
    const optTokens = new Set(tokenize(optNorm));
    const jaccard = jaccardSimilarity(valTokens, optTokens);
    if (jaccard > bestScore && jaccard >= 0.5) {
      bestScore = jaccard * 0.8;
      bestOption = rawOpt;
    }
  }

  if (bestOption && bestScore >= 0.4) {
    return { option: bestOption, score: bestScore };
  }

  return null;
}
