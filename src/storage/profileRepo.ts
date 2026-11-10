// ============================================================
// AutoQuill — Storage Layer: Profile Repository
// ============================================================
import { Profile, ProfileField } from '../types';
import { getDB, syncActiveProfileToStorage, hasChromeStorage } from './db';
import { PROFILE_PRESETS } from './presets';

/** Get all saved profiles. If empty, seeds a default Student preset */
export async function getAllProfiles(): Promise<Profile[]> {
  try {
    const db = await getDB();
    const profiles = await db.getAll('profiles');
    if (profiles && profiles.length > 0) {
      return profiles;
    }
  } catch (err) {
    console.warn('[AutoQuill] Error reading IndexedDB:', err);
  }

  // Fallback / Auto-seed with the College / Student preset
  const defaultProfile = PROFILE_PRESETS[0].createProfile();
  try {
    const db = await getDB();
    await db.put('profiles', defaultProfile);
  } catch (err) {
    console.warn('[AutoQuill] Could not seed default profile to DB:', err);
  }
  await syncActiveProfileToStorage(defaultProfile);
  return [defaultProfile];
}

/** Get a single profile by ID */
export async function getProfile(id: string): Promise<Profile | null> {
  try {
    const db = await getDB();
    const profile = await db.get('profiles', id);
    return profile ?? null;
  } catch (err) {
    console.warn('[AutoQuill] Error getting profile:', err);
    return null;
  }
}

/** Save (insert or update) a profile */
export async function saveProfile(profile: Profile): Promise<void> {
  profile.updatedAt = new Date().toISOString();
  try {
    const db = await getDB();
    await db.put('profiles', profile);
  } catch (err) {
    console.warn('[AutoQuill] Error saving profile:', err);
  }

  // If this is the active profile, re-sync to storage
  const activeId = await getActiveProfileId();
  if (activeId === profile.id || !activeId) {
    await syncActiveProfileToStorage(profile);
  }
}

/** Delete a profile by ID */
export async function deleteProfile(id: string): Promise<void> {
  try {
    const db = await getDB();
    await db.delete('profiles', id);
  } catch (err) {
    console.warn('[AutoQuill] Error deleting profile:', err);
  }

  const activeId = await getActiveProfileId();
  if (activeId === id) {
    const remaining = await getAllProfiles();
    const nextActive = remaining[0] ?? null;
    await syncActiveProfileToStorage(nextActive);
  }
}

/** Get the currently active profile ID */
export async function getActiveProfileId(): Promise<string | null> {
  if (hasChromeStorage()) {
    return new Promise((resolve) => {
      chrome.storage.local.get(['activeProfileId'], (res) => {
        resolve(res.activeProfileId ?? null);
      });
    });
  }
  return null;
}

/** Set the currently active profile by ID */
export async function setActiveProfile(id: string): Promise<Profile | null> {
  const profile = await getProfile(id);
  if (profile) {
    await syncActiveProfileToStorage(profile);
  }
  return profile;
}

/** Get the currently active profile (or the first available profile) */
export async function getActiveProfile(): Promise<Profile | null> {
  const activeId = await getActiveProfileId();
  if (activeId) {
    const profile = await getProfile(activeId);
    if (profile) return profile;
  }
  const all = await getAllProfiles();
  const fallback = all[0] ?? null;
  if (fallback) {
    await syncActiveProfileToStorage(fallback);
  }
  return fallback;
}

/** Add a new field to a profile */
export async function addFieldToProfile(profileId: string, field: ProfileField): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.fields.push(field);
  await saveProfile(profile);
  return profile;
}

/** Update an existing field in a profile */
export async function updateProfileField(
  profileId: string,
  fieldId: string,
  updates: Partial<ProfileField>
): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;

  const index = profile.fields.findIndex((f) => f.id === fieldId);
  if (index !== -1) {
    profile.fields[index] = { ...profile.fields[index], ...updates };
    await saveProfile(profile);
  }
  return profile;
}

/** Delete a field from a profile */
export async function removeFieldFromProfile(profileId: string, fieldId: string): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;

  profile.fields = profile.fields.filter((f) => f.id !== fieldId);
  await saveProfile(profile);
  return profile;
}
