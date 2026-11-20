// ============================================================
// AutoQuill — Background Service Worker (MV3)
// ============================================================
// The single owner of extension data. Content scripts run in the web page's origin, so
// they can't open the extension's IndexedDB — they ask this worker over messaging instead.
import { getActiveProfile, getAllProfiles } from '../storage/profileRepo';
import { getAllAnswers, saveAnswer } from '../storage/answerRepo';
import { getSiteMemory, saveSiteMemory } from '../storage/siteMemoryRepo';
import { getSettings } from '../storage/settingsRepo';
import { answerQuestions } from '../ai/answer';
import { complete, describeProvider } from '../ai/providers';
import { extractResumeWithAI } from '../ai/resume';
import type { AISettings, AnswerEntry } from '../types';

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await getAllProfiles(); // seeds the default profile on first run
    chrome.runtime.openOptionsPage();
  }
});

chrome.commands?.onCommand.addListener(async (command) => {
  if (command !== 'fill_all') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'OPEN_REVIEW_PANEL' }).catch(() => {});
});

type Handler = (msg: any) => Promise<unknown>;

const handlers: Record<string, Handler> = {
  async GET_FILL_CONTEXT(msg: { fingerprint?: string }) {
    const [profile, answers, settings, siteMemory] = await Promise.all([
      getActiveProfile(),
      getAllAnswers(),
      getSettings(),
      msg.fingerprint ? getSiteMemory(msg.fingerprint) : null,
    ]);
    const { ai, ...publicSettings } = settings; // the API key never leaves the extension
    return { profile, answers, settings: publicSettings, siteMemory, aiProvider: await describeProvider(ai) };
  },

  async SAVE_SITE_MEMORY(msg: { fingerprint: string; url: string; mappings: Record<string, any> }) {
    await saveSiteMemory(msg.fingerprint, msg.url, msg.mappings);
    return { ok: true };
  },

  async SAVE_ANSWER(msg: { question: string; answer: string }) {
    const entry: AnswerEntry = {
      id: `ans_${Date.now()}`,
      title: msg.question.trim(),
      questionVariants: [msg.question.trim().toLowerCase()],
      answer: msg.answer.trim(),
      tags: ['saved_from_form'],
      usageCount: 0,
    };
    await saveAnswer(entry);
    return { ok: true, id: entry.id };
  },

  async AI_ANSWER(msg: { questions: any[]; page: any }) {
    try {
      const [profile, answers, settings] = await Promise.all([getActiveProfile(), getAllAnswers(), getSettings()]);
      if (!profile) return { ok: false, error: 'No active profile.' };
      const result = await answerQuestions(settings.ai, msg.questions, profile, answers, msg.page);
      return { ok: true, answers: result };
    } catch (err: any) {
      console.warn('[AutoQuill] AI request failed:', err);
      return { ok: false, error: err?.message || String(err) };
    }
  },

  /** Options page "Test" button: checks the given (possibly unsaved) AI settings with a tiny request. */
  async AI_TEST(msg: { ai: AISettings }) {
    try {
      const provider = await describeProvider(msg.ai);
      if (!provider) return { ok: false, error: 'No AI configured. Choose a provider and enter an API key.' };
      const raw = await complete(msg.ai, {
        system: 'Reply with JSON only.',
        user: 'Return {"ok": true}.',
        schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
      });
      if (!raw.includes('true')) return { ok: false, error: `Unexpected reply: ${raw.slice(0, 120)}` };
      return { ok: true, provider };
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async AI_PARSE_RESUME(msg: { text: string }) {
    try {
      const settings = await getSettings();
      return { ok: true, data: await extractResumeWithAI(settings.ai, msg.text) };
    } catch (err: any) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async OPEN_OPTIONS_PAGE() {
    await chrome.runtime.openOptionsPage();
    return { ok: true };
  },
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return; // e.g. messages addressed to the offscreen document
  handler(message).then(sendResponse, (err) => sendResponse({ ok: false, error: String(err) }));
  return true;
});
