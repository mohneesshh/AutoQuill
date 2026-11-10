// ============================================================
// AutoQuill — Storage Layer: IndexedDB & Sync
// ============================================================
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Profile, MatchHistoryEntry } from '../types';

const DB_NAME = 'autoquill_db';
const DB_VERSION = 1;

interface AutoQuillDB extends DBSchema {
  profiles: {
    key: string;
    value: Profile;
  };
  match_history: {
    key: string;
    value: MatchHistoryEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<AutoQuillDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<AutoQuillDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AutoQuillDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('match_history')) {
          db.createObjectStore('match_history', { keyPath: 'formUrl' });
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

/** Sync active profile to chrome.storage.local for fast access in content scripts */
export async function syncActiveProfileToStorage(activeProfile: Profile | null): Promise<void> {
  if (!hasChromeStorage()) return;
  await new Promise<void>((resolve) => {
    chrome.storage.local.set(
      {
        activeProfileId: activeProfile?.id ?? null,
        activeProfileData: activeProfile ?? null,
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
      resolve(res.activeProfileData ?? null);
    });
  });
}
