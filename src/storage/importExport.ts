// ============================================================
// AutoQuill — Storage Layer: Import / Export Backup
// ============================================================
import { Profile, AnswerEntry, UserSettings } from '../types';
import { getAllProfiles, saveProfile } from './profileRepo';
import { getAllAnswers, saveAnswer } from './answerRepo';
import { getSettings, updateSettings } from './settingsRepo';
import { normalizeProfile } from './db';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  profiles: Profile[];
  answerBank: AnswerEntry[];
  settings?: UserSettings;
}

/** Export all AutoQuill data as a clean JSON string */
export async function exportAllData(): Promise<string> {
  const [profiles, answerBank, settings] = await Promise.all([
    getAllProfiles(),
    getAllAnswers(),
    getSettings(),
  ]);

  const payload: BackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    profiles,
    answerBank,
    // Never write the API key into a backup file
    settings: { ...settings, ai: { ...settings.ai, apiKey: '' } },
  };

  return JSON.stringify(payload, null, 2);
}

/** Import AutoQuill backup data from a JSON string */
export async function importData(
  jsonString: string
): Promise<{ success: boolean; profilesCount: number; answersCount: number; error?: string }> {
  try {
    const data = JSON.parse(jsonString) as Partial<BackupPayload>;

    if (!data || typeof data !== 'object') {
      return { success: false, profilesCount: 0, answersCount: 0, error: 'Invalid JSON format' };
    }

    let profilesCount = 0;
    let answersCount = 0;

    // Import profiles
    if (Array.isArray(data.profiles)) {
      for (const p of data.profiles) {
        if (p && typeof p === 'object' && p.id && p.name) {
          const normalized = normalizeProfile(p as Profile);
          await saveProfile(normalized);
          profilesCount++;
        }
      }
    }

    // Import answers
    if (Array.isArray(data.answerBank)) {
      for (const a of data.answerBank) {
        if (a && typeof a === 'object' && a.id && a.title && a.answer) {
          await saveAnswer(a as AnswerEntry);
          answersCount++;
        }
      }
    }

    // Import settings
    if (data.settings && typeof data.settings === 'object') {
      const current = await getSettings();
      const { ai, ...rest } = data.settings as Partial<UserSettings>;
      await updateSettings({ ...rest, ai: { ...current.ai, ...ai, apiKey: current.ai.apiKey } });
    }

    return {
      success: true,
      profilesCount,
      answersCount,
    };
  } catch (err: any) {
    return {
      success: false,
      profilesCount: 0,
      answersCount: 0,
      error: err?.message || 'Failed to parse backup JSON',
    };
  }
}
