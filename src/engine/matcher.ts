// ============================================================
// AutoQuill — Matching Engine: Main Matcher
// ============================================================
// Orchestrates the full matching pipeline. Takes a raw DOM label
// and a profile's fields, returns the best match with confidence.

import { normalize } from './normalize';
import { tokenize, buildTokenSet } from './tokenize';
import { AliasTrie } from './aliasTrie';
import { buildSynonymLookup, SYNONYM_DICTIONARY } from './synonymDictionary';
import { jaccardSimilarity, levenshteinRatio, tokenSubstringMatch } from './similarity';
import type { ProfileField, FieldType, MatchResult, DOMField } from '../types';

// ---- Scoring weights ----
const WEIGHT_JACCARD = 0.45;
const WEIGHT_EDIT_DISTANCE = 0.35;
const BONUS_EXACT_TOKEN = 0.4;

// ---- Thresholds ----
const THRESHOLD_HIGH = 0.55;
const THRESHOLD_LOW = 0.4;
const AMBIGUITY_MARGIN = 0.05;

// ---- Section-skip keywords ----
const SKIP_SECTION_KEYWORDS = [
  'reference', 'emergency contact', 'guardian', 'parent',
  'spouse', 'next of kin', 'recommender', 'referee',
  'supervisor', 'manager', 'employer reference',
];

/**
 * Field-type compatibility matrix.
 * Maps a stored profile field type → compatible DOM field types.
 */
const TYPE_COMPAT: Record<FieldType, Set<FieldType>> = {
  text:      new Set(['text', 'long_text', 'choice']),
  email:     new Set(['text', 'email']),
  phone:     new Set(['text', 'phone', 'number']),
  date:      new Set(['date', 'text']),
  number:    new Set(['number', 'text', 'choice']),
  url:       new Set(['url', 'text']),
  long_text: new Set(['long_text', 'text']),
  choice:    new Set(['choice', 'text']),
};

/**
 * Check if a section heading suggests the fields belong to
 * someone other than the primary user.
 */
export function isSectionSkipped(sectionHeading: string | undefined): boolean {
  if (!sectionHeading) return false;
  const lower = sectionHeading.toLowerCase();
  return SKIP_SECTION_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Check field-type compatibility between a profile field and a DOM field.
 */
export function isTypeCompatible(
  profileFieldType: FieldType,
  domFieldType: FieldType,
): boolean {
  return TYPE_COMPAT[profileFieldType]?.has(domFieldType) ?? false;
}

/**
 * Score a single profile field against a normalized label.
 * Returns a confidence score between 0 and 1.
 */
export function scoreCandidate(
  normalizedLabel: string,
  labelTokens: string[],
  candidateField: ProfileField,
  trie: AliasTrie,
  synonymLookup: Map<string, string>,
): number {
  const candidateKey = candidateField.key.toLowerCase();
  const candidateLabel = normalize(candidateField.displayLabel);
  const candidateAliases = candidateField.aliases.map((a) => a.toLowerCase());

  // ---- Step 3: Exact / alias lookup ----
  const allCandidateStrings = [candidateKey, candidateLabel, ...candidateAliases];
  for (const cs of allCandidateStrings) {
    if (cs === normalizedLabel) return 1.0;
  }

  // Also check synonym dictionary (bidirectional canonical lookup)
  const synonymKey = synonymLookup.get(normalizedLabel);
  if (synonymKey) {
    if (synonymKey === candidateKey) return 1.0;
    const candidateCanonical =
      synonymLookup.get(candidateKey) ||
      synonymLookup.get(candidateLabel);
    if (candidateCanonical === synonymKey) return 1.0;
  }

  // ---- Step 4: Trie-based partial/prefix match ----
  const trieResult = trie.exactLookup(normalizedLabel);
  if (trieResult && trieResult.has(candidateKey)) return 0.95;

  // Prefix match
  const prefixResults = trie.prefixSearch(normalizedLabel);
  if (prefixResults.has(candidateKey)) {
    // Prefix match gets a decent score but not as high as exact
    return 0.8;
  }

  // ---- Step 5: Token-set (Jaccard) similarity ----
  const labelTokenSet = new Set(labelTokens);
  const candidateTokenSet = buildTokenSet(
    candidateField.displayLabel,
    candidateField.aliases,
  );
  const jaccard = jaccardSimilarity(labelTokenSet, candidateTokenSet);

  // ---- Step 6: Edit-distance (Levenshtein ratio) ----
  // Compare against the best alias/label
  let bestEditRatio = 0;
  for (const cs of allCandidateStrings) {
    const ratio = levenshteinRatio(normalizedLabel, cs);
    if (ratio > bestEditRatio) bestEditRatio = ratio;
  }

  // ---- Step 7: Combine scores ----
  let score = WEIGHT_JACCARD * jaccard + WEIGHT_EDIT_DISTANCE * bestEditRatio;

  // Bonus if query tokens are a subset of candidate tokens (semantic match)
  const candidateTokensArr = Array.from(candidateTokenSet);
  if (tokenSubstringMatch(labelTokens, candidateTokensArr)) {
    score += BONUS_EXACT_TOKEN;
  }

  // Cap at 1.0
  return Math.min(score, 1.0);
}

/**
 * Build the trie from a profile's fields + the built-in synonym dictionary.
 */
export function buildTrieFromProfile(fields: ProfileField[]): AliasTrie {
  const trie = new AliasTrie();

  // Insert profile fields
  for (const field of fields) {
    const key = field.key.toLowerCase();
    trie.insert(normalize(field.displayLabel), key);
    for (const alias of field.aliases) {
      trie.insert(alias.toLowerCase(), key);
    }
  }

  // Insert synonym dictionary
  for (const entry of SYNONYM_DICTIONARY) {
    for (const alt of entry.alternates) {
      trie.insert(alt, entry.canonicalKey);
    }
  }

  return trie;
}

/**
 * Match a single DOM field against all profile fields.
 * Returns the best MatchResult.
 */
export function matchField(
  domField: DOMField,
  profileFields: ProfileField[],
  trie: AliasTrie,
  synonymLookup: Map<string, string>,
): MatchResult {
  // ---- Step 11: Section-context awareness ----
  if (isSectionSkipped(domField.sectionHeading)) {
    return {
      domField,
      confidence: 0,
      tier: 'skipped',
    };
  }

  // ---- Steps 1–2: Normalize and tokenize ----
  const normalizedLabel = normalize(domField.rawLabel);
  const labelTokens = tokenize(normalizedLabel);

  // Handle empty label
  if (!normalizedLabel) {
    return { domField, confidence: 0, tier: 'none' };
  }

  // ---- Score all candidates ----
  const scored: { field: ProfileField; score: number }[] = [];

  for (const field of profileFields) {
    // ---- Step 8: Type compatibility filter ----
    if (!isTypeCompatible(field.fieldType, domField.fieldType)) continue;

    const score = scoreCandidate(
      normalizedLabel,
      labelTokens,
      field,
      trie,
      synonymLookup,
    );

    if (score >= THRESHOLD_LOW) {
      scored.push({ field, score });
    }
  }

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  // No candidates above threshold
  if (scored.length === 0) {
    return { domField, confidence: 0, tier: 'none' };
  }

  const best = scored[0];

  // ---- Step 10: Tie-breaking / disambiguation ----
  if (scored.length >= 2) {
    const second = scored[1];
    if (best.score - second.score <= AMBIGUITY_MARGIN) {
      return {
        domField,
        confidence: best.score,
        tier: 'ambiguous',
        ambiguousCandidates: scored
          .filter((s) => best.score - s.score <= AMBIGUITY_MARGIN)
          .map((s) => s.field),
      };
    }
  }

  // ---- Step 9: Threshold tiers ----
  const tier = best.score >= THRESHOLD_HIGH ? 'high' : 'low';

  return {
    domField,
    matchedProfileField: best.field,
    confidence: best.score,
    tier,
  };
}

/**
 * Synthesize composite fields if individual components exist:
 * 1. Location / Residence: City + State/Country -> "Where do you live?" / "Where are you based?"
 * 2. Full Name: First Name + Last Name -> Full Name
 * 3. First / Last Name splitting from Full Name
 */
export function expandSyntheticFields(fields: ProfileField[]): ProfileField[] {
  const result = [...fields];
  const fieldMap = new Map<string, ProfileField>();

  for (const f of fields) {
    fieldMap.set(f.key.toLowerCase(), f);
    fieldMap.set(f.displayLabel.toLowerCase(), f);
  }

  // 1. Synthesize Location (City + Country or City + State)
  const cityField = fieldMap.get('city');
  const stateField = fieldMap.get('state');
  const countryField = fieldMap.get('country');
  const existingLoc = fieldMap.get('city_and_state') || fieldMap.get('location');

  if (cityField?.value.trim() && (!existingLoc || !existingLoc.value.trim())) {
    const parts = [cityField.value.trim()];
    if (countryField?.value.trim()) parts.push(countryField.value.trim());
    else if (stateField?.value.trim()) parts.push(stateField.value.trim());

    if (parts.length > 0) {
      result.push({
        id: 'synthetic_location',
        key: 'city_and_state',
        displayLabel: 'Where do you live (Location)',
        value: parts.join(', '),
        fieldType: 'text',
        aliases: [
          'where do you live', 'where are you based', 'where are you located',
          'current location', 'location', 'place of residence', 'residence',
          'city and country', 'city and state', 'city country', 'city state',
          'living in', 'currently based in', 'based in', 'your location',
        ],
      });
    }
  }

  // 2. Synthesize Full Name from First + Last
  const firstName = fieldMap.get('first_name');
  const lastName = fieldMap.get('last_name');
  const fullName = fieldMap.get('full_name') || fieldMap.get('name');

  if (
    firstName?.value.trim() &&
    lastName?.value.trim() &&
    (!fullName || !fullName.value.trim())
  ) {
    result.push({
      id: 'synthetic_full_name',
      key: 'full_name',
      displayLabel: 'Full Name',
      value: `${firstName.value.trim()} ${lastName.value.trim()}`,
      fieldType: 'text',
      aliases: ['full name', 'name', 'your name', 'applicant name', 'candidate name'],
    });
  }

  // 3. Synthesize First & Last Name from Full Name
  if (fullName?.value.trim()) {
    const nameParts = fullName.value.trim().split(/\s+/);
    if (nameParts.length >= 2) {
      if (!firstName || !firstName.value.trim()) {
        result.push({
          id: 'synthetic_first_name',
          key: 'first_name',
          displayLabel: 'First Name',
          value: nameParts[0],
          fieldType: 'text',
          aliases: ['first name', 'given name', 'forename'],
        });
      }
      if (!lastName || !lastName.value.trim()) {
        result.push({
          id: 'synthetic_last_name',
          key: 'last_name',
          displayLabel: 'Last Name',
          value: nameParts.slice(1).join(' '),
          fieldType: 'text',
          aliases: ['last name', 'surname', 'family name'],
        });
      }
    }
  }

  return result;
}

/**
 * Match all DOM fields against a profile.
 * Entry point for the content script.
 */
export function matchAllFields(
  domFields: DOMField[],
  profileFields: ProfileField[],
): MatchResult[] {
  const expandedFields = expandSyntheticFields(profileFields);
  const trie = buildTrieFromProfile(expandedFields);
  const synonymLookup = buildSynonymLookup();

  return domFields.map((df) =>
    matchField(df, expandedFields, trie, synonymLookup),
  );
}

// Re-export sub-modules for direct unit testing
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
