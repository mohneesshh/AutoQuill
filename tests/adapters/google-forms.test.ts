import { describe, it, expect } from 'vitest';
import { GoogleFormsAdapter } from '../../src/content/adapters/google-forms';
import { orchestrateMatching } from '../../src/engine/matchOrchestrator';
import { PROFILE_PRESETS } from '../../src/storage/presets';
import { STARTER_ANSWERS } from '../../src/storage/answerRepo';

describe('Google Forms Adapter & Full Autofill Flow', () => {
  it('scans text inputs, textareas, and radio groups in Google Forms DOM', () => {
    const textInput = {
      tagName: 'INPUT',
      type: 'text',
      className: 'whsOnd',
      disabled: false,
      value: '',
      getAttribute: () => null,
      focus: () => { },
      dispatchEvent: () => true,
    };

    const emailInput = {
      tagName: 'INPUT',
      type: 'email',
      className: 'whsOnd',
      disabled: false,
      value: '',
      getAttribute: (a: string) => (a === 'autocomplete' ? 'email' : null),
      focus: () => { },
      dispatchEvent: () => true,
    };

    const textarea = {
      tagName: 'TEXTAREA',
      className: 'KHxj8b',
      disabled: false,
      value: '',
      getAttribute: () => null,
      focus: () => { },
      dispatchEvent: () => true,
    };

    const radioYes = {
      getAttribute: (a: string) => (a === 'data-value' ? 'Yes' : null),
      innerText: 'Yes',
      click: () => { },
      dispatchEvent: () => true,
      scrollIntoView: () => { },
    };
    const radioNo = {
      getAttribute: (a: string) => (a === 'data-value' ? 'No' : null),
      innerText: 'No',
      click: () => { },
      dispatchEvent: () => true,
      scrollIntoView: () => { },
    };

    const radioGroup = {
      getAttribute: (a: string) => (a === 'role' ? 'radiogroup' : null),
      querySelectorAll: (sel: string) => (sel.includes('radio') ? [radioYes, radioNo] : []),
    };

    const container1 = {
      querySelector: (sel: string) => {
        if (sel.includes('.M7eMe')) return { innerText: 'Full Name *' };
        if (sel.includes('input.whsOnd')) return textInput;
        return null;
      },
    };

    const container2 = {
      querySelector: (sel: string) => {
        if (sel.includes('.M7eMe')) return { innerText: 'Email Address *' };
        if (sel.includes('input.whsOnd')) return emailInput;
        return null;
      },
    };

    const container3 = {
      querySelector: (sel: string) => {
        if (sel.includes('.M7eMe')) return { innerText: 'Tell us about yourself' };
        if (sel.includes('textarea')) return textarea;
        return null;
      },
    };

    const container4 = {
      querySelector: (sel: string) => {
        if (sel.includes('.M7eMe')) return { innerText: 'Are you authorized to work in the US?' };
        if (sel.includes('radiogroup')) return radioGroup;
        return null;
      },
    };

    const mockRoot = {
      querySelectorAll: (sel: string) => {
        if (sel.includes('listitem') || sel.includes('Qr7Oae')) {
          return [container1, container2, container3, container4];
        }
        return [];
      },
    } as unknown as ParentNode;

    const adapter = new GoogleFormsAdapter();
    const descriptors = adapter.scan(mockRoot);

    expect(descriptors.length).toBe(4);

    // Check descriptors
    expect(descriptors[0].label).toBe('Full Name');
    expect(descriptors[0].required).toBe(true);

    expect(descriptors[1].label).toBe('Email Address');
    expect(descriptors[1].type).toBe('email');

    expect(descriptors[2].label).toBe('Tell us about yourself');
    expect(descriptors[2].type).toBe('long_text');

    expect(descriptors[3].label).toBe('Are you authorized to work in the US?');
    expect(descriptors[3].type).toBe('choice');
    expect(descriptors[3].options).toEqual(['Yes', 'No']);

    // Now test orchestrator matching on these descriptors
    const profile = PROFILE_PRESETS[1].createProfile(); // Job application preset
    const fullNameFact = profile.facts.find((f) => f.key === 'full_name');
    if (fullNameFact) fullNameFact.value = 'Alex Morgan';

    const emailFact = profile.facts.find((f) => f.key === 'email');
    if (emailFact) emailFact.value = 'alex.morgan@stanford.edu';

    const workAuthFact = profile.facts.find((f) => f.key === 'work_authorization');
    if (workAuthFact) workAuthFact.value = 'Authorized to work without sponsorship';

    const suggestions = orchestrateMatching(
      descriptors,
      profile,
      STARTER_ANSWERS,
      undefined,
      { company: 'Acme Corp', role: 'Software Engineer' }
    );

    expect(suggestions.length).toBe(4);

    // Full Name
    expect(suggestions[0].suggestedValue).toBe('Alex Morgan');
    expect(suggestions[0].tier).toBe('high');

    // Email
    expect(suggestions[1].suggestedValue).toBe('alex.morgan@stanford.edu');
    expect(suggestions[1].tier).toBe('high');

    // Tell us about yourself (matches semantic answer bank)
    expect(suggestions[2].tier).toBe('high');
    expect(suggestions[2].source).toBe('answer');
    expect(suggestions[2].suggestedValue.length).toBeGreaterThan(20);

    // Work auth choice mapping: maps stored "Authorized..." to "Yes" choice option
    expect(suggestions[3].tier).toBe('high');
    expect(suggestions[3].suggestedValue).toBe('Yes');
  });
});