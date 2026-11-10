import { describe, it, expect } from 'vitest';
import { matchAllFields } from '../../src/engine/matcher';
import { PROFILE_PRESETS } from '../../src/storage/presets';
import { DOMField } from '../../src/types';
import { cleanLabel } from '../../src/content/dom-utils';

describe('Real Google Form fields matching (TIT Drone Society)', () => {
  const studentPreset = PROFILE_PRESETS.find((p) => p.id === 'student_college');
  const profile = studentPreset!.createProfile();

  // Populate some test values
  for (const f of profile.fields) {
    if (f.key === 'phone_number') f.value = '9876543210';
    if (f.key === 'school') f.value = 'Technocrats Institute of Technology';
    if (f.key === 'major') f.value = 'B.Tech Computer Science';
    if (f.key === 'graduation_year') f.value = '2026';
    if (f.key === 'city_and_state') f.value = 'Bhopal, MP';
  }

  it('matches all 5 real-world Google Form fields with high confidence', () => {
    const rawFormQuestions = [
      { label: 'Phone Number *', type: 'phone' as const },
      { label: 'Institute Name *', type: 'text' as const },
      { label: 'Course & Specialization *', type: 'text' as const },
      { label: 'Year of Graduation? *', type: 'choice' as const },
      { label: 'City & State *', type: 'text' as const },
    ];

    const domFields: DOMField[] = rawFormQuestions.map((q) => ({
      domRef: {} as HTMLElement,
      rawLabel: cleanLabel(q.label),
      fieldType: q.type,
      isRequired: true,
      options: q.type === 'choice' ? ['2024', '2025', '2026', '2027'] : [],
    }));

    const results = matchAllFields(domFields, profile.fields);

    expect(results).toHaveLength(5);

    // 1. Phone Number
    expect(results[0].tier).toBe('high');
    expect(results[0].matchedProfileField?.key).toBe('phone_number');
    expect(results[0].matchedProfileField?.value).toBe('9876543210');

    // 2. Institute Name
    expect(results[1].tier).toBe('high');
    expect(results[1].matchedProfileField?.key).toBe('school');
    expect(results[1].matchedProfileField?.value).toBe('Technocrats Institute of Technology');

    // 3. Course & Specialization
    expect(results[2].tier).toBe('high');
    expect(results[2].matchedProfileField?.key).toBe('major');
    expect(results[2].matchedProfileField?.value).toBe('B.Tech Computer Science');

    // 4. Year of Graduation
    expect(results[3].tier).toBe('high');
    expect(results[3].matchedProfileField?.key).toBe('graduation_year');
    expect(results[3].matchedProfileField?.value).toBe('2026');

    // 5. City & State
    expect(results[4].tier).toBe('high');
    expect(results[4].matchedProfileField?.key).toBe('city_and_state');
    expect(results[4].matchedProfileField?.value).toBe('Bhopal, MP');
  });
});
