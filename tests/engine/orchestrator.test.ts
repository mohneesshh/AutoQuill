import { describe, it, expect } from 'vitest';
import { orchestrateMatching } from '../../src/engine/matchOrchestrator';
import { FieldDescriptor, Profile } from '../../src/types';
import { getAllAnswers } from '../../src/storage/answerRepo';

describe('Match Orchestrator (Stages 0–3)', () => {
  const profile: Profile = {
    id: 'test_prof',
    name: 'Test Profile',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    facts: [
      {
        id: 'f1',
        key: 'full_name',
        label: 'Full Name',
        value: 'Mohneesh Gupta',
        type: 'text',
        aliases: ['name', 'applicant name'],
      },
      {
        id: 'f2',
        key: 'email',
        label: 'Email',
        value: 'mohneesh@example.com',
        type: 'email',
        aliases: ['email id'],
      },
      {
        id: 'f3',
        key: 'phone_number',
        label: 'Phone',
        value: '+1 555-123-4567',
        type: 'phone',
        aliases: ['mobile'],
      },
      {
        id: 'f4',
        key: 'gender',
        label: 'Gender',
        value: 'Male',
        type: 'choice',
        aliases: ['sex'],
        sensitive: true,
      },
      {
        id: 'f5',
        key: 'work_authorization',
        label: 'Work Authorization',
        value: 'Authorized to work without sponsorship',
        type: 'text',
        aliases: [],
      },
    ],
    experiences: [],
    education: [],
    documents: [],
    fields: [],
  };

  profile.fields = profile.facts.map((f) => ({
    id: f.id,
    key: f.key,
    displayLabel: f.label,
    value: f.value,
    fieldType: f.type,
    aliases: f.aliases,
    sensitive: f.sensitive,
  }));

  it('matches structural autocomplete tags with high confidence', () => {
    const descriptors: FieldDescriptor[] = [
      {
        handle: 'h1',
        label: 'What is your contact electronic address?',
        type: 'email',
        options: [],
        required: true,
        structural: { autocomplete: 'email' },
      },
    ];

    const results = orchestrateMatching(descriptors, profile);
    expect(results).toHaveLength(1);
    expect(results[0].tier).toBe('high');
    expect(results[0].suggestedValue).toBe('mohneesh@example.com');
  });

  it('matches open-ended narrative questions using offline semantic intent matching', async () => {
    const answers = await getAllAnswers();

    const descriptors: FieldDescriptor[] = [
      {
        handle: 'h2',
        label: 'Why are you interested in joining our company?',
        type: 'long_text',
        options: [],
        required: false,
        structural: {},
      },
      {
        handle: 'h3',
        label: 'Tell us about your background and experience',
        type: 'long_text',
        options: [],
        required: false,
        structural: {},
      },
    ];

    const results = orchestrateMatching(descriptors, profile, answers, null, {
      company: 'Acme Corp',
      role: 'Frontend Engineer',
    });

    expect(results).toHaveLength(2);
    expect(results[0].tier).toBe('high');
    expect(results[0].suggestedValue).toContain('Acme Corp');
    expect(results[0].suggestedValue).toContain('Frontend Engineer');

    expect(results[1].tier).toBe('high');
    expect(results[1].suggestedValue).toContain('technologist');
  });

  it('flags sensitive fields like gender with sensitive=true', () => {
    const descriptors: FieldDescriptor[] = [
      {
        handle: 'h4',
        label: 'Gender',
        type: 'choice',
        options: ['Male', 'Female', 'Decline to state'],
        required: false,
        structural: { autocomplete: 'sex' },
      },
    ];

    const results = orchestrateMatching(descriptors, profile);
    expect(results[0].sensitive).toBe(true);
    expect(results[0].suggestedValue).toBe('Male');
  });

  it('maps choice values to choice options correctly', () => {
    const descriptors: FieldDescriptor[] = [
      {
        handle: 'h5',
        label: 'Sex',
        type: 'choice',
        options: ['M', 'F', 'Other'],
        required: false,
        structural: {},
      },
    ];

    const results = orchestrateMatching(descriptors, profile);
    expect(results[0].suggestedValue).toBe('M');
  });
});
