import { describe, it, expect } from 'vitest';
import { PROFILE_PRESETS } from '../../src/storage/presets';

describe('Profile Presets', () => {
  it('should define at least 3 distinct starter templates', () => {
    expect(PROFILE_PRESETS.length).toBeGreaterThanOrEqual(3);
  });

  it('student preset includes essential college event registration fields', () => {
    const studentPreset = PROFILE_PRESETS.find((p) => p.id === 'student_college');
    expect(studentPreset).toBeDefined();

    const profile = studentPreset!.createProfile();
    expect(profile.fields.length).toBeGreaterThan(5);

    const keys = profile.fields.map((f) => f.key);
    expect(keys).toContain('full_name');
    expect(keys).toContain('email');
    expect(keys).toContain('phone_number');
    expect(keys).toContain('school');
    expect(keys).toContain('major');
    expect(keys).toContain('graduation_year');
    expect(keys).toContain('city_and_state');
  });

  it('job application preset includes career and portfolio fields', () => {
    const jobPreset = PROFILE_PRESETS.find((p) => p.id === 'job_application');
    expect(jobPreset).toBeDefined();

    const profile = jobPreset!.createProfile();
    const keys = profile.fields.map((f) => f.key);
    expect(keys).toContain('linkedin');
    expect(keys).toContain('github');
    expect(keys).toContain('website');
  });
});
