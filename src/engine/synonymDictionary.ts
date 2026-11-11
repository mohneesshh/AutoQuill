// ============================================================
// AutoQuill — Matching Engine: Synonym Dictionary
// ============================================================
// A built-in dictionary mapping ~50 common form field types
// to their commonly-seen alternate labels. This is the
// "knowledge base" that ships with the extension.

export interface SynonymEntry {
  /** Canonical field key */
  canonicalKey: string;
  /** All known alternate labels for this field type */
  alternates: string[];
}

/**
 * Built-in synonym dictionary. Each entry maps a canonical field key
 * to a list of alternate labels commonly seen in real-world forms.
 * All values should be lowercase and already normalized.
 */
export const SYNONYM_DICTIONARY: SynonymEntry[] = [
  // ---- Identity / Name ----
  {
    canonicalKey: 'full_name',
    alternates: [
      'full name', 'name', 'your name', 'applicant name', 'applicant full name',
      'legal name', 'full legal name', 'applicants full legal name', 'applicant full legal name',
      'candidate name', 'respondent name', 'participant name',
      'complete name', 'name of applicant', 'name of participant',
    ],
  },
  {
    canonicalKey: 'first_name',
    alternates: [
      'first name', 'given name', 'forename', 'fname',
      'your first name', 'applicant first name',
    ],
  },
  {
    canonicalKey: 'last_name',
    alternates: [
      'last name', 'surname', 'family name', 'lname',
      'your last name', 'applicant last name',
    ],
  },
  {
    canonicalKey: 'middle_name',
    alternates: [
      'middle name', 'middle initial', 'mi',
    ],
  },
  {
    canonicalKey: 'nickname',
    alternates: [
      'nickname', 'preferred name', 'display name', 'alias',
      'goes by', 'known as',
    ],
  },

  // ---- Contact ----
  {
    canonicalKey: 'email',
    alternates: [
      'email', 'email address', 'e mail', 'e mail address',
      'your email', 'contact email', 'email id', 'mail',
      'primary email', 'work email', 'personal email',
    ],
  },
  {
    canonicalKey: 'phone_number',
    alternates: [
      'phone number', 'phone', 'telephone', 'telephone number',
      'mobile number', 'mobile', 'cell phone', 'cell',
      'contact number', 'your phone number', 'phone no',
      'mobile no', 'whatsapp number', 'primary phone',
    ],
  },
  {
    canonicalKey: 'alternate_phone',
    alternates: [
      'alternate phone', 'secondary phone', 'other phone',
      'home phone', 'landline', 'alternate contact number',
    ],
  },

  // ---- Address ----
  {
    canonicalKey: 'address',
    alternates: [
      'address', 'street address', 'mailing address',
      'home address', 'residential address', 'current address',
      'address line 1', 'address 1', 'your address',
    ],
  },
  {
    canonicalKey: 'address_line_2',
    alternates: [
      'address line 2', 'address 2', 'apt suite unit',
      'apartment', 'suite', 'unit',
    ],
  },
  {
    canonicalKey: 'city',
    alternates: [
      'city', 'town', 'city town', 'municipality',
      'your city',
    ],
  },
  {
    canonicalKey: 'state',
    alternates: [
      'state', 'province', 'state province', 'region',
      'your state', 'state region',
    ],
  },
  {
    canonicalKey: 'city_and_state',
    alternates: [
      'city and state', 'city state', 'city and province', 'city & state',
      'city state province', 'city / state', 'location city state',
      'city and country', 'city & country', 'city / country', 'city country',
    ],
  },
  {
    canonicalKey: 'location',
    alternates: [
      'location', 'current location', 'where do you live', 'where are you based',
      'where are you located', 'place of residence', 'residence', 'based in',
      'your location', 'living in', 'currently based in', 'home city',
    ],
  },
  {
    canonicalKey: 'zip_code',
    alternates: [
      'zip code', 'zip', 'postal code', 'postcode',
      'pin code', 'pincode', 'area code',
    ],
  },
  {
    canonicalKey: 'country',
    alternates: [
      'country', 'nation', 'country of residence',
      'your country', 'nationality country',
    ],
  },

  // ---- Personal Details ----
  {
    canonicalKey: 'date_of_birth',
    alternates: [
      'date of birth', 'birthday', 'birth date', 'birthdate',
      'born on', 'your birthday', 'your date of birth',
    ],
  },
  {
    canonicalKey: 'gender',
    alternates: [
      'gender', 'sex', 'gender identity', 'your gender',
      'biological sex',
    ],
  },
  {
    canonicalKey: 'age',
    alternates: [
      'age', 'your age', 'current age', 'how old',
    ],
  },
  {
    canonicalKey: 'nationality',
    alternates: [
      'nationality', 'citizenship', 'country of citizenship',
    ],
  },
  {
    canonicalKey: 'marital_status',
    alternates: [
      'marital status', 'relationship status',
    ],
  },

  // ---- Professional ----
  {
    canonicalKey: 'occupation',
    alternates: [
      'occupation', 'job title', 'position', 'role',
      'current position', 'designation', 'title',
      'your occupation', 'professional title', 'current role',
    ],
  },
  {
    canonicalKey: 'company_name',
    alternates: [
      'company name', 'company', 'organization', 'employer',
      'current employer', 'workplace', 'firm',
      'organization name', 'employer name', 'where do you work',
    ],
  },
  {
    canonicalKey: 'department',
    alternates: [
      'department', 'division', 'team', 'unit',
      'your department',
    ],
  },
  {
    canonicalKey: 'work_experience',
    alternates: [
      'work experience', 'experience', 'years of experience',
      'total experience', 'professional experience',
    ],
  },
  {
    canonicalKey: 'linkedin',
    alternates: [
      'linkedin', 'linkedin profile', 'linkedin url',
      'linkedin link', 'your linkedin',
    ],
  },
  {
    canonicalKey: 'website',
    alternates: [
      'website', 'personal website', 'portfolio', 'blog',
      'your website', 'homepage', 'web page', 'portfolio url',
      'portfolio link', 'personal url',
    ],
  },
  {
    canonicalKey: 'github',
    alternates: [
      'github', 'github profile', 'github url',
      'github link', 'github username',
    ],
  },
  {
    canonicalKey: 'twitter',
    alternates: [
      'twitter', 'twitter handle', 'x handle',
      'twitter profile', 'x profile',
    ],
  },

  // ---- Education ----
  {
    canonicalKey: 'education',
    alternates: [
      'education', 'highest education', 'educational qualification',
      'degree', 'qualification', 'academic background',
      'highest degree', 'educational background',
    ],
  },
  {
    canonicalKey: 'school',
    alternates: [
      'school', 'university', 'college', 'institution', 'institute',
      'alma mater', 'school name', 'university name',
      'college name', 'institution name', 'institute name',
      'college or institute', 'name of institute', 'name of college',
    ],
  },
  {
    canonicalKey: 'major',
    alternates: [
      'major', 'field of study', 'specialization', 'concentration',
      'course', 'program', 'discipline', 'subject',
      'course and specialization', 'course specialization', 'course and branch',
      'branch', 'stream', 'degree and branch', 'branch of study',
    ],
  },
  {
    canonicalKey: 'graduation_year',
    alternates: [
      'graduation year', 'year of graduation', 'grad year',
      'expected graduation', 'class of', 'graduating year',
      'year of passing',
    ],
  },
  {
    canonicalKey: 'gpa',
    alternates: [
      'grade point average', 'gpa', 'cgpa', 'grades',
      'academic score', 'cumulative gpa',
    ],
  },

  // ---- Skills / Interests ----
  {
    canonicalKey: 'skills',
    alternates: [
      'skills', 'technical skills', 'key skills',
      'competencies', 'proficiencies', 'areas of expertise',
    ],
  },
  {
    canonicalKey: 'interests',
    alternates: [
      'interests', 'hobbies', 'hobbies and interests',
      'personal interests', 'leisure activities',
    ],
  },
  {
    canonicalKey: 'languages',
    alternates: [
      'languages', 'languages known', 'language proficiency',
      'spoken languages', 'languages spoken',
    ],
  },

  // ---- Form-specific ----
  {
    canonicalKey: 'dietary_restrictions',
    alternates: [
      'dietary restrictions', 'dietary requirements', 'food allergies',
      'dietary needs', 'food preferences', 'dietary preference',
    ],
  },
  {
    canonicalKey: 'tshirt_size',
    alternates: [
      'tshirt size', 't shirt size', 'shirt size',
      'apparel size', 'clothing size', 'size',
    ],
  },
  {
    canonicalKey: 'emergency_contact_name',
    alternates: [
      'emergency contact name', 'emergency contact',
      'emergency person', 'in case of emergency',
    ],
  },
  {
    canonicalKey: 'emergency_contact_phone',
    alternates: [
      'emergency contact phone', 'emergency phone',
      'emergency number', 'emergency contact number',
    ],
  },

  // ---- Bio / Long text ----
  {
    canonicalKey: 'bio',
    alternates: [
      'bio', 'biography', 'about me', 'about yourself',
      'tell us about yourself', 'brief introduction',
      'self introduction', 'short bio', 'personal summary',
      'professional summary', 'summary',
    ],
  },
  {
    canonicalKey: 'cover_letter',
    alternates: [
      'cover letter', 'motivation letter', 'statement of purpose',
      'personal statement', 'why do you want to join',
      'why should we select you', 'why are you interested',
    ],
  },
  {
    canonicalKey: 'additional_info',
    alternates: [
      'additional information', 'additional comments',
      'anything else', 'other information', 'comments',
      'notes', 'remarks', 'other details',
    ],
  },

  // ---- Event-specific ----
  {
    canonicalKey: 'event_name',
    alternates: [
      'event name', 'event', 'conference', 'workshop',
      'meetup', 'hackathon',
    ],
  },
  {
    canonicalKey: 'attendees',
    alternates: [
      'number of attendees', 'guests', 'party size',
      'number of guests', 'how many attendees',
    ],
  },
  {
    canonicalKey: 'availability',
    alternates: [
      'availability', 'available dates', 'when are you available',
      'preferred date', 'preferred time',
    ],
  },

  // ---- Government / ID ----
  {
    canonicalKey: 'ssn',
    alternates: [
      'social security number', 'ssn',
    ],
  },
  {
    canonicalKey: 'passport_number',
    alternates: [
      'passport number', 'passport no', 'passport',
    ],
  },
  {
    canonicalKey: 'drivers_license',
    alternates: [
      'drivers license', 'driver license', 'dl number',
      'license number', 'driving license',
    ],
  },

  // ---- Salary / Compensation ----
  {
    canonicalKey: 'salary_expectation',
    alternates: [
      'salary expectation', 'expected salary', 'desired salary',
      'compensation expectation', 'salary requirement',
      'expected ctc', 'current ctc',
    ],
  },
  {
    canonicalKey: 'start_date',
    alternates: [
      'start date', 'joining date', 'available from',
      'earliest start date', 'when can you start',
      'notice period', 'earliest joining date',
    ],
  },
  {
    canonicalKey: 'work_authorization',
    alternates: [
      'work authorization', 'authorized to work', 'are you authorized to work',
      'are you authorized to work in the us', 'are you legally authorized to work',
      'are you legally authorized to work in the united states', 'work permit',
      'visa status', 'eligible to work', 'legally authorized',
    ],
  },
];

/**
 * Build a lookup map from the synonym dictionary:
 * normalized alternate → canonical key.
 * Used for O(1) exact-match lookups.
 */
export function buildSynonymLookup(): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of SYNONYM_DICTIONARY) {
    map.set(entry.canonicalKey, entry.canonicalKey);
    for (const alt of entry.alternates) {
      map.set(alt, entry.canonicalKey);
    }
  }
  return map;
}
