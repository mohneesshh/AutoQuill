// ============================================================
// AutoQuill — Storage Layer: IndexedDB (v2)
// ============================================================
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  Profile,
  MatchHistoryEntry,
  AnswerEntry,
  SiteMemory,
  UserSettings,
  profileFieldToFact,
  factToProfileField,
} from '../types';

const DB_NAME = 'autoquill_db';
const DB_VERSION = 2;

export interface AutoQuillDB extends DBSchema {
  profiles: {
    key: string;
    value: Profile;
  };
  answer_bank: {
    key: string;
    value: AnswerEntry;
  };
  site_memory: {
    key: string;
    value: SiteMemory;
  };
  match_history: {
    key: string;
    value: MatchHistoryEntry;
  };
  settings: {
    key: string;
    value: UserSettings & { id: string };
  };
}

let dbPromise: Promise<IDBPDatabase<AutoQuillDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<AutoQuillDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AutoQuillDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('match_history')) {
          db.createObjectStore('match_history', { keyPath: 'formUrl' });
        }
        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains('answer_bank')) {
            db.createObjectStore('answer_bank', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('site_memory')) {
            db.createObjectStore('site_memory', { keyPath: 'formFingerprint' });
          }
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'id' });
          }
        }
      },
    });
  }
  return dbPromise;
}

/** Check if chrome.storage.local is available */
export function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && !!chrome?.storage?.local;
}

/** Ensure a profile has both v2 (facts, etc.) and v1 (fields) properties */
export function normalizeProfile(profile: Profile): Profile {
  if (!profile) return profile;

  if (!profile.facts && Array.isArray(profile.fields)) {
    profile.facts = profile.fields.map(profileFieldToFact);
  } else if (!profile.facts) {
    profile.facts = [];
  }

  if (!Array.isArray(profile.experiences)) {
    profile.experiences = [];
  }
  if (!Array.isArray(profile.education)) {
    profile.education = [];
  }
  if (!Array.isArray(profile.documents)) {
    profile.documents = [];
  }

  // Always keep legacy profile.fields synchronized
  profile.fields = profile.facts.map(factToProfileField);

  return profile;
}

/** Sync active profile to chrome.storage.local for fast access across extension contexts */
export async function syncActiveProfileToStorage(activeProfile: Profile | null): Promise<void> {
  if (!hasChromeStorage()) return;
  const normalized = activeProfile ? normalizeProfile(activeProfile) : null;
  await new Promise<void>((resolve) => {
    chrome.storage.local.set(
      {
        activeProfileId: normalized?.id ?? null,
        activeProfileData: normalized ?? null,
      },
      () => resolve()
    );
  });
}

/** Read active profile data from chrome.storage.local */
export async function getActiveProfileFromStorage(): Promise<Profile | null> {
  if (!hasChromeStorage()) return null;
  return new Promise((resolve) => {
    chrome.storage.local.get(['activeProfileData'], (res) => {
      const data = res.activeProfileData ? normalizeProfile(res.activeProfileData) : null;
      resolve(data);
    });
  });
}
