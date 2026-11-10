// ============================================================
// AutoQuill — Matching Engine: Label Normalizer
// ============================================================
// Pure function, no dependencies. Converts a raw form field
// label into a normalized string for matching.

/** Common abbreviations expanded to full forms */
const ABBREVIATIONS: Record<string, string> = {
  'dob': 'date of birth',
  'no': 'number',
  'num': 'number',
  'tel': 'telephone',
  'ph': 'phone',
  'addr': 'address',
  'apt': 'apartment',
  'st': 'street',
  'ave': 'avenue',
  'blvd': 'boulevard',
  'dept': 'department',
  'org': 'organization',
  'co': 'company',
  'govt': 'government',
  'edu': 'education',
  'info': 'information',
  'msg': 'message',
  'yr': 'year',
  'yrs': 'years',
  'grad': 'graduation',
  'exp': 'experience',
  'ref': 'reference',
  'desc': 'description',
  'qty': 'quantity',
  'amt': 'amount',
  'pref': 'preferred',
  'alt': 'alternate',
  'fn': 'first name',
  'ln': 'last name',
  'mi': 'middle initial',
  'gpa': 'grade point average',
  'ssn': 'social security number',
  'dl': 'drivers license',
  'id': 'identification',
  'url': 'url',
  'zip': 'zip code',
  'bday': 'birthday',
};

/**
 * Normalize a raw form-field label for matching.
 *
 * 1. Lowercase
 * 2. Strip emoji, punctuation, asterisks
 * 3. Collapse whitespace
 * 4. Expand known abbreviations
 */
export function normalize(raw: string): string {
  let s = raw;

  // 1a. Split camelCase / PascalCase compound words (e.g. "FullName" -> "Full Name")
  s = s.replace(/([a-z])([A-Z])/g, '$1 $2');

  // 1b. Lowercase
  s = s.toLowerCase();

  // 2. Remove emoji (Unicode ranges for common emoji blocks)
  s = s.replace(
    /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}]/gu,
    '',
  );

  // 2b. Compress dotted acronyms (e.g., "d.o.b." -> "dob", "u.s.a." -> "usa")
  s = s.replace(/\b([a-z])\.([a-z])\.([a-z])?\b/gi, (_, a, b, c) => `${a}${b}${c || ''}`);

  // 2c. Strip possessive 's (e.g. "applicant's" -> "applicant", "user's" -> "user")
  s = s.replace(/['’]s\b/g, '');

  // 3. Strip punctuation and special characters (keep letters, digits, spaces)
  s = s.replace(/[^a-z0-9\s]/g, ' ');

  // 4. Collapse whitespace
  s = s.replace(/\s+/g, ' ').trim();

  // 5. Expand abbreviations (whole-word match only)
  const words = s.split(' ');
  const expanded = words.map((word) => ABBREVIATIONS[word] ?? word);
  s = expanded.join(' ');

  // 6. Final collapse after expansion
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}
