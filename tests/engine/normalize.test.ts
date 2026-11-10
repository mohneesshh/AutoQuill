// ============================================================
// AutoQuill — Tests: normalize.ts
// ============================================================
import { describe, it, expect } from 'vitest';
import { normalize } from '../../src/engine/normalize';

describe('normalize', () => {
  it('lowercases the input', () => {
    expect(normalize('Full Name')).toBe('full name');
    expect(normalize('EMAIL ADDRESS')).toBe('email address');
  });

  it('strips asterisks and punctuation', () => {
    expect(normalize('Name*')).toBe('name');
    expect(normalize('Phone #:')).toBe('phone');
    expect(normalize('Email:')).toBe('email');
  });

  it('strips emoji', () => {
    expect(normalize('📧 Email')).toBe('email');
    expect(normalize('🎉 Your Name 🎉')).toBe('your name');
  });

  it('collapses whitespace', () => {
    expect(normalize('  Full    Name  ')).toBe('full name');
    expect(normalize('\tEmail\n\nAddress')).toBe('email address');
  });

  it('expands common abbreviations', () => {
    expect(normalize('DOB')).toBe('date of birth');
    expect(normalize('Tel No.')).toBe('telephone number');
    expect(normalize('Ph No')).toBe('phone number');
  });

  it('handles combined transformations', () => {
    expect(normalize("Applicant's Full Name*")).toBe('applicant full name');
    expect(normalize('📞 Tel. No.:')).toBe('telephone number');
    expect(normalize('D.O.B')).toBe('date of birth');
  });

  it('returns empty string for empty/whitespace input', () => {
    expect(normalize('')).toBe('');
    expect(normalize('   ')).toBe('');
    expect(normalize('***')).toBe('');
  });

  it('handles camelCase and PascalCase by splitting into separate words', () => {
    expect(normalize('FullName')).toBe('full name');
    expect(normalize('firstName')).toBe('first name');
  });

  it('preserves digits', () => {
    expect(normalize('Address Line 1')).toBe('address line 1');
    expect(normalize('Phone 2')).toBe('phone 2');
  });
});
