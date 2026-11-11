// ============================================================
// AutoQuill — Profile Templates & Presets (v2)
// ============================================================
import { Profile, ProfileField, Fact, Experience, Education } from '../types';

function createFact(
  key: string,
  label: string,
  value: string,
  type: Fact['type'] = 'text',
  aliases: string[] = [],
  sensitive = false
): Fact {
  return {
    id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key,
    label,
    value,
    type,
    aliases,
    sensitive,
  };
}

function factToField(fact: Fact): ProfileField {
  return {
    id: fact.id,
    key: fact.key,
    displayLabel: fact.label,
    value: fact.value,
    fieldType: fact.type,
    aliases: fact.aliases,
    sensitive: fact.sensitive,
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
    createProfile: () => {
      const facts: Fact[] = [
        createFact('full_name', 'Full Name', '', 'text', ['name', 'your name', 'applicant name', 'candidate name']),
        createFact('email', 'Email Address', '', 'email', ['email id', 'mail', 'contact email', 'personal email']),
        createFact('phone_number', 'Phone Number', '', 'phone', ['mobile number', 'phone no', 'whatsapp number', 'contact number']),
        createFact('school', 'Institute Name', '', 'text', ['college name', 'university', 'institute', 'school', 'alma mater']),
        createFact('major', 'Course & Specialization', '', 'text', ['course', 'branch', 'stream', 'degree', 'field of study']),
        createFact('graduation_year', 'Year of Graduation', '', 'text', ['grad year', 'passing year', 'batch', 'expected graduation']),
        createFact('city_and_state', 'City & State', '', 'text', ['location', 'city state', 'city', 'current location', 'where do you live']),
        createFact('linkedin', 'LinkedIn Profile', '', 'url', ['linkedin url', 'linkedin link', 'linkedin']),
        createFact('github', 'GitHub Profile', '', 'url', ['github url', 'github link', 'code repository']),
      ];

      const education: Education[] = [
        {
          id: `edu_${Date.now()}`,
          institution: '',
          degree: 'Bachelor of Technology',
          field: 'Computer Science',
          start: '2022',
          end: '2026',
        },
      ];

      return {
        id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: 'College / Student',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        facts,
        experiences: [],
        education,
        documents: [],
        fields: facts.map(factToField),
      };
    },
  },
  {
    id: 'job_application',
    name: 'Job / Internship Application',
    description: 'Covers standard recruiter applications, portfolios, and tech screening',
    createProfile: () => {
      const facts: Fact[] = [
        createFact('full_name', 'Full Name', '', 'text', ['name', 'candidate name', 'applicant name']),
        createFact('email', 'Email Address', '', 'email', ['work email', 'contact email', 'email id']),
        createFact('phone_number', 'Phone Number', '', 'phone', ['mobile', 'cell phone', 'contact number']),
        createFact('city_and_state', 'Current Location', '', 'text', ['location', 'city', 'where are you based', 'where do you live']),
        createFact('linkedin', 'LinkedIn URL', '', 'url', ['linkedin link', 'profile', 'linkedin']),
        createFact('github', 'GitHub / Portfolio', '', 'url', ['github link', 'code repository']),
        createFact('website', 'Personal Website', '', 'url', ['portfolio url', 'blog', 'personal site']),
        createFact('school', 'College / University', '', 'text', ['alma mater', 'institute', 'institution']),
        createFact('major', 'Degree / Major', '', 'text', ['field of study', 'qualification', 'degree']),
        createFact('graduation_year', 'Graduation Year', '', 'text', ['year of passing', 'expected graduation']),
        createFact('work_experience', 'Years of Experience', '', 'text', ['total experience', 'experience']),
        createFact('occupation', 'Current Role / Title', '', 'text', ['designation', 'position', 'job title']),
        createFact('notice_period', 'Notice Period', 'Immediate', 'text', ['notice', 'availability to join']),
        createFact('work_authorization', 'Work Authorization', 'Authorized to work without sponsorship', 'text', [
          'visa status',
          'eligible to work',
          'sponsorship required',
          'authorized to work',
          'are you authorized to work in the us',
          'are you legally authorized to work',
        ]),
        createFact('gender', 'Gender', '', 'text', ['sex'], true),
      ];

      const experiences: Experience[] = [
        {
          id: `exp_${Date.now()}`,
          company: '',
          title: '',
          location: '',
          start: '2023',
          end: 'present',
          description: '',
          skills: [],
        },
      ];

      return {
        id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: 'Job Application',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        facts,
        experiences,
        education: [],
        documents: [],
        fields: facts.map(factToField),
      };
    },
  },
  {
    id: 'general_personal',
    name: 'General Personal Info',
    description: 'Standard personal contact details for general surveys and registrations',
    createProfile: () => {
      const facts: Fact[] = [
        createFact('full_name', 'Full Name', '', 'text', ['name', 'your name']),
        createFact('email', 'Email Address', '', 'email', ['e-mail', 'mail']),
        createFact('phone_number', 'Phone Number', '', 'phone', ['telephone', 'mobile']),
        createFact('address', 'Street Address', '', 'text', ['home address', 'residential address']),
        createFact('city', 'City', '', 'text', ['town']),
        createFact('state', 'State', '', 'text', ['province', 'region']),
        createFact('zip_code', 'Pin / Zip Code', '', 'text', ['postal code', 'pincode', 'postcode']),
        createFact('country', 'Country', '', 'text', ['nationality country', 'nation']),
        createFact('date_of_birth', 'Date of Birth', '', 'date', ['birthday', 'birth date'], true),
      ];

      return {
        id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: 'Personal Details',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        facts,
        experiences: [],
        education: [],
        documents: [],
        fields: facts.map(factToField),
      };
    },
  },
];
