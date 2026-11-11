import { describe, it, expect } from 'vitest';
import { exportAllData, importData } from '../../src/storage/importExport';

describe('Storage Import & Export', () => {
  it('exports all profiles and answers as valid JSON', async () => {
    const jsonStr = await exportAllData();
    expect(jsonStr).toBeTypeOf('string');

    const parsed = JSON.parse(jsonStr);
    expect(parsed.version).toBe(2);
    expect(Array.isArray(parsed.profiles)).toBe(true);
    expect(Array.isArray(parsed.answerBank)).toBe(true);
    expect(parsed.profiles.length).toBeGreaterThan(0);
  });

  it('imports valid JSON payload safely', async () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      profiles: [
        {
          id: 'imported_test_p1',
          name: 'Imported Test Profile',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          facts: [
            {
              id: 'f_test',
              key: 'full_name',
              label: 'Full Name',
              value: 'Jane Doe',
              type: 'text',
              aliases: ['name'],
            },
          ],
          experiences: [],
          education: [],
          documents: [],
        },
      ],
      answerBank: [
        {
          id: 'ans_test',
          title: 'Custom Imported Answer',
          questionVariants: ['test question'],
          answer: 'This is an imported answer.',
          tags: ['test'],
          usageCount: 0,
        },
      ],
    };

    const res = await importData(JSON.stringify(payload));
    expect(res.success).toBe(true);
    expect(res.profilesCount).toBe(1);
    expect(res.answersCount).toBe(1);
  });

  it('gracefully handles malformed JSON input during import', async () => {
    const res = await importData('{ this is definitely not valid json }');
    expect(res.success).toBe(false);
    expect(res.error).toBeDefined();
  });
});

