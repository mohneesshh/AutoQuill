// ============================================================
// AutoQuill — Storage Layer: Site Memory Repository
// ============================================================
import { SiteMemory } from '../types';
import { getDB } from './db';

/** Compute a deterministic fingerprint for a form */
export function computeFormFingerprint(url: string, fieldLabels: string[]): string {
  try {
    const parsed = new URL(url);
    const originPath = `${parsed.hostname}${parsed.pathname}`;
    const sortedNormalizedLabels = [...fieldLabels]
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean)
      .sort()
      .join('|');

    // Simple deterministic string hash
    let hash = 0;
    const combined = `${originPath}#${sortedNormalizedLabels}`;
    for (let i = 0; i < combined.length; i++) {
      const char = combined.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0; // Convert to 32bit integer
    }

    return `${originPath}_${Math.abs(hash).toString(36)}`;
  } catch {
    return `unknown_${fieldLabels.length}`;
  }
}

/** Get saved site memory for a given form fingerprint */
export async function getSiteMemory(formFingerprint: string): Promise<SiteMemory | null> {
  try {
    const db = await getDB();
    const mem = await db.get('site_memory', formFingerprint);
    return mem ?? null;
  } catch (err) {
    console.warn('[AutoQuill] Error fetching site memory:', err);
    return null;
  }
}

/** Save or update site memory for a form */
export async function saveSiteMemory(
  formFingerprint: string,
  formUrl: string,
  mappings: Record<string, { source: 'fact' | 'answer'; id: string; key?: string }>
): Promise<void> {
  try {
    const db = await getDB();
    const existing = (await db.get('site_memory', formFingerprint)) || {
      formFingerprint,
      formUrl,
      mappings: {},
      updatedAt: new Date().toISOString(),
    };

    existing.mappings = { ...existing.mappings, ...mappings };
    existing.updatedAt = new Date().toISOString();

    await db.put('site_memory', existing);
  } catch (err) {
    console.warn('[AutoQuill] Error saving site memory:', err);
  }
}

/** Delete all or a specific site memory entry */
export async function clearSiteMemory(formFingerprint?: string): Promise<void> {
  try {
    const db = await getDB();
    if (formFingerprint) {
      await db.delete('site_memory', formFingerprint);
    } else {
      await db.clear('site_memory');
    }
  } catch (err) {
    console.warn('[AutoQuill] Error clearing site memory:', err);
  }
}
