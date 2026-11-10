// ============================================================
// AutoQuill — Tests: matcher.ts
// ============================================================
import { describe, it, expect } from 'vitest';
import { matchField, matchAllFields } from '../../src/engine/matcher';
import { buildTrieFromProfile } from '../../src/engine/matcher';
import { buildSynonymLookup } from '../../src/engine/synonymDictionary';
import type { ProfileField, DOMField } from '../../src/types';

const mockProfileFields: ProfileField[] = [
  {
    id: 'f1',
    key: 'full_name',
    displayLabel: 'Full Name',
    value: 'Alex Mercer',
    fieldType: 'text',
    aliases: ['name', 'applicant name', 'full legal name'],
  },
  {
    id: 'f2',
    key: 'email',
    displayLabel: 'Email Address',
    value: 'alex@example.com',
    fieldType: 'email',
    aliases: ['e-mail', 'personal email'],
  },
  {
    id: 'f3',
    key: 'phone_number',
    displayLabel: 'Phone Number',
    value: '+15551234567',
    fieldType: 'phone',
    aliases: ['mobile', 'cell phone'],
  },
  {
    id: 'f4',
    key: 'date_of_birth',
    displayLabel: 'Date of Birth',
    value: '1995-04-12',
    fieldType: 'date',
    aliases: ['birthday', 'dob'],
  },
];

describe('matcher pipeline', () => {
  const trie = buildTrieFromProfile(mockProfileFields);
  const synonymLookup = buildSynonymLookup();

  it('matches exact and alias variants with high confidence', () => {
    const dummyEl = {} as HTMLElement;
    const variants = [
      'Full Name',
      'FullName',
      'Your name',
      'Name*',
      "Applicant's Full Legal Name",
    ];

    for (const v of variants) {
      const domField: DOMField = {
        domRef: dummyEl,
        rawLabel: v,
        fieldType: 'text',
        isRequired: true,
        options: [],
      };
      const result = matchField(domField, mockProfileFields, trie, synonymLookup);
      expect(result.matchedProfileField?.key).toBe('full_name');
      expect(result.confidence).toBeGreaterThanOrEqual(0.55);
      expect(result.tier).toBe('high');
    }
  });

  it('handles abbreviations via synonym dictionary & normalizer', () => {
    const dummyEl = {} as HTMLElement;
    const domField: DOMField = {
      domRef: dummyEl,
      rawLabel: 'DOB',
      fieldType: 'date',
      isRequired: false,
      options: [],
    };
    const result = matchField(domField, mockProfileFields, trie, synonymLookup);
    expect(result.matchedProfileField?.key).toBe('date_of_birth');
    expect(result.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('filters out incompatible field types', () => {
    const dummyEl = {} as HTMLElement;
    // DOB is 'date', if DOM field is 'choice', it should not match
    const domField: DOMField = {
      domRef: dummyEl,
      rawLabel: 'Date of Birth',
      fieldType: 'choice',
      isRequired: false,
      options: ['Option A', 'Option B'],
    };
    const result = matchField(domField, mockProfileFields, trie, synonymLookup);
    expect(result.tier).toBe('none');
  });

  it('skips fields in external reference / emergency contact sections', () => {
    const dummyEl = {} as HTMLElement;
    const domField: DOMField = {
      domRef: dummyEl,
      rawLabel: 'Full Name',
      fieldType: 'text',
      isRequired: true,
      options: [],
      sectionHeading: 'Emergency Contact Information',
    };
    const result = matchField(domField, mockProfileFields, trie, synonymLookup);
    expect(result.tier).toBe('skipped');
    expect(result.confidence).toBe(0);
  });
});
