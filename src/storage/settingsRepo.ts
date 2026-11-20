// ============================================================
// AutoQuill — Storage Layer: User Settings Repository
// ============================================================
import { UserSettings } from '../types';
import { hasChromeStorage } from './db';

const SETTINGS_KEY = 'autoquill_user_settings';

export const DEFAULT_SETTINGS: UserSettings = {
  activeProfileId: null,
  inlineChipEnabled: true,
  siteMode: 'all',
  disabledHosts: [],
  overlayEnabled: true,
  ai: { provider: 'auto', keyProvider: 'gemini', apiKey: '', model: '' },
};

function withDefaults(stored: Partial<UserSettings> | undefined): UserSettings {
  return { ...DEFAULT_SETTINGS, ...stored, ai: { ...DEFAULT_SETTINGS.ai, ...stored?.ai } };
}

/** Retrieve current user settings */
export async function getSettings(): Promise<UserSettings> {
  if (hasChromeStorage()) {
    return new Promise((resolve) => {
      chrome.storage.local.get([SETTINGS_KEY], (res) => {
        resolve(withDefaults(res[SETTINGS_KEY]));
      });
    });
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return withDefaults(JSON.parse(raw));
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

/** Update user settings */
export async function updateSettings(updates: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getSettings();
  const updated = withDefaults({ ...current, ...updates });

  if (hasChromeStorage()) {
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [SETTINGS_KEY]: updated }, () => resolve());
    });
  } else {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
      }
    } catch {}
  }

  return updated;
}

/** Check if AutoQuill is allowed on a specific hostname */
export async function isHostAllowed(hostname: string): Promise<boolean> {
  const settings = await getSettings();
  if (settings.disabledHosts.includes(hostname.toLowerCase())) {
    return false;
  }
  return true;
}

/** Toggle enabling/disabling a host */
export async function toggleHostDisabled(hostname: string): Promise<boolean> {
  const settings = await getSettings();
  const lower = hostname.toLowerCase();
  const exists = settings.disabledHosts.includes(lower);

  const disabledHosts = exists
    ? settings.disabledHosts.filter((h) => h !== lower)
    : [...settings.disabledHosts, lower];

  await updateSettings({ disabledHosts });
  return !exists; // returns new disabled state
}
