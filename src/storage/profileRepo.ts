// ============================================================
// AutoQuill — Storage Layer: Profile Repository (v2)
// ============================================================
import { Profile, ProfileField, Fact, Experience, Education, StoredDocument, factToProfileField, profileFieldToFact } from '../types';
import { getDB, syncActiveProfileToStorage, hasChromeStorage, normalizeProfile } from './db';
import { PROFILE_PRESETS } from './presets';

/** Get all saved profiles. If empty, seeds a default Student preset */
export async function getAllProfiles(): Promise<Profile[]> {
  try {
    const db = await getDB();
    const profiles = await db.getAll('profiles');
    if (profiles && profiles.length > 0) {
      return profiles.map(normalizeProfile);
    }
  } catch (err) {
    console.warn('[AutoQuill] Error reading IndexedDB:', err);
  }

  // Fallback / Auto-seed with the College / Student preset
  const defaultProfile = normalizeProfile(PROFILE_PRESETS[0].createProfile());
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
    return profile ? normalizeProfile(profile) : null;
  } catch (err) {
    console.warn('[AutoQuill] Error getting profile:', err);
    return null;
  }
}

/** Save (insert or update) a profile */
export async function saveProfile(profile: Profile): Promise<void> {
  profile.updatedAt = new Date().toISOString();
  normalizeProfile(profile);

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

// ------------------------------------------------------------
// Fact Management (v2)
// ------------------------------------------------------------

export async function addFactToProfile(profileId: string, fact: Fact): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.facts.push(fact);
  normalizeProfile(profile);
  await saveProfile(profile);
  return profile;
}

export async function updateFactInProfile(
  profileId: string,
  factId: string,
  updates: Partial<Fact>
): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;

  const idx = profile.facts.findIndex((f) => f.id === factId);
  if (idx !== -1) {
    profile.facts[idx] = { ...profile.facts[idx], ...updates };
    normalizeProfile(profile);
    await saveProfile(profile);
  }
  return profile;
}

export async function removeFactFromProfile(profileId: string, factId: string): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;

  profile.facts = profile.facts.filter((f) => f.id !== factId);
  normalizeProfile(profile);
  await saveProfile(profile);
  return profile;
}

// ------------------------------------------------------------
// Experience Management (v2)
// ------------------------------------------------------------

export async function addExperienceToProfile(profileId: string, exp: Experience): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.experiences.push(exp);
  await saveProfile(profile);
  return profile;
}

export async function updateExperienceInProfile(
  profileId: string,
  expId: string,
  updates: Partial<Experience>
): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  const idx = profile.experiences.findIndex((e) => e.id === expId);
  if (idx !== -1) {
    profile.experiences[idx] = { ...profile.experiences[idx], ...updates };
    await saveProfile(profile);
  }
  return profile;
}

export async function removeExperienceFromProfile(profileId: string, expId: string): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.experiences = profile.experiences.filter((e) => e.id !== expId);
  await saveProfile(profile);
  return profile;
}

// ------------------------------------------------------------
// Education Management (v2)
// ------------------------------------------------------------

export async function addEducationToProfile(profileId: string, edu: Education): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.education.push(edu);
  await saveProfile(profile);
  return profile;
}

export async function updateEducationInProfile(
  profileId: string,
  eduId: string,
  updates: Partial<Education>
): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  const idx = profile.education.findIndex((e) => e.id === eduId);
  if (idx !== -1) {
    profile.education[idx] = { ...profile.education[idx], ...updates };
    await saveProfile(profile);
  }
  return profile;
}

export async function removeEducationFromProfile(profileId: string, eduId: string): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.education = profile.education.filter((e) => e.id !== eduId);
  await saveProfile(profile);
  return profile;
}

// ------------------------------------------------------------
// Document Management (v2)
// ------------------------------------------------------------

export async function addDocumentToProfile(profileId: string, doc: StoredDocument): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.documents.push(doc);
  await saveProfile(profile);
  return profile;
}

export async function removeDocumentFromProfile(profileId: string, docId: string): Promise<Profile | null> {
  const profile = await getProfile(profileId);
  if (!profile) return null;
  profile.documents = profile.documents.filter((d) => d.id !== docId);
  await saveProfile(profile);
  return profile;
}

// ------------------------------------------------------------
// Backward-compatible v1 field methods
// ------------------------------------------------------------

export async function addFieldToProfile(profileId: string, field: ProfileField): Promise<Profile | null> {
  const fact = profileFieldToFact(field);
  return addFactToProfile(profileId, fact);
}

export async function updateProfileField(
  profileId: string,
  fieldId: string,
  updates: Partial<ProfileField>
): Promise<Profile | null> {
  const factUpdates: Partial<Fact> = {};
  if (updates.key !== undefined) factUpdates.key = updates.key;
  if (updates.displayLabel !== undefined) factUpdates.label = updates.displayLabel;
  if (updates.value !== undefined) factUpdates.value = updates.value;
  if (updates.fieldType !== undefined) factUpdates.type = updates.fieldType;
  if (updates.aliases !== undefined) factUpdates.aliases = updates.aliases;
  if (updates.sensitive !== undefined) factUpdates.sensitive = updates.sensitive;

  return updateFactInProfile(profileId, fieldId, factUpdates);
}

export async function removeFieldFromProfile(profileId: string, fieldId: string): Promise<Profile | null> {
  return removeFactFromProfile(profileId, fieldId);
}
