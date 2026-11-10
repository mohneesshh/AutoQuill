// ============================================================
// AutoQuill — Core type definitions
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

/** A single field within a user profile */
export interface ProfileField {
  /** Unique identifier for this field within the profile */
  id: string;
  /** Canonical key used for matching (e.g. "full_name", "email") */
  key: string;
  /** Human-readable label shown in the UI (e.g. "Full Name") */
  displayLabel: string;
  /** The stored value to fill into forms */
  value: string;
  /** What kind of data this field holds */
  fieldType: FieldType;
  /** For choice fields: the list of valid option strings */
  choiceOptions?: string[];
  /**
   * Custom aliases — alternate label strings that should also map to
   * this field. Grows over time via the disambiguation write-back mechanism.
   */
  aliases: string[];
}

/** A named collection of profile fields */
export interface Profile {
  /** Unique identifier */
  id: string;
  /** User-visible name (e.g. "Job Applications") */
  name: string;
  /** When this profile was created (ISO string) */
  createdAt: string;
  /** When this profile was last modified (ISO string) */
  updatedAt: string;
  /** The fields in this profile */
  fields: ProfileField[];
}

/** A form field extracted from the live DOM */
export interface DOMField {
  /** Reference to the actual DOM element (not serialisable) */
  domRef: HTMLElement;
  /** The raw label text found on the page */
  rawLabel: string;
  /** Detected field type based on DOM inspection */
  fieldType: FieldType;
  /** Whether the field is marked as required */
  isRequired: boolean;
  /** For choice fields: the visible option strings */
  options: string[];
  /** The nearest preceding section heading, if any */
  sectionHeading?: string;
}

/** Result of running the matching engine on a single DOM field */
export interface MatchResult {
  /** The DOM field that was analysed */
  domField: DOMField;
  /** The best-matching profile field, if any */
  matchedProfileField?: ProfileField;
  /** Confidence score 0–1 */
  confidence: number;
  /** Confidence tier for UI rendering */
  tier: 'high' | 'low' | 'none' | 'ambiguous' | 'skipped';
  /**
   * If tier is 'ambiguous', these are the tied candidates
   * the user must choose between.
   */
  ambiguousCandidates?: ProfileField[];
}

/** Persisted mapping of a form URL → field matches the user confirmed */
export interface MatchHistoryEntry {
  /** The form URL (origin + pathname) */
  formUrl: string;
  /**
   * Map of normalised DOM label → profile field key
   * that the user has previously confirmed on this form.
   */
  confirmedMappings: Record<string, string>;
  /** When this cache entry was last updated */
  updatedAt: string;
}

/** Lightweight user preferences (stored in chrome.storage.local) */
export interface UserSettings {
  /** ID of the currently active profile */
  activeProfileId: string | null;
  /** Whether the content-script overlay is enabled */
  overlayEnabled: boolean;
}
