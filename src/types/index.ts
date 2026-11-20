// ============================================================
// AutoQuill — Core Type Definitions (v2)
// ============================================================

/** Supported field types that AutoQuill can match and fill */
export type FieldType =
  | 'text'
  | 'email'
  | 'phone'
  | 'date'
  | 'number'
  | 'url'
  | 'long_text'
  | 'choice';

/** Canonical keys commonly used across standard forms */
export type CanonicalKey =
  | 'full_name'
  | 'first_name'
  | 'last_name'
  | 'middle_name'
  | 'nickname'
  | 'email'
  | 'phone_number'
  | 'alternate_phone'
  | 'address'
  | 'address_line_2'
  | 'city'
  | 'state'
  | 'city_and_state'
  | 'location'
  | 'zip_code'
  | 'country'
  | 'date_of_birth'
  | 'gender'
  | 'age'
  | 'nationality'
  | 'marital_status'
  | 'occupation'
  | 'company_name'
  | 'department'
  | 'work_experience'
  | 'linkedin'
  | 'github'
  | 'website'
  | 'twitter'
  | 'school'
  | 'education'
  | 'major'
  | 'graduation_year'
  | 'gpa'
  | 'about_me'
  | 'why_role'
  | 'why_company'
  | 'notice_period'
  | 'expected_salary'
  | 'work_authorization'
  | string;

/** Atomic user fact (part of Profile v2) */
export interface Fact {
  id: string;
  key: CanonicalKey;
  label: string;
  value: string;
  type: FieldType;
  aliases: string[];
  sensitive?: boolean;
  variants?: Record<string, string>;
}

/** Repeating work experience */
export interface Experience {
  id: string;
  company: string;
  title: string;
  location?: string;
  start: string;
  end?: string; // or 'present'
  description?: string;
  skills: string[];
}

/** Repeating education history */
export interface Education {
  id: string;
  institution: string;
  degree: string;
  field: string;
  start?: string;
  end?: string;
  grade?: string;
}

/** Stored resume / document */
export interface StoredDocument {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  dataUrl?: string; // base64 representation if stored
}

/** An entry in the open-ended Answer Bank */
export interface AnswerEntry {
  id: string;
  title: string;
  questionVariants: string[];
  answer: string;
  shortAnswer?: string;
  tags: string[];
  usageCount: number;
  lastUsedAt?: string;
}

/** A single field within a user profile (v1 compatibility) */
export interface ProfileField {
  id: string;
  key: string;
  displayLabel: string;
  value: string;
  fieldType: FieldType;
  choiceOptions?: string[];
  aliases: string[];
  sensitive?: boolean;
}

/** Full user profile (v2) */
export interface Profile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  facts: Fact[];
  experiences: Experience[];
  education: Education[];
  documents: StoredDocument[];
  /** Plain text of the uploaded resume plus any extra notes; used as AI context */
  resumeText?: string;
  /** Backwards compatibility field for v1 callers */
  fields: ProfileField[];
}

/** Form memory learned per site / form */
export interface SiteMemory {
  formFingerprint: string;
  formUrl?: string;
  mappings: Record<string /* field signature */, {
    source: 'fact' | 'answer';
    id: string;
    key?: string;
  }>;
  updatedAt: string;
}

/** Serialisable descriptor of a form field on a webpage */
export interface FieldDescriptor {
  handle: string; // unique ID referencing the element in WeakRef/Map
  label: string;
  helpText?: string;
  placeholder?: string;
  section?: string;
  type: FieldType;
  options: string[];
  required: boolean;
  constraints?: {
    maxLength?: number;
    pattern?: string;
    min?: string | number;
    max?: string | number;
  };
  structural: {
    autocomplete?: string;
    name?: string;
    id?: string;
    inputType?: string;
  };
}

/** A matching suggestion for a field descriptor */
export interface Suggestion {
  fieldHandle: string;
  label: string;
  suggestedValue: string;
  source: 'fact' | 'answer' | 'composite' | 'site_memory' | 'ai';
  matchedKey: string;
  matchedId?: string;
  confidence: number;
  tier: 'high' | 'medium' | 'low' | 'ambiguous' | 'none' | 'skipped';
  sensitive?: boolean;
  explanation?: string;
  ambiguousCandidates?: Array<{
    id: string;
    label: string;
    value: string;
  }>;
}

/** Form adapter interface for various form engines */
export interface FormAdapter {
  id: string;
  name: string;
  priority: number;
  detect(doc: Document, url: URL): boolean;
  scan(root?: ParentNode): FieldDescriptor[];
  fill(field: FieldDescriptor, value: string): Promise<boolean>;
  observe?(onChange: () => void): () => void;
}

/** Lightweight user preferences */
export interface UserSettings {
  activeProfileId: string | null;
  inlineChipEnabled: boolean;
  siteMode: 'all' | 'allowlist';
  disabledHosts: string[];
  overlayEnabled: boolean;
  ai: AISettings;
}

/**
 * 'auto' = Chrome's on-device model if available, otherwise the API-key provider.
 * 'off' disables all AI features.
 */
export type AIProvider = 'auto' | 'builtin' | 'gemini' | 'openai' | 'anthropic' | 'off';

export interface AISettings {
  provider: AIProvider;
  /** Which cloud provider the API key belongs to (used when provider is 'auto') */
  keyProvider: 'gemini' | 'openai' | 'anthropic';
  apiKey: string;
  /** Optional model override; empty = provider default */
  model: string;
}

/** Legacy DOMField structure for existing content scripts and tests */
export interface DOMField {
  domRef: HTMLElement;
  rawLabel: string;
  fieldType: FieldType;
  isRequired: boolean;
  options: string[];
  sectionHeading?: string;
}

/** Legacy MatchResult for existing matchers */
export interface MatchResult {
  domField: DOMField;
  matchedProfileField?: ProfileField;
  confidence: number;
  tier: 'high' | 'low' | 'none' | 'ambiguous' | 'skipped';
  ambiguousCandidates?: ProfileField[];
}

// ------------------------------------------------------------
// Utilities to map between Fact and ProfileField seamlessly
// ------------------------------------------------------------

export function factToProfileField(fact: Fact): ProfileField {
  return {
    id: fact.id,
    key: fact.key,
    displayLabel: fact.label,
    value: fact.value,
    fieldType: fact.type,
    aliases: fact.aliases || [],
    sensitive: fact.sensitive,
  };
}

export function profileFieldToFact(field: ProfileField): Fact {
  return {
    id: field.id,
    key: field.key,
    label: field.displayLabel,
    value: field.value,
    type: field.fieldType,
    aliases: field.aliases || [],
    sensitive: field.sensitive,
  };
}
