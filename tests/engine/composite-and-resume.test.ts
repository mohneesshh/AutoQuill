import { describe, it, expect } from 'vitest';
import { matchAllFields, expandSyntheticFields } from '../../src/engine/matcher';
import { parseResumeText } from '../../src/resume/resumeExtractor';
import { ProfileField, DOMField } from '../../src/types';
import { cleanLabel } from '../../src/content/dom-utils';

describe('Composite & Flexible Field Matching', () => {
  it('synthesizes location when city and country are present and form asks "where do you live?" or "where are you based?"', () => {
    const profileFields: ProfileField[] = [
      {
        id: '1',
        key: 'city',
        displayLabel: 'City',
        value: 'Bhopal',
        fieldType: 'text',
        aliases: [],
      },
      {
        id: '2',
        key: 'country',
        displayLabel: 'Country',
        value: 'India',
        fieldType: 'text',
        aliases: [],
      },
    ];

    const questions = [
      'Where do you live?',
      'Where are you based?',
      'Current Location',
      'City and Country',
    ];

    for (const q of questions) {
      const domField: DOMField = {
        domRef: {} as HTMLElement,
        rawLabel: cleanLabel(q),
        fieldType: 'text',
        isRequired: false,
        options: [],
      };

      const results = matchAllFields([domField], profileFields);
      expect(results[0].tier).toBe('high');
      expect(results[0].matchedProfileField).toBeDefined();
      expect(results[0].matchedProfileField?.value).toBe('Bhopal, India');
    }
  });

  it('matches field saved as "name" when form asks for "Full Name" or "Your Name"', () => {
    const profileFields: ProfileField[] = [
      {
        id: '1',
        key: 'name',
        displayLabel: 'Name',
        value: 'Mohneesh Gupta',
        fieldType: 'text',
        aliases: [],
      },
    ];

    const domField: DOMField = {
      domRef: {} as HTMLElement,
      rawLabel: 'Full Name *',
      fieldType: 'text',
      isRequired: true,
      options: [],
    };

    const results = matchAllFields([domField], profileFields);
    expect(results[0].tier).toBe('high');
    expect(results[0].matchedProfileField?.value).toBe('Mohneesh Gupta');
  });

  it('splits full_name into first_name and last_name when needed', () => {
    const profileFields: ProfileField[] = [
      {
        id: '1',
        key: 'full_name',
        displayLabel: 'Full Name',
        value: 'Mohneesh Gupta',
        fieldType: 'text',
        aliases: [],
      },
    ];

    const domFields: DOMField[] = [
      {
        domRef: {} as HTMLElement,
        rawLabel: 'First Name',
        fieldType: 'text',
        isRequired: true,
        options: [],
      },
      {
        domRef: {} as HTMLElement,
        rawLabel: 'Last Name',
        fieldType: 'text',
        isRequired: true,
        options: [],
      },
    ];

    const results = matchAllFields(domFields, profileFields);
    expect(results[0].tier).toBe('high');
    expect(results[0].matchedProfileField?.value).toBe('Mohneesh');
    expect(results[1].tier).toBe('high');
    expect(results[1].matchedProfileField?.value).toBe('Gupta');
  });
});

describe('Offline Resume Parser', () => {
  const sampleResume = `
    Mohneesh Gupta
    mohneesh@example.com | +91 9876543210 | Bhopal, MP
    https://linkedin.com/in/mohneesh-gupta
    https://github.com/mohneeshgupta
    https://mohneesh.dev

    EDUCATION
    Technocrats Institute of Technology
    Bachelor of Technology in Computer Science
    2022 - 2026

    SKILLS
    JavaScript, TypeScript, React, Python, C++, Docker, Git, REST API, Machine Learning
  `;

  it('heuristically extracts key details from resume text', () => {
    const extracted = parseResumeText(sampleResume);

    expect(extracted.fullName).toBe('Mohneesh Gupta');
    expect(extracted.email).toBe('mohneesh@example.com');
    expect(extracted.phone).toContain('9876543210');
    expect(extracted.linkedin).toContain('linkedin.com/in/mohneesh-gupta');
    expect(extracted.github).toContain('github.com/mohneeshgupta');
    expect(extracted.website).toBe('https://mohneesh.dev');
    expect(extracted.school).toContain('Technocrats Institute of Technology');
    expect(extracted.major).toContain('Computer Science');
    expect(extracted.graduationYear).toBe('2026');
    expect(extracted.cityAndState).toContain('Bhopal, MP');
    expect(extracted.skills).toContain('React');
    expect(extracted.skills).toContain('Python');
  });
});
