// ============================================================
// AutoQuill — Full Options & Setup Dashboard
// ============================================================
import React, { useState, useEffect, useRef } from 'react';
import {
  Profile,
  Fact,
  Experience,
  Education,
  AnswerEntry,
  UserSettings,
  AISettings,
} from '../types';
import {
  getAllProfiles,
  saveProfile,
  deleteProfile,
  getActiveProfile,
  setActiveProfile,
} from '../storage/profileRepo';
import {
  getAllAnswers,
  saveAnswer,
  deleteAnswer,
} from '../storage/answerRepo';
import {
  getSettings,
  updateSettings,
} from '../storage/settingsRepo';
import {
  exportAllData,
  importData,
} from '../storage/importExport';
import { PROFILE_PRESETS } from '../storage/presets';
import {
  extractTextFromPDF,
  parseResumeText,
  ExtractedResumeData,
} from '../resume/resumeExtractor';
import { builtinAvailability, downloadBuiltinModel } from '../ai/builtin';
import { createAnswerEntries, extractTextFromDOCX, parseAnswerBankText } from '../answerBank/importer';

const KEY_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', keyUrl: 'https://aistudio.google.com/apikey', hint: 'Free tier available' },
  { id: 'openai', name: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', hint: 'Paid' },
  { id: 'anthropic', name: 'Anthropic Claude', keyUrl: 'https://console.anthropic.com/settings/keys', hint: 'Paid' },
] as const;

/** Resume fields shown for review, and the profile fact each one fills */
const RESUME_FIELDS: {
  extractKey: Exclude<keyof ExtractedResumeData, 'rawText' | 'location'>;
  factKey: string;
  label: string;
  type: Fact['type'];
}[] = [
  { extractKey: 'fullName', factKey: 'full_name', label: 'Full Name', type: 'text' },
  { extractKey: 'email', factKey: 'email', label: 'Email Address', type: 'email' },
  { extractKey: 'phone', factKey: 'phone_number', label: 'Phone Number', type: 'phone' },
  { extractKey: 'cityAndState', factKey: 'city_and_state', label: 'City & State', type: 'text' },
  { extractKey: 'school', factKey: 'school', label: 'Institute Name', type: 'text' },
  { extractKey: 'major', factKey: 'major', label: 'Course & Specialization', type: 'text' },
  { extractKey: 'graduationYear', factKey: 'graduation_year', label: 'Year of Graduation', type: 'text' },
  { extractKey: 'linkedin', factKey: 'linkedin', label: 'LinkedIn Profile', type: 'url' },
  { extractKey: 'github', factKey: 'github', label: 'GitHub Profile', type: 'url' },
  { extractKey: 'website', factKey: 'website', label: 'Personal Website', type: 'url' },
  { extractKey: 'skills', factKey: 'skills', label: 'Skills', type: 'text' },
];

/** True when some AI provider could be used (the background reports a precise error otherwise) */
function aiConfigured(ai: AISettings | undefined): boolean {
  if (!ai || ai.provider === 'off') return false;
  return ai.provider === 'auto' || ai.provider === 'builtin' || !!ai.apiKey.trim();
}

export const App: React.FC = () => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfileState] = useState<Profile | null>(null);
  const [answers, setAnswers] = useState<AnswerEntry[]>([]);
  const [settings, setSettingsState] = useState<UserSettings | null>(null);
  const [activeTab, setActiveTab] = useState<'facts' | 'answers' | 'resume' | 'templates' | 'settings'>('facts');
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // New Fact modal/form state
  const [showAddFact, setShowAddFact] = useState(false);
  const [newFactKey, setNewFactKey] = useState('');
  const [newFactLabel, setNewFactLabel] = useState('');
  const [newFactValue, setNewFactValue] = useState('');
  const [newFactType, setNewFactType] = useState<Fact['type']>('text');

  // New Answer modal/form state
  const [showAddAnswer, setShowAddAnswer] = useState(false);
  const [newAnswerTitle, setNewAnswerTitle] = useState('');
  const [newAnswerVariants, setNewAnswerVariants] = useState('');
  const [newAnswerText, setNewAnswerText] = useState('');
  const [newAnswerShort, setNewAnswerShort] = useState('');
  // Id of the answer being edited in place (the add form doubles as the edit form)
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);

  // Resume upload state
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [extractedResume, setExtractedResume] = useState<ExtractedResumeData | null>(null);
  const [isRefiningResume, setIsRefiningResume] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const answerBankInputRef = useRef<HTMLInputElement>(null);
  const [isImportingAnswerBank, setIsImportingAnswerBank] = useState(false);

  // AI settings draft (saved explicitly so the user can test first)
  const [aiDraft, setAiDraft] = useState<AISettings | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiTestStatus, setAiTestStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isTestingAI, setIsTestingAI] = useState(false);
  const [builtinStatus, setBuiltinStatus] = useState<string>('checking');
  const [builtinProgress, setBuiltinProgress] = useState<number | null>(null);

  // Host toggle input
  const [newHostToDisable, setNewHostToDisable] = useState('');

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    async function loadAll() {
      setIsLoading(true);
      try {
        const [loadedProfiles, currentActive, loadedAnswers, currentSettings] = await Promise.all([
          getAllProfiles(),
          getActiveProfile(),
          getAllAnswers(),
          getSettings(),
        ]);

        setProfiles(loadedProfiles);
        setActiveProfileState(currentActive || loadedProfiles[0] || null);
        setAnswers(loadedAnswers);
        setSettingsState(currentSettings);
        setAiDraft(currentSettings.ai);
      } catch (err) {
        console.error('Error initializing dashboard:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadAll();
    builtinAvailability().then(setBuiltinStatus);
  }, []);

  const handleSelectProfile = async (id: string) => {
    const p = await setActiveProfile(id);
    if (p) {
      setActiveProfileState(p);
      showToast(`Active profile switched to "${p.name}"`, 'info');
    }
  };

  const handleCreateProfile = async (name: string, presetId = 'student_college') => {
    const preset = PROFILE_PRESETS.find((p) => p.id === presetId) || PROFILE_PRESETS[0];
    const newP = preset.createProfile();
    newP.name = name.trim() || 'My New Profile';
    await saveProfile(newP);
    const updated = await getAllProfiles();
    setProfiles(updated);
    await handleSelectProfile(newP.id);
    showToast(`Profile "${newP.name}" created!`);
  };

  const handleDeleteCurrentProfile = async () => {
    if (!activeProfile || profiles.length <= 1) {
      showToast('Cannot delete the only remaining profile.', 'error');
      return;
    }
    if (confirm(`Are you sure you want to delete profile "${activeProfile.name}"?`)) {
      await deleteProfile(activeProfile.id);
      const remaining = await getAllProfiles();
      setProfiles(remaining);
      setActiveProfileState(remaining[0] || null);
      showToast('Profile deleted.');
    }
  };

  // Facts handlers
  const handleFactValueChange = async (factId: string, val: string) => {
    if (!activeProfile) return;
    const updatedFacts = activeProfile.facts.map((f) => (f.id === factId ? { ...f, value: val } : f));
    const updated = { ...activeProfile, facts: updatedFacts };
    setActiveProfileState(updated);
    await saveProfile(updated);
  };

  const handleDeleteFact = async (factId: string) => {
    if (!activeProfile) return;
    const updatedFacts = activeProfile.facts.filter((f) => f.id !== factId);
    const updated = { ...activeProfile, facts: updatedFacts };
    setActiveProfileState(updated);
    await saveProfile(updated);
    showToast('Field removed.');
  };

  const handleAddFactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile || !newFactLabel.trim()) return;

    const key = newFactKey.trim() || newFactLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const newFact: Fact = {
      id: `fact_${Date.now()}`,
      key,
      label: newFactLabel.trim(),
      value: newFactValue.trim(),
      type: newFactType,
      aliases: [newFactLabel.toLowerCase().trim()],
    };

    const updated = { ...activeProfile, facts: [...activeProfile.facts, newFact] };
    setActiveProfileState(updated);
    await saveProfile(updated);

    setNewFactKey('');
    setNewFactLabel('');
    setNewFactValue('');
    setShowAddFact(false);
    showToast(`Added field "${newFact.label}"`);
  };

  // Answers handlers
  const handleAddAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnswerTitle.trim() || !newAnswerText.trim()) return;

    const variants = newAnswerVariants
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

    const existing = editingAnswerId ? answers.find((a) => a.id === editingAnswerId) : undefined;
    const newAns: AnswerEntry = {
      ...existing, // keeps tags, usageCount, etc. when editing
      id: existing?.id ?? `ans_${Date.now()}`,
      title: newAnswerTitle.trim(),
      questionVariants: variants.length > 0 ? variants : [newAnswerTitle.trim().toLowerCase()],
      answer: newAnswerText.trim(),
      shortAnswer: newAnswerShort.trim() || undefined,
      tags: existing?.tags ?? ['custom'],
      usageCount: existing?.usageCount ?? 0,
    };

    await saveAnswer(newAns);
    setAnswers(await getAllAnswers());
    closeAnswerForm();
    showToast(existing ? 'Answer updated!' : 'Answer saved to bank!');
  };

  const openAnswerForm = (ans?: AnswerEntry) => {
    setEditingAnswerId(ans?.id ?? null);
    setShowAddAnswer(!ans);
    setNewAnswerTitle(ans?.title ?? '');
    setNewAnswerVariants(ans?.questionVariants.join(', ') ?? '');
    setNewAnswerText(ans?.answer ?? '');
    setNewAnswerShort(ans?.shortAnswer ?? '');
  };

  const closeAnswerForm = () => {
    setEditingAnswerId(null);
    setShowAddAnswer(false);
    setNewAnswerTitle('');
    setNewAnswerVariants('');
    setNewAnswerText('');
    setNewAnswerShort('');
  };

  const handleDeleteAnswer = async (id: string) => {
    await deleteAnswer(id);
    setAnswers(await getAllAnswers());
    showToast('Answer removed.');
  };

  const handleAnswerBankUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsImportingAnswerBank(true);
    try {
      const buffer = await file.arrayBuffer();
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isDocx = file.name.toLowerCase().endsWith('.docx') ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      if (!isPdf && !isDocx) throw new Error('Choose a PDF or Word (.docx) question bank.');
      const text = isPdf ? await extractTextFromPDF(buffer) : await extractTextFromDOCX(buffer);
      const parsed = parseAnswerBankText(text);
      if (!parsed.length) {
        throw new Error('No Q&A entries found. Use “Question:”, “Answer:”, and optional “Alternative wording:” labels, or a Question / Answer table.');
      }
      const imported = createAnswerEntries(parsed);
      for (const answer of imported) await saveAnswer(answer);
      setAnswers(await getAllAnswers());
      showToast(`Imported ${imported.length} answer${imported.length === 1 ? '' : 's'} from ${file.name}.`);
    } catch (err) {
      console.error('Failed to import question bank:', err);
      showToast(err instanceof Error ? err.message : 'Could not read this question bank.', 'error');
    } finally {
      setIsImportingAnswerBank(false);
    }
  };

  // Resume Upload Handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;

    setIsParsingResume(true);
    try {
      const buffer = await file.arrayBuffer();
      const text = await extractTextFromPDF(buffer);
      const parsed = parseResumeText(text);
      setExtractedResume(parsed);
      const found = RESUME_FIELDS.filter((f) => parsed[f.extractKey]).length;
      showToast(`Resume read: found ${found} of ${RESUME_FIELDS.length} fields. Review them below.`);
    } catch (err) {
      console.error('Failed to parse resume:', err);
      showToast(err instanceof Error ? err.message : 'Could not read this PDF.', 'error');
    } finally {
      setIsParsingResume(false);
    }
  };

  const handleRefineResumeWithAI = async () => {
    if (!extractedResume) return;
    setIsRefiningResume(true);
    try {
      const res = await chrome.runtime.sendMessage({ type: 'AI_PARSE_RESUME', text: extractedResume.rawText });
      if (!res?.ok) throw new Error(res?.error || 'AI request failed.');
      // AI values win; keep heuristic values for anything the AI left empty
      setExtractedResume((prev) => (prev ? { ...prev, ...res.data } : prev));
      showToast('Resume fields refined with AI. Review them below.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setIsRefiningResume(false);
    }
  };

  const handleApplyResumeToProfile = async () => {
    if (!extractedResume || !activeProfile) return;

    // The user reviewed (and possibly edited) these values, so they overwrite existing ones
    const facts = [...activeProfile.facts];
    let applied = 0;
    for (const field of RESUME_FIELDS) {
      const value = extractedResume[field.extractKey]?.trim();
      if (!value) continue;
      const idx = facts.findIndex((f) => f.key === field.factKey);
      if (idx >= 0) {
        facts[idx] = { ...facts[idx], value };
      } else {
        facts.push({
          id: `fact_${Date.now()}_${field.factKey}`,
          key: field.factKey,
          label: field.label,
          value,
          type: field.type,
          aliases: [field.label.toLowerCase()],
        });
      }
      applied++;
    }

    const updated: Profile = { ...activeProfile, facts, resumeText: extractedResume.rawText };
    setActiveProfileState(updated);
    await saveProfile(updated);
    showToast(`Applied ${applied} fields and saved the resume text for AI answers.`);
  };

  const handleResumeTextChange = async (text: string) => {
    if (!activeProfile) return;
    const updated = { ...activeProfile, resumeText: text };
    setActiveProfileState(updated);
    await saveProfile(updated);
  };

  // AI settings handlers
  const updateAiDraft = (patch: Partial<AISettings>) => {
    setAiDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setAiTestStatus(null);
  };

  const handleSaveAI = async () => {
    if (!aiDraft) return;
    const updated = await updateSettings({ ai: { ...aiDraft, apiKey: aiDraft.apiKey.trim(), model: aiDraft.model.trim() } });
    setSettingsState(updated);
    setAiDraft(updated.ai);
    showToast('AI settings saved.');
  };

  const handleTestAI = async () => {
    if (!aiDraft) return;
    setIsTestingAI(true);
    setAiTestStatus(null);
    try {
      const res = await chrome.runtime.sendMessage({ type: 'AI_TEST', ai: { ...aiDraft, apiKey: aiDraft.apiKey.trim() } });
      setAiTestStatus(res?.ok ? { ok: true, text: `Working: ${res.provider}` } : { ok: false, text: res?.error || 'Test failed.' });
    } catch (err) {
      setAiTestStatus({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsTestingAI(false);
    }
  };

  const handleDownloadBuiltin = async () => {
    setBuiltinProgress(0);
    try {
      await downloadBuiltinModel((f) => setBuiltinProgress(f));
      setBuiltinStatus(await builtinAvailability());
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBuiltinProgress(null);
    }
  };

  // Backup handlers
  const handleExportJSON = async () => {
    const json = await exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autoquill_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exported!');
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const content = evt.target?.result as string;
      const res = await importData(content);
      if (res.success) {
        setProfiles(await getAllProfiles());
        setActiveProfileState(await getActiveProfile());
        setAnswers(await getAllAnswers());
        const imported = await getSettings();
        setSettingsState(imported);
        setAiDraft(imported.ai);
        showToast(`Imported ${res.profilesCount} profiles and ${res.answersCount} answers!`);
      } else {
        showToast(res.error || 'Import failed.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const renderAnswerForm = () => (
    <form
      onSubmit={handleAddAnswerSubmit}
      className="p-4 rounded-xl border border-indigo-500/30 bg-slate-900/80 space-y-3"
    >
      <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
        {editingAnswerId ? 'Edit Answer' : 'Add New Answer Entry'}
      </h3>
      <div className="space-y-2">
        <div>
          <label className="text-[11px] text-slate-400">Question Title / Concept</label>
          <input
            type="text"
            placeholder='e.g. Why do you want to join this company?'
            value={newAnswerTitle}
            onChange={(e) => setNewAnswerTitle(e.target.value)}
            required
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="text-[11px] text-slate-400">
            Alternate Question Variants (comma separated)
          </label>
          <input
            type="text"
            placeholder="e.g. why join, why are you interested, what excites you about this role"
            value={newAnswerVariants}
            onChange={(e) => setNewAnswerVariants(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="text-[11px] text-slate-400">
            Answer Text (use {'{company}'} and {'{role}'} for dynamic replacement)
          </label>
          <textarea
            rows={4}
            placeholder="I am passionate about {company}'s vision. In the {role} position, I look forward to..."
            value={newAnswerText}
            onChange={(e) => setNewAnswerText(e.target.value)}
            required
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="text-[11px] text-slate-400">Short Answer (Optional for short inputs)</label>
          <input
            type="text"
            placeholder="Condensed 1-line answer"
            value={newAnswerShort}
            onChange={(e) => setNewAnswerShort(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={closeAnswerForm}
          className="text-xs px-3 py-1.5 text-slate-400 hover:text-white"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="text-xs px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
        >
          {editingAnswerId ? 'Save Changes' : 'Save Answer'}
        </button>
      </div>
    </form>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen text-slate-400">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading AutoQuill Dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 font-sans">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#72530f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                <path d="m15 5 4 4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold bg-gradient-to-r from-white via-indigo-100 to-indigo-300 bg-clip-text text-transparent">
                  AutoQuill
                </h1>
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Dashboard
                </span>
              </div>
              <p className="text-xs text-slate-400">Private autofill for any form</p>
            </div>
          </div>

          {/* Profile Quick Selector */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-medium">Profile:</span>
            <select
              value={activeProfile?.id || ''}
              onChange={(e) => handleSelectProfile(e.target.value)}
              className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                const name = prompt('Enter a name for the new profile:');
                if (name) handleCreateProfile(name);
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition shadow-sm"
            >
              + New Profile
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 animate-bounce ${
            toast.type === 'error'
              ? 'bg-red-950 border-red-500/40 text-red-200'
              : toast.type === 'info'
              ? 'bg-blue-950 border-blue-500/40 text-blue-200'
              : 'bg-emerald-950 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="max-w-6xl mx-auto px-6 py-8 flex-1 flex flex-col md:flex-row gap-8 w-full">
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-60 flex-shrink-0 flex md:flex-col gap-1.5 overflow-x-auto pb-2 md:pb-0">
          <button
            onClick={() => setActiveTab('facts')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
              activeTab === 'facts'
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
            }`}
          >
            <span className="text-base">👤</span>
            <span>Profile & Facts</span>
          </button>

          <button
            onClick={() => setActiveTab('answers')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
              activeTab === 'answers'
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
            }`}
          >
            <span className="text-base">💬</span>
            <span>Answer Bank</span>
          </button>

          <button
            onClick={() => setActiveTab('resume')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
              activeTab === 'resume'
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
            }`}
          >
            <span className="text-base">📄</span>
            <span>Resume Import</span>
          </button>

          <button
            onClick={() => setActiveTab('templates')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
              activeTab === 'templates'
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
            }`}
          >
            <span className="text-base">⚡</span>
            <span>Starter Presets</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
              activeTab === 'settings'
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
            }`}
          >
            <span className="text-base">⚙️</span>
            <span>Settings & Backup</span>
          </button>
        </aside>

        {/* Tab Content */}
        <main className="flex-1 min-w-0">
          {/* TAB 1: Profile & Facts */}
          {activeTab === 'facts' && activeProfile && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4 gap-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    {activeProfile.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Saved facts to match with form questions. Sensitive fields (like DOB or Gender) start unchecked on forms.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowAddFact(true)}
                    className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/30 font-medium transition"
                  >
                    + Add Field
                  </button>
                  <button
                    onClick={handleDeleteCurrentProfile}
                    className="text-xs px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-950/30 border border-rose-500/20 font-medium transition"
                  >
                    Delete Profile
                  </button>
                </div>
              </div>

              {/* Add Fact Modal/Form */}
              {showAddFact && (
                <form
                  onSubmit={handleAddFactSubmit}
                  className="p-4 rounded-xl border border-indigo-500/30 bg-slate-900/80 space-y-3"
                >
                  <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                    Add New Fact / Question
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-400">Display Label</label>
                      <input
                        type="text"
                        placeholder="e.g. Portfolio Website"
                        value={newFactLabel}
                        onChange={(e) => setNewFactLabel(e.target.value)}
                        required
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Canonical Key (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. portfolio_url"
                        value={newFactKey}
                        onChange={(e) => setNewFactKey(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[11px] text-slate-400">Value</label>
                      <input
                        type="text"
                        placeholder="e.g. https://myportfolio.com"
                        value={newFactValue}
                        onChange={(e) => setNewFactValue(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddFact(false)}
                      className="text-xs px-3 py-1.5 text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="text-xs px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                    >
                      Save Field
                    </button>
                  </div>
                </form>
              )}

              {/* Facts Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeProfile.facts.map((fact) => (
                  <div
                    key={fact.id}
                    className="p-3.5 rounded-xl border border-slate-800 bg-slate-900/40 hover:border-slate-700 transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-200">
                          {fact.label}
                        </span>
                        {fact.sensitive && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            Sensitive
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => handleDeleteFact(fact.id)}
                        className="text-slate-500 hover:text-rose-400 text-xs px-1"
                        title="Delete"
                      >
                        ✕
                      </button>
                    </div>

                    <input
                      type="text"
                      value={fact.value}
                      placeholder={`Enter ${fact.label}...`}
                      onChange={(e) => handleFactValueChange(fact.id, e.target.value)}
                      className="w-full bg-slate-800/80 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Key: {fact.key}</span>
                      <span>Type: {fact.type}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: Answer Bank */}
          {activeTab === 'answers' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Answer Bank</h2>
                  <p className="text-xs text-slate-400">
                    Pre-saved answers for open-ended questions like "Why this company?", "About me", or "Biggest strength".
                    Supports <code>{'{company}'}</code> and <code>{'{role}'}</code> dynamic placeholders.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <input
                    ref={answerBankInputRef}
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={handleAnswerBankUpload}
                  />
                  <button
                    onClick={() => answerBankInputRef.current?.click()}
                    disabled={isImportingAnswerBank}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 font-medium transition disabled:opacity-50"
                  >
                    {isImportingAnswerBank ? 'Importing…' : 'Upload PDF / DOCX'}
                  </button>
                  <button
                    onClick={() => openAnswerForm()}
                    className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/30 font-medium transition"
                  >
                    + Add Answer
                  </button>
                </div>
              </div>

              <p className="-mt-4 text-[11px] text-slate-500">
                Import runs on this device. Use labeled blocks (<code>Question:</code>, <code>Answer:</code>, optional <code>Alternative wording:</code>) or a table with Question and Answer columns. Scanned PDFs need selectable text.
              </p>

              {/* Add Answer form */}
              {showAddAnswer && renderAnswerForm()}

              {/* Answers List */}
              <div className="space-y-4">
                {answers.map((ans) =>
                  editingAnswerId === ans.id ? (
                    <div key={ans.id}>{renderAnswerForm()}</div>
                  ) : (
                  <div
                    key={ans.id}
                    className="p-4 rounded-xl border border-slate-800 bg-slate-900/40 hover:border-slate-700 transition space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">{ans.title}</h3>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openAnswerForm(ans)}
                          className="text-xs px-2 py-0.5 rounded-md text-indigo-300 hover:bg-indigo-600/20 border border-indigo-500/30"
                          title="Edit"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete the answer "${ans.title}"?`)) handleDeleteAnswer(ans.id);
                          }}
                          className="text-slate-500 hover:text-rose-400 text-xs px-1"
                          title="Delete"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    <p
                      onClick={() => openAnswerForm(ans)}
                      title="Click to edit"
                      className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 p-3 rounded-lg border border-slate-800/80 whitespace-pre-wrap cursor-text hover:border-indigo-500/40"
                    >
                      {ans.answer}
                    </p>

                    {ans.shortAnswer && (
                      <div className="text-xs text-slate-400">
                        <span className="text-[10px] uppercase font-bold text-slate-500 mr-2">Short:</span>
                        {ans.shortAnswer}
                      </div>
                    )}

                    {ans.questionVariants && ans.questionVariants.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-slate-500">Variants:</span>
                        {ans.questionVariants.map((v, i) => (
                          <span
                            key={i}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700/60"
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  )
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Resume Import */}
          {activeTab === 'resume' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-white">Resume Import & Parsing</h2>
                <p className="text-xs text-slate-400">
                  Upload your CV or Resume (PDF). Parsing runs offline on your device; nothing is sent anywhere unless you click "Refine with AI".
                </p>
              </div>

              {/* Upload Zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-indigo-500/30 hover:border-indigo-500/60 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-900/30"
              >
                <input
                  type="file"
                  accept="application/pdf"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center mx-auto mb-3">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="12" y1="18" x2="12" y2="12"></line>
                    <line x1="9" y1="15" x2="15" y2="15"></line>
                  </svg>
                </div>
                <h3 className="text-sm font-semibold text-white">
                  {isParsingResume ? 'Parsing PDF contents...' : 'Click or drop your resume (PDF) here'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Extracts name, email, phone, education, skills, and links automatically.
                </p>
              </div>

              {/* Extracted Preview (editable) */}
              {extractedResume && (
                <div className="p-5 rounded-xl border border-indigo-500/30 bg-slate-900/60 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-indigo-300">Extracted Resume Data</h3>
                      <p className="text-[11px] text-slate-400">
                        Check and correct the values, then apply them to "{activeProfile?.name}".
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {aiConfigured(settings?.ai) && (
                        <button
                          onClick={handleRefineResumeWithAI}
                          disabled={isRefiningResume}
                          title="Sends the resume text to your configured AI provider"
                          className="text-xs px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-pink-600 to-purple-600 hover:opacity-90 text-white font-semibold transition disabled:opacity-60"
                        >
                          {isRefiningResume ? 'Refining...' : '✨ Refine with AI'}
                        </button>
                      )}
                      <button
                        onClick={handleApplyResumeToProfile}
                        className="text-xs px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition shadow-sm"
                      >
                        Apply to Current Profile
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {RESUME_FIELDS.map((field) => (
                      <div key={field.extractKey} className={field.extractKey === 'skills' ? 'md:col-span-2' : ''}>
                        <label className="text-[11px] text-slate-400">{field.label}</label>
                        <input
                          type="text"
                          value={extractedResume[field.extractKey] ?? ''}
                          placeholder="Not found, type it in"
                          onChange={(e) =>
                            setExtractedResume((prev) => (prev ? { ...prev, [field.extractKey]: e.target.value } : prev))
                          }
                          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    ))}
                  </div>

                  <details className="text-xs text-slate-400">
                    <summary className="cursor-pointer hover:text-slate-200">Show text read from the PDF</summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap bg-slate-950/60 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-300">
                      {extractedResume.rawText}
                    </pre>
                  </details>
                </div>
              )}

              {/* Resume text used as AI context */}
              {activeProfile && (
                <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
                  <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">Background for AI answers</h3>
                  <p className="text-[11px] text-slate-400">
                    AI answers use this text plus your facts and Answer Bank. Applying a resume fills it in. Add projects,
                    achievements or goals here for better answers. Stored only on this device.
                  </p>
                  <textarea
                    rows={8}
                    value={activeProfile.resumeText ?? ''}
                    placeholder="Paste your resume text, projects, achievements, career goals..."
                    onChange={(e) => handleResumeTextChange(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Templates */}
          {activeTab === 'templates' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-white">Starter Profile Templates</h2>
                <p className="text-xs text-slate-400">
                  Quickly spin up pre-configured profiles tailored for different form types.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {PROFILE_PRESETS.map((preset) => (
                  <div
                    key={preset.id}
                    className="p-5 rounded-2xl border border-slate-800 bg-slate-900/40 flex flex-col justify-between hover:border-indigo-500/40 transition"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white mb-1.5">{preset.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed mb-4">
                        {preset.description}
                      </p>
                    </div>

                    <button
                      onClick={() => handleCreateProfile(preset.name, preset.id)}
                      className="w-full text-xs py-2 rounded-xl bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-200 font-medium border border-slate-700/80 transition"
                    >
                      Use Template
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: Settings & Backup */}
          {activeTab === 'settings' && settings && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-white">Settings & Backup</h2>
                <p className="text-xs text-slate-400">
                  Control extension behavior, manage site permissions, and export/import your full profile.
                </p>
              </div>

              {/* Behavior Settings */}
              <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
                <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                  Behavior & Autofill Options
                </h3>

                <div
                  onClick={async () => {
                    const updated = await updateSettings({ inlineChipEnabled: !settings.inlineChipEnabled });
                    setSettingsState(updated);
                  }}
                  className="flex items-center justify-between cursor-pointer p-3 rounded-lg hover:bg-slate-800/40 transition"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-200">
                      Inline Suggestion Chip
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Show small "✦ AutoQuill" pill next to inputs when focused
                    </div>
                  </div>
                  <div
                    className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors duration-200 ease-in-out ${
                      settings.inlineChipEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ease-in-out ${
                        settings.inlineChipEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* AI Answers */}
              {aiDraft && (
                <div className="p-5 rounded-xl border border-purple-500/30 bg-slate-900/40 space-y-4">
                  <div>
                    <h3 className="text-xs font-bold text-purple-300 uppercase tracking-wider">✨ AI Answers</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Lets AutoQuill draft answers to open questions ("Why do you want to join?", "Describe a project...")
                      from your profile, resume text and Answer Bank. You always review answers before they are filled.
                      When used, the question, page text and your profile are sent to the provider you choose.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-400">Provider</label>
                      <select
                        value={aiDraft.provider}
                        onChange={(e) => {
                          const provider = e.target.value as AISettings['provider'];
                          const isCloud = provider === 'gemini' || provider === 'openai' || provider === 'anthropic';
                          updateAiDraft(isCloud ? { provider, keyProvider: provider } : { provider });
                        }}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="gemini">Google Gemini (API key)</option>
                        <option value="openai">OpenAI (API key)</option>
                        <option value="anthropic">Anthropic Claude (API key)</option>
                        <option value="auto">Auto: Chrome on-device AI, else API key</option>
                        <option value="builtin">Chrome on-device AI only (free, private)</option>
                        <option value="off">Off</option>
                      </select>
                    </div>

                    {aiDraft.provider === 'auto' && (
                      <div>
                        <label className="text-[11px] text-slate-400">API key provider (fallback)</label>
                        <select
                          value={aiDraft.keyProvider}
                          onChange={(e) => updateAiDraft({ keyProvider: e.target.value as AISettings['keyProvider'] })}
                          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {KEY_PROVIDERS.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {aiDraft.provider !== 'off' && aiDraft.provider !== 'builtin' && (() => {
                    const kp = KEY_PROVIDERS.find((p) => p.id === aiDraft.keyProvider) ?? KEY_PROVIDERS[0];
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="md:col-span-2">
                          <label className="text-[11px] text-slate-400 flex justify-between">
                            <span>{kp.name} API key</span>
                            <a href={kp.keyUrl} target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline">
                              Get a key ({kp.hint}) ↗
                            </a>
                          </label>
                          <div className="flex gap-2">
                            <input
                              type={showApiKey ? 'text' : 'password'}
                              value={aiDraft.apiKey}
                              placeholder="Paste your API key"
                              autoComplete="off"
                              spellCheck={false}
                              onChange={(e) => updateAiDraft({ apiKey: e.target.value })}
                              className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              onClick={() => setShowApiKey((v) => !v)}
                              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
                            >
                              {showApiKey ? 'Hide' : 'Show'}
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1">
                            Stored only in this browser's extension storage. Never shared with websites.
                          </p>
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400">Model (optional)</label>
                          <input
                            type="text"
                            value={aiDraft.model}
                            placeholder="Leave empty for the default"
                            onChange={(e) => updateAiDraft({ model: e.target.value })}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {(aiDraft.provider === 'auto' || aiDraft.provider === 'builtin') && (
                    <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                      <span>
                        Chrome on-device AI:{' '}
                        <b className={builtinStatus === 'available' ? 'text-emerald-400' : 'text-slate-300'}>
                          {builtinStatus === 'available' ? 'ready' : builtinStatus === 'unavailable' ? 'not supported in this Chrome' : builtinStatus}
                        </b>
                      </span>
                      {(builtinStatus === 'downloadable' || builtinStatus === 'downloading') && (
                        <button
                          onClick={handleDownloadBuiltin}
                          disabled={builtinProgress !== null}
                          className="text-xs px-3 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 disabled:opacity-60"
                        >
                          {builtinProgress !== null ? `Downloading ${Math.round(builtinProgress * 100)}%` : 'Download model'}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-3 flex-wrap pt-1">
                    <button
                      onClick={handleSaveAI}
                      className="text-xs px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                    >
                      Save AI Settings
                    </button>
                    {aiDraft.provider !== 'off' && (
                      <button
                        onClick={handleTestAI}
                        disabled={isTestingAI}
                        className="text-xs px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-60"
                      >
                        {isTestingAI ? 'Testing...' : 'Test Connection'}
                      </button>
                    )}
                    {aiTestStatus && (
                      <span className={`text-xs ${aiTestStatus.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {aiTestStatus.ok ? '✓ ' : '✗ '}
                        {aiTestStatus.text}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Disabled Sites */}
              <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-3">
                <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                  Disabled Sites
                </h3>
                <p className="text-xs text-slate-400">
                  AutoQuill will not show suggestions or floating buttons on these websites.
                </p>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. example.com"
                    value={newHostToDisable}
                    onChange={(e) => setNewHostToDisable(e.target.value)}
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    onClick={async () => {
                      if (!newHostToDisable.trim()) return;
                      const clean = newHostToDisable.trim().toLowerCase();
                      if (!settings.disabledHosts.includes(clean)) {
                        const updated = await updateSettings({
                          disabledHosts: [...settings.disabledHosts, clean],
                        });
                        setSettingsState(updated);
                        setNewHostToDisable('');
                        showToast(`Disabled on ${clean}`);
                      }
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 font-medium"
                  >
                    Add Host
                  </button>
                </div>

                {settings.disabledHosts.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {settings.disabledHosts.map((host) => (
                      <span
                        key={host}
                        className="text-xs px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-300 flex items-center gap-1.5"
                      >
                        {host}
                        <button
                          onClick={async () => {
                            const updated = await updateSettings({
                              disabledHosts: settings.disabledHosts.filter((h) => h !== host),
                            });
                            setSettingsState(updated);
                          }}
                          className="hover:text-rose-400"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Backup / Export / Import */}
              <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-3">
                <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                  Backup & Restore
                </h3>
                <p className="text-xs text-slate-400">
                  Download all profiles, answers, and settings as a clean JSON backup file, or restore from a previous backup.
                </p>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={handleExportJSON}
                    className="text-xs px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition shadow-sm"
                  >
                    Export All Data (JSON)
                  </button>

                  <label className="text-xs px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition cursor-pointer border border-slate-700">
                    Import Backup (JSON)
                    <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

