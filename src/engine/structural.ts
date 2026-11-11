// ============================================================
// AutoQuill — Matching Engine: Structural Hints
// ============================================================
import { CanonicalKey, FieldDescriptor } from '../types';

/** Map HTML autocomplete tokens to canonical keys */
const AUTOCOMPLETE_MAP: Record<string, CanonicalKey> = {
  name: 'full_name',
  'given-name': 'first_name',
  'additional-name': 'middle_name',
  'family-name': 'last_name',
  nickname: 'nickname',
  email: 'email',
  tel: 'phone_number',
  'tel-national': 'phone_number',
  'street-address': 'address',
  'address-line1': 'address',
  'address-line2': 'address_line_2',
  'address-level2': 'city',
  'address-level1': 'state',
  'postal-code': 'zip_code',
  country: 'country',
  'country-name': 'country',
  bday: 'date_of_birth',
  sex: 'gender',
  organization: 'company_name',
  'organization-title': 'occupation',
  url: 'website',
};

/** Common patterns in HTML name / id attributes */
const ATTRIBUTE_PATTERNS: Array<{ pattern: RegExp; key: CanonicalKey }> = [
  { pattern: /(?:^|[_\-])email(?:[_\-]|$)/i, key: 'email' },
  { pattern: /(?:^|[_\-])(?:phone|mobile|telephone|cell)(?:[_\-]|$)/i, key: 'phone_number' },
  { pattern: /(?:^|[_\-])(?:first[_\-]?name|fname)(?:[_\-]|$)/i, key: 'first_name' },
  { pattern: /(?:^|[_\-])(?:last[_\-]?name|lname|surname)(?:[_\-]|$)/i, key: 'last_name' },
  { pattern: /(?:^|[_\-])(?:full[_\-]?name)(?:[_\-]|$)/i, key: 'full_name' },
  { pattern: /(?:^|[_\-])linkedin(?:[_\-]|$)/i, key: 'linkedin' },
  { pattern: /(?:^|[_\-])github(?:[_\-]|$)/i, key: 'github' },
  { pattern: /(?:^|[_\-])website|portfolio(?:[_\-]|$)/i, key: 'website' },
  { pattern: /(?:^|[_\-])(?:school|college|university|institute)(?:[_\-]|$)/i, key: 'school' },
  { pattern: /(?:^|[_\-])(?:major|degree|course)(?:[_\-]|$)/i, key: 'major' },
  { pattern: /(?:^|[_\-])(?:zip|postal|pincode)(?:[_\-]|$)/i, key: 'zip_code' },
  { pattern: /(?:^|[_\-])city(?:[_\-]|$)/i, key: 'city' },
  { pattern: /(?:^|[_\-])state(?:[_\-]|$)/i, key: 'state' },
  { pattern: /(?:^|[_\-])country(?:[_\-]|$)/i, key: 'country' },
  { pattern: /(?:^|[_\-])(?:company|employer)(?:[_\-]|$)/i, key: 'company_name' },
  { pattern: /(?:^|[_\-])(?:role|title|designation|occupation)(?:[_\-]|$)/i, key: 'occupation' },
];

/**
 * Check structural attributes of a field descriptor (autocomplete, name, id)
 * Returns the matching canonical key if detected, along with confidence.
 */
export function matchStructuralHints(
  descriptor: FieldDescriptor
): { key: CanonicalKey; confidence: number } | null {
  const { autocomplete, name, id, inputType } = descriptor.structural || {};

  // 1. Check autocomplete attribute
  if (autocomplete) {
    const tokens = autocomplete.toLowerCase().split(/\s+/);
    for (const token of tokens) {
      if (AUTOCOMPLETE_MAP[token]) {
        return { key: AUTOCOMPLETE_MAP[token], confidence: 0.95 };
      }
    }
  }

  // 2. Check input type
  if (inputType === 'email') {
    return { key: 'email', confidence: 0.85 };
  }
  if (inputType === 'tel') {
    return { key: 'phone_number', confidence: 0.85 };
  }

  // 3. Check name attribute
  if (name) {
    for (const rule of ATTRIBUTE_PATTERNS) {
      if (rule.pattern.test(name)) {
        return { key: rule.key, confidence: 0.88 };
      }
    }
  }

  // 4. Check id attribute
  if (id) {
    for (const rule of ATTRIBUTE_PATTERNS) {
      if (rule.pattern.test(id)) {
        return { key: rule.key, confidence: 0.82 };
      }
    }
  }

  return null;
}
