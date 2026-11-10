// ============================================================
// AutoQuill — Profile Templates & Presets
// ============================================================
import { Profile, ProfileField } from '../types';

function createField(
  key: string,
  displayLabel: string,
  value: string,
  fieldType: ProfileField['fieldType'] = 'text',
  aliases: string[] = []
): ProfileField {
  return {
    id: `field_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key,
    displayLabel,
    value,
    fieldType,
    aliases,
  };
}

/** Pre-configured profile templates */
export const PROFILE_PRESETS: {
  id: string;
  name: string;
  description: string;
  createProfile: () => Profile;
}[] = [
  {
    id: 'student_college',
    name: 'College / Student Registration',
    description: 'Perfect for college events, clubs, hackathons, and webinars',
    createProfile: () => ({
      id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: 'College / Student',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fields: [
        createField('full_name', 'Full Name', '', 'text', ['name', 'your name', 'applicant name']),
        createField('email', 'Email Address', '', 'email', ['email id', 'mail', 'contact email']),
        createField('phone_number', 'Phone Number', '', 'phone', ['mobile number', 'phone no', 'whatsapp number']),
        createField('school', 'Institute Name', '', 'text', ['college name', 'university', 'institution', 'school']),
        createField('major', 'Course & Specialization', '', 'text', ['course', 'branch', 'stream', 'degree']),
        createField('graduation_year', 'Year of Graduation', '', 'text', ['grad year', 'passing year', 'batch']),
        createField('city_and_state', 'City & State', '', 'text', ['location', 'city state', 'city']),
        createField('linkedin', 'LinkedIn Profile', '', 'url', ['linkedin url', 'linkedin']),
        createField('github', 'GitHub Profile', '', 'url', ['github url', 'github username']),
      ],
    }),
  },
  {
    id: 'job_application',
    name: 'Job / Internship Application',
    description: 'Covers standard recruiter applications, portfolios, and tech screening',
    createProfile: () => ({
      id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: 'Job Application',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fields: [
        createField('full_name', 'Full Name', '', 'text', ['name', 'candidate name']),
        createField('email', 'Email Address', '', 'email', ['work email', 'contact email']),
        createField('phone_number', 'Phone Number', '', 'phone', ['mobile', 'cell phone']),
        createField('city_and_state', 'Current Location (City & State)', '', 'text', ['location', 'city']),
        createField('linkedin', 'LinkedIn URL', '', 'url', ['linkedin link', 'profile']),
        createField('github', 'GitHub / Portfolio', '', 'url', ['github link', 'code repository']),
        createField('website', 'Personal Website', '', 'url', ['portfolio url', 'blog']),
        createField('school', 'College / University', '', 'text', ['alma mater', 'institution']),
        createField('major', 'Degree / Major', '', 'text', ['field of study', 'qualification']),
        createField('graduation_year', 'Graduation Year', '', 'text', ['year of passing', 'expected graduation']),
        createField('work_experience', 'Years of Experience', '', 'text', ['total experience']),
        createField('occupation', 'Current Role / Title', '', 'text', ['designation', 'position']),
      ],
    }),
  },
  {
    id: 'general_personal',
    name: 'General Personal Info',
    description: 'Standard personal contact details for general surveys and registrations',
    createProfile: () => ({
      id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: 'Personal Details',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fields: [
        createField('full_name', 'Full Name', '', 'text'),
        createField('email', 'Email Address', '', 'email'),
        createField('phone_number', 'Phone Number', '', 'phone'),
        createField('address', 'Street Address', '', 'text'),
        createField('city', 'City', '', 'text'),
        createField('state', 'State', '', 'text'),
        createField('zip_code', 'Pin / Zip Code', '', 'text', ['postal code', 'pincode']),
        createField('country', 'Country', '', 'text', ['nationality']),
      ],
    }),
  },
];
