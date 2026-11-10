// ============================================================
// AutoQuill — Popup UI (React + Tailwind)
// ============================================================
import React, { useState, useEffect, useRef } from 'react';
import { Profile, ProfileField } from '../types';
import {
  getAllProfiles,
  saveProfile,
  deleteProfile,
  getActiveProfile,
  setActiveProfile,
  addFieldToProfile,
  removeFieldFromProfile,
} from '../storage/profileRepo';
import { PROFILE_PRESETS } from '../storage/presets';
import {
  extractTextFromPDF,
  parseResumeText,
  ExtractedResumeData,
} from '../resume/resumeExtractor';

export const App: React.FC = () => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfileState] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tabInfo, setTabInfo] = useState<{ isForm: boolean; title: string; url: string }>({
    isForm: false,
    title: '',
    url: '',
  });

  // UI modes: fill | edit | resume | create_profile
  const [view, setView] = useState<'fill' | 'edit' | 'resume' | 'create_profile'>('fill');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isFilling, setIsFilling] = useState(false);

  // New profile form state
  const [newProfileName, setNewProfileName] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('student_college');

  // Inline field addition state
  const [inlineLabel, setInlineLabel] = useState('');
  const [inlineValue, setInlineValue] = useState('');

  // Resume upload state
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [extractedResume, setExtractedResume] = useState<ExtractedResumeData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Initial Load: Load profiles & check active tab
  useEffect(() => {
    async function init() {
      setIsLoading(true);
      try {
        const loadedProfiles = await getAllProfiles();
        setProfiles(loadedProfiles);

        const currentActive = await getActiveProfile();
        setActiveProfileState(currentActive || loadedProfiles[0] || null);
      } catch (err) {
        console.error('Error loading profiles:', err);
      } finally {
        setIsLoading(false);
      }

      // Check current tab
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          const currentTab = tabs[0];
          if (currentTab?.url) {
            const isGoogleForm = currentTab.url.includes('docs.google.com/forms');
            const isTypeform = currentTab.url.includes('typeform.com');
            setTabInfo({
              isForm: isGoogleForm || isTypeform,
              title: currentTab.title || 'Form Page',
              url: currentTab.url,
            });
          }
        });
      }
    }

    init();
  }, []);

  // 2. Switch Profile
  const handleSelectProfile = async (id: string) => {
    const updated = await setActiveProfile(id);
    if (updated) {
      setActiveProfileState(updated);
      setStatusMessage({ text: `Switched to "${updated.name}"`, type: 'info' });
    }
  };

  // 3. Field Value Update
  const handleFieldValueChange = async (fieldId: string, newValue: string) => {
    if (!activeProfile) return;
    const updatedFields = activeProfile.fields.map((f) =>
      f.id === fieldId ? { ...f, value: newValue } : f
    );
    const updatedProfile = { ...activeProfile, fields: updatedFields };
    setActiveProfileState(updatedProfile);
    await saveProfile(updatedProfile);

    setProfiles((prev) =>
      prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p))
    );
  };

  // 4. Delete a Field from Active Profile
  const handleDeleteField = async (fieldId: string) => {
    if (!activeProfile) return;
    const updated = await removeFieldFromProfile(activeProfile.id, fieldId);
    if (updated) {
      setActiveProfileState(updated);
      setProfiles((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
    }
  };

  // 5. Add Inline Custom Field
  const handleAddInlineField = async () => {
    if (!activeProfile || !inlineLabel.trim()) return;

    const label = inlineLabel.trim();
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

    // Generate intelligent default aliases
    const aliases = [
      label.toLowerCase(),
      label.toLowerCase().replace(/\s+/g, ''),
      label.toLowerCase().replace(/&/g, 'and'),
    ];

    const newField: ProfileField = {
      id: `field_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      key,
      displayLabel: label,
      value: inlineValue.trim(),
      fieldType: 'text',
      aliases,
    };

    const updated = await addFieldToProfile(activeProfile.id, newField);
    if (updated) {
      setActiveProfileState(updated);
      setProfiles((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      setInlineLabel('');
      setInlineValue('');
      setStatusMessage({ text: `Added "${newField.displayLabel}"!`, type: 'success' });
    }
  };

  // 6. Resume File Upload Handler
  const handleResumeFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingResume(true);
    setStatusMessage({ text: 'Reading and parsing resume offline...', type: 'info' });

    try {
      let rawText = '';
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const buffer = await file.arrayBuffer();
        rawText = await extractTextFromPDF(buffer);
      } else {
        rawText = await file.text();
      }

      if (!rawText || rawText.trim().length < 15) {
        setStatusMessage({
          text: 'Could not extract readable text from this file. Ensure it is not a scanned image.',
          type: 'error',
        });
        setIsParsingResume(false);
        return;
      }

      const extracted = parseResumeText(rawText);
      setExtractedResume(extracted);
      setStatusMessage({
        text: `Extracted details from resume! Review and apply below.`,
        type: 'success',
      });
    } catch (err) {
      console.error('Resume parse error:', err);
      setStatusMessage({ text: 'Failed to parse resume file.', type: 'error' });
    } finally {
      setIsParsingResume(false);
    }
  };

  // 7. Apply Extracted Resume to Active Profile
  const handleApplyResumeToProfile = async (targetProfile: Profile) => {
    if (!extractedResume) return;

    const mapping: Record<string, string | undefined> = {
      full_name: extractedResume.fullName,
      email: extractedResume.email,
      phone_number: extractedResume.phone,
      school: extractedResume.school,
      major: extractedResume.major,
      graduation_year: extractedResume.graduationYear,
      city_and_state: extractedResume.cityAndState || extractedResume.location,
      linkedin: extractedResume.linkedin,
      github: extractedResume.github,
      website: extractedResume.website,
      skills: extractedResume.skills,
    };

    const updatedFields = [...targetProfile.fields];

    // Update existing fields if extracted has value
    for (const field of updatedFields) {
      const extractedVal = mapping[field.key];
      if (extractedVal && !field.value.trim()) {
        field.value = extractedVal;
      }
    }

    // Add any extracted fields that were not present in the profile
    const existingKeys = new Set(updatedFields.map((f) => f.key));
    const labelMapping: Record<string, string> = {
      full_name: 'Full Name',
      email: 'Email Address',
      phone_number: 'Phone Number',
      school: 'Institute / University',
      major: 'Course & Specialization',
      graduation_year: 'Year of Graduation',
      city_and_state: 'City & State',
      linkedin: 'LinkedIn Profile',
      github: 'GitHub Profile',
      website: 'Portfolio / Website',
      skills: 'Skills',
    };

    for (const [key, val] of Object.entries(mapping)) {
      if (val && !existingKeys.has(key)) {
        updatedFields.push({
          id: `field_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          key,
          displayLabel: labelMapping[key] || key,
          value: val,
          fieldType: 'text',
          aliases: [labelMapping[key]?.toLowerCase() || key],
        });
      }
    }

    const updatedProfile = { ...targetProfile, fields: updatedFields };
    await saveProfile(updatedProfile);
    setActiveProfileState(updatedProfile);
    setProfiles((prev) =>
      prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p))
    );
    setView('edit');
    setStatusMessage({ text: 'Resume details merged into profile!', type: 'success' });
  };

  // 8. Create New Profile from Extracted Resume
  const handleCreateProfileFromResume = async () => {
    if (!extractedResume) return;

    const profileName = extractedResume.fullName
      ? `${extractedResume.fullName} (Resume)`
      : 'Resume Profile';

    const newProfile: Profile = {
      id: `profile_${Date.now()}`,
      name: profileName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fields: [],
    };

    await saveProfile(newProfile);
    await setActiveProfile(newProfile.id);
    setProfiles((prev) => [...prev, newProfile]);
    setActiveProfileState(newProfile);

    await handleApplyResumeToProfile(newProfile);
  };

  // 9. Create Profile from Template Preset
  const handleCreateProfile = async () => {
    const preset = PROFILE_PRESETS.find((p) => p.id === selectedPresetId);
    let newProfile: Profile;

    if (preset) {
      newProfile = preset.createProfile();
      if (newProfileName.trim()) {
        newProfile.name = newProfileName.trim();
      }
    } else {
      newProfile = {
        id: `profile_${Date.now()}`,
        name: newProfileName.trim() || 'Custom Profile',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        fields: [],
      };
    }

    await saveProfile(newProfile);
    await setActiveProfile(newProfile.id);

    setProfiles((prev) => [...prev, newProfile]);
    setActiveProfileState(newProfile);
    setView('edit');
    setStatusMessage({ text: `Created profile "${newProfile.name}"!`, type: 'success' });
  };

  // 10. Delete Current Profile
  const handleDeleteCurrentProfile = async () => {
    if (!activeProfile || profiles.length <= 1) {
      alert('You must keep at least one profile.');
      return;
    }
    if (!confirm(`Delete profile "${activeProfile.name}"?`)) return;

    await deleteProfile(activeProfile.id);
    const remaining = profiles.filter((p) => p.id !== activeProfile.id);
    setProfiles(remaining);
    setActiveProfileState(remaining[0] || null);
    setStatusMessage({ text: 'Profile deleted.', type: 'info' });
  };

  // 11. Trigger Autofill on Active Tab
  const handleAutofill = async () => {
    if (!activeProfile) {
      setStatusMessage({ text: 'Please select or create a profile first.', type: 'error' });
      return;
    }

    setIsFilling(true);
    setStatusMessage({ text: 'Scanning form and matching fields...', type: 'info' });

    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      setIsFilling(false);
      setStatusMessage({ text: 'Autofill available in Chrome Extension environment.', type: 'info' });
      return;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (!activeTab?.id) {
        setIsFilling(false);
        setStatusMessage({ text: 'No active browser tab found.', type: 'error' });
        return;
      }

      chrome.tabs.sendMessage(
        activeTab.id,
        { type: 'AUTOFILL_FORM', profile: activeProfile },
        (response) => {
          setIsFilling(false);
          if (chrome.runtime.lastError) {
            setStatusMessage({
              text: 'Could not connect to page. Try refreshing the Google Form tab.',
              type: 'error',
            });
            return;
          }

          if (response && response.success) {
            if (response.filledCount > 0) {
              setStatusMessage({
                text: `✨ Successfully filled ${response.filledCount} fields! (${response.filledFieldNames.slice(0, 3).join(', ')}${response.filledCount > 3 ? '...' : ''})`,
                type: 'success',
              });
            } else {
              setStatusMessage({
                text: `Found ${response.totalFound} fields, but none matched non-empty profile values. Check your field values in Edit Data!`,
                type: 'info',
              });
            }
          } else {
            setStatusMessage({
              text: response?.error || 'Failed to fill form.',
              type: 'error',
            });
          }
        }
      );
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[480px]">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[550px] max-h-[600px] overflow-hidden bg-slate-950 text-slate-100">
      {/* ---- Header ---- */}
      <header className="px-4 pt-3 pb-2 border-b border-slate-800/80 bg-slate-900/70 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                <path d="m15 5 4 4" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-bold tracking-tight bg-gradient-to-r from-indigo-300 via-indigo-200 to-purple-300 bg-clip-text text-transparent">
                  AutoQuill
                </h1>
                <span className="text-[9px] px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-medium border border-emerald-500/20">
                  Offline
                </span>
              </div>
            </div>
          </div>

          {/* Nav Tabs */}
          <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-lg border border-slate-700/60">
            <button
              onClick={() => setView('fill')}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-all ${view === 'fill' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              Fill
            </button>
            <button
              onClick={() => setView('edit')}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-all ${view === 'edit' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              Fields
            </button>
            <button
              onClick={() => setView('resume')}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-all flex items-center gap-1 ${view === 'resume' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
            >
              <span>📄</span> Resume
            </button>
          </div>
        </div>

        {/* Profile Switcher Bar */}
        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 flex-1 min-w-0">
            <span className="text-slate-500 text-[11px]">Profile:</span>
            <select
              value={activeProfile?.id || ''}
              onChange={(e) => handleSelectProfile(e.target.value)}
              className="bg-slate-800 text-[11px] text-slate-100 font-medium rounded px-2 py-1 border border-slate-700 focus:outline-none focus:border-indigo-500 flex-1 truncate"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.fields.filter((f) => f.value.trim() !== '').length}/{p.fields.length} filled)
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setView('create_profile')}
            className="text-[10.5px] font-medium px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700/80 transition-all flex items-center gap-1 whitespace-nowrap"
            title="Create a new profile"
          >
            <span>+</span> New
          </button>
        </div>
      </header>

      {/* ---- Status Notice ---- */}
      {statusMessage && (
        <div
          className={`px-4 py-1.5 text-[11px] flex items-center justify-between border-b ${statusMessage.type === 'success'
            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40'
            : statusMessage.type === 'error'
              ? 'bg-rose-950/60 text-rose-300 border-rose-800/40'
              : 'bg-indigo-950/60 text-indigo-300 border-indigo-800/40'
            }`}
        >
          <span className="truncate pr-2">{statusMessage.text}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-xs opacity-60 hover:opacity-100 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* ---- Tab Detection Status ---- */}
      <div className="px-4 py-1.5 bg-slate-900/40 border-b border-slate-800/50 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1.5 truncate">
          <span
            className={`w-2 h-2 rounded-full ${tabInfo.isForm ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
          />
          <span className="truncate text-slate-300">
            {tabInfo.isForm ? `${tabInfo.title}` : 'Ready — Open Google Forms or Typeform'}
          </span>
        </div>
        {tabInfo.isForm && (
          <span className="text-[9.5px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-medium">
            Active
          </span>
        )}
      </div>

      {/* ---- Main Body Content ---- */}
      <main className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
        {/* VIEW 1: FILL FORM */}
        {view === 'fill' && (
          <div className="space-y-3">
            {/* Big Action Card */}
            <div className="p-3.5 rounded-xl bg-gradient-to-br from-indigo-950/80 via-slate-900 to-indigo-950/40 border border-indigo-500/30 shadow-lg shadow-indigo-950/50">
              <div className="flex items-center justify-between mb-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">Autofill Form</h2>
                  <p className="text-[11px] text-slate-400">
                    Matches current profile data to page questions
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono font-medium text-indigo-300">
                    {activeProfile?.fields.filter((f) => f.value.trim() !== '').length || 0} Ready
                  </span>
                </div>
              </div>

              <button
                disabled={isFilling || !tabInfo.isForm}
                onClick={handleAutofill}
                className={`w-full py-2.5 px-4 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-all shadow-md ${!tabInfo.isForm
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                  : isFilling
                    ? 'bg-indigo-700 text-white cursor-wait'
                    : 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-indigo-600/30 active:scale-[0.98]'
                  }`}
              >
                {isFilling ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Filling Form...</span>
                  </>
                ) : (
                  <>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                    <span>✦ Autofill Form Now</span>
                  </>
                )}
              </button>

              {!tabInfo.isForm && (
                <p className="text-[10px] text-amber-400/90 text-center mt-2">
                  ℹ Navigate to a Google Form tab to enable autofill.
                </p>
              )}
            </div>

            {/* Quick Preview of Filled Values */}
            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Active Profile Data</span>
                <button
                  onClick={() => setView('edit')}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 font-medium"
                >
                  Manage Fields ({activeProfile?.fields.length || 0}) →
                </button>
              </div>

              <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1">
                {activeProfile?.fields.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between text-[11px] py-1 px-2 rounded bg-slate-800/40 border border-slate-800"
                  >
                    <span className="text-slate-400 font-medium truncate max-w-[130px]">{f.displayLabel}:</span>
                    <span className="text-slate-200 truncate max-w-[180px] text-right font-mono text-[10.5px]">
                      {f.value ? f.value : <em className="text-slate-600 not-italic">empty</em>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: EDIT PROFILE DATA (UNLIMITED FIELDS WITH INLINE ADD) */}
        {view === 'edit' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Fields ({activeProfile?.fields.length})
                </h2>
                <p className="text-[10.5px] text-slate-400">
                  Add any number of custom questions and your answers below.
                </p>
              </div>
            </div>

            {/* Inline Quick Add Form */}
            <div className="p-2.5 rounded-lg bg-indigo-950/30 border border-indigo-500/30 space-y-2">
              <span className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1">
                <span>+</span> Add Any Custom Field
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={inlineLabel}
                  onChange={(e) => setInlineLabel(e.target.value)}
                  placeholder="Question / Label (e.g. Roll No)"
                  className="bg-slate-900 text-xs text-slate-100 px-2 py-1.5 rounded border border-slate-700 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={inlineValue}
                  onChange={(e) => setInlineValue(e.target.value)}
                  placeholder="Your Answer / Value"
                  onKeyDown={(e) => e.key === 'Enter' && handleAddInlineField()}
                  className="bg-slate-900 text-xs text-slate-100 px-2 py-1.5 rounded border border-slate-700 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <button
                disabled={!inlineLabel.trim()}
                onClick={handleAddInlineField}
                className="w-full py-1 text-xs font-medium rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-all disabled:opacity-50"
              >
                + Add Field to Profile
              </button>
            </div>

            {/* Existing Fields List */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {activeProfile?.fields.map((field) => (
                <div key={field.id} className="group bg-slate-900/80 p-2 rounded-lg border border-slate-800 hover:border-slate-700 space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11.5px] font-medium text-slate-300">
                      {field.displayLabel}
                    </label>
                    <button
                      onClick={() => handleDeleteField(field.id)}
                      className="text-slate-600 hover:text-rose-400 text-xs transition-colors px-1"
                      title="Delete this field"
                    >
                      ✕
                    </button>
                  </div>
                  <input
                    type="text"
                    value={field.value}
                    onChange={(e) => handleFieldValueChange(field.id, e.target.value)}
                    placeholder={`Enter ${field.displayLabel}...`}
                    className="w-full bg-slate-950 text-xs text-slate-100 px-2.5 py-1.5 rounded border border-slate-700/80 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-between border-t border-slate-800/80">
              <button
                onClick={handleDeleteCurrentProfile}
                className="text-[11px] text-rose-400 hover:text-rose-300 font-medium px-2 py-1 rounded hover:bg-rose-950/40 transition-colors"
              >
                Delete Profile
              </button>
              <button
                onClick={() => setView('fill')}
                className="text-xs font-medium px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
              >
                Done Editing
              </button>
            </div>
          </div>
        )}

        {/* VIEW 3: RESUME UPLOADER & EXTRACTOR */}
        {view === 'resume' && (
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Upload Resume</h2>
              <p className="text-[11px] text-slate-400">
                100% offline text extraction (PDF, TXT, MD). Never uploads to cloud.
              </p>
            </div>

            {/* Hidden file input */}
            <input
              type="file"
              ref={fileInputRef}
              accept=".pdf,.txt,.md"
              onChange={handleResumeFileSelected}
              className="hidden"
            />

            {/* Dropzone Card */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-5 border-2 border-dashed border-indigo-500/40 hover:border-indigo-500/80 rounded-xl bg-slate-900/50 hover:bg-indigo-950/20 text-center cursor-pointer transition-all space-y-2"
            >
              <div className="w-10 h-10 mx-auto rounded-full bg-indigo-900/40 flex items-center justify-center text-indigo-300 text-xl">
                📄
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  {isParsingResume ? 'Parsing Document...' : 'Click to select Resume'}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">Supports PDF, TXT, Markdown</p>
              </div>
            </div>

            {/* Extracted Details Preview */}
            {extractedResume && (
              <div className="rounded-xl bg-slate-900/90 border border-indigo-500/30 p-3 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                  <span className="text-xs font-semibold text-indigo-300">Extracted Information</span>
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded font-mono">
                    Parsed
                  </span>
                </div>

                <div className="space-y-1 text-[11px] max-h-[160px] overflow-y-auto pr-1">
                  {extractedResume.fullName && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Name:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.fullName}</span>
                    </div>
                  )}
                  {extractedResume.email && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Email:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.email}</span>
                    </div>
                  )}
                  {extractedResume.phone && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Phone:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.phone}</span>
                    </div>
                  )}
                  {extractedResume.school && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">College:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.school}</span>
                    </div>
                  )}
                  {extractedResume.major && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Course:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.major}</span>
                    </div>
                  )}
                  {extractedResume.graduationYear && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Grad Year:</span>
                      <span className="text-slate-200 font-medium">{extractedResume.graduationYear}</span>
                    </div>
                  )}
                  {extractedResume.cityAndState && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Location:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.cityAndState}</span>
                    </div>
                  )}
                  {extractedResume.skills && (
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-400">Skills:</span>
                      <span className="text-slate-200 font-medium truncate max-w-[190px]">{extractedResume.skills}</span>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-800">
                  <button
                    onClick={() => activeProfile && handleApplyResumeToProfile(activeProfile)}
                    className="flex-1 py-1.5 text-[11px] font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                  >
                    Merge into Active
                  </button>
                  <button
                    onClick={handleCreateProfileFromResume}
                    className="flex-1 py-1.5 text-[11px] font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 transition-colors"
                  >
                    + As New Profile
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 4: CREATE PROFILE */}
        {view === 'create_profile' && (
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Create New Profile</h2>
              <p className="text-[11px] text-slate-400">
                Choose a pre-built template or start blank.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Profile Name</label>
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="e.g. Hackathons / Club Registration"
                className="w-full bg-slate-900 text-xs text-slate-100 px-3 py-2 rounded-lg border border-slate-700 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Choose Starter Template</label>
              <div className="space-y-1.5">
                {PROFILE_PRESETS.map((preset) => (
                  <div
                    key={preset.id}
                    onClick={() => setSelectedPresetId(preset.id)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-all ${selectedPresetId === preset.id
                      ? 'bg-indigo-950/70 border-indigo-500 shadow-sm'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200">{preset.name}</span>
                      {selectedPresetId === preset.id && (
                        <span className="text-[10px] text-indigo-400 font-bold">Selected</span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">{preset.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setView('fill')}
                className="flex-1 py-1.5 text-xs text-slate-400 hover:text-slate-200 font-medium rounded-lg bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateProfile}
                className="flex-1 py-1.5 text-xs text-white font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 transition-colors shadow-md"
              >
                Create Profile
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ---- Footer ---- */}
      <footer className="px-4 py-2 border-t border-slate-800/80 bg-slate-900/60 text-[10px] text-slate-500 flex items-center justify-between">
        <span>No cloud · 100% deterministic</span>
        <span className="font-mono text-slate-600">v0.2.0</span>
      </footer>
    </div>
  );
};
