// ============================================================
// AutoQuill — Matching Engine: Barrel export
// ============================================================
export { normalize } from './normalize';
export { tokenize, buildTokenSet } from './tokenize';
export { AliasTrie } from './aliasTrie';
export { SYNONYM_DICTIONARY, buildSynonymLookup } from './synonymDictionary';
export {
  jaccardSimilarity,
  levenshteinDistance,
  levenshteinRatio,
  tokenSubstringMatch,
} from './similarity';
export {
  matchField,
  matchAllFields,
  buildTrieFromProfile,
  scoreCandidate,
  isSectionSkipped,
  isTypeCompatible,
} from './matcher';
