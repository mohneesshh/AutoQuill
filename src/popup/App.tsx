// ============================================================
// AutoQuill — Popup Launcher UI (React + Tailwind)
// ============================================================
import React, { useState, useEffect } from 'react';
import { Profile } from '../types';
import {
  getAllProfiles,
  getActiveProfile,
  setActiveProfile,
} from '../storage/profileRepo';
import {
  isHostAllowed,
  toggleHostDisabled,
} from '../storage/settingsRepo';

/**
 * Send SCAN_FORM to the tab. If no content script answers (tab opened before the
 * extension was installed/reloaded), inject it on demand and retry once.
 */
async function scanTab(tabId: number): Promise<any> {
  const send = () => chrome.tabs.sendMessage(tabId, { type: 'SCAN_FORM' }).catch(() => null);
  const res = await send();
  if (res) return res;

  try {
    const files = chrome.runtime.getManifest().content_scripts?.[0]?.js ?? [];
    await chrome.scripting.executeScript({ target: { tabId }, files });
  } catch (err) {
    console.warn('[AutoQuill] Could not inject content script:', err);
    return null;
  }
  // The loader imports the real script asynchronously; give it a moment to register its listener
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 150));
    const retry = await send();
    if (retry) return retry;
  }
  return null;
}

export const App: React.FC = () => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfileState] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tabInfo, setTabInfo] = useState<{
    tabId?: number;
    url?: string;
    hostname?: string;
    isForm: boolean;
    adapterName?: string;
    fieldCount?: number;
  }>({ isForm: false });
  const [isSiteAllowed, setIsSiteAllowed] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      setIsLoading(true);
      try {
        const [loadedProfiles, currentActive] = await Promise.all([
          getAllProfiles(),
          getActiveProfile(),
        ]);
        setProfiles(loadedProfiles);
        setActiveProfileState(currentActive || loadedProfiles[0] || null);

        // Check active tab
        if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
          chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            const currentTab = tabs[0];
            if (currentTab?.id && currentTab.url) {
              try {
                const parsedUrl = new URL(currentTab.url);
                const allowed = await isHostAllowed(parsedUrl.hostname);
                setIsSiteAllowed(allowed);

                // Ask content script to scan form
                const res = await scanTab(currentTab.id);
                if (res && res.success) {
                  setTabInfo({
                    tabId: currentTab.id,
                    url: currentTab.url,
                    hostname: parsedUrl.hostname,
                    isForm: res.fieldCount > 0,
                    adapterName: res.adapterName,
                    fieldCount: res.fieldCount,
                  });
                } else {
                  setTabInfo({
                    tabId: currentTab.id,
                    url: currentTab.url,
                    hostname: parsedUrl.hostname,
                    isForm: false,
                  });
                }
              } catch {
                // Not a valid web URL (e.g. chrome://)
              }
            }
          });
        }
      } catch (err) {
        console.error('Error in popup init:', err);
      } finally {
        setIsLoading(false);
      }
    }

    init();
  }, []);

  const handleSelectProfile = async (id: string) => {
    const updated = await setActiveProfile(id);
    if (updated) {
      setActiveProfileState(updated);
      setStatusMessage(`Profile: ${updated.name}`);
      setTimeout(() => setStatusMessage(null), 2000);
    }
  };

  const handleLaunchReview = () => {
    if (tabInfo.tabId && typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
      chrome.tabs.sendMessage(tabInfo.tabId, { type: 'OPEN_REVIEW_PANEL' });
      window.close(); // Close popup so user can view review panel
    }
  };

  const handleToggleSite = async () => {
    if (!tabInfo.hostname) return;
    const nowDisabled = await toggleHostDisabled(tabInfo.hostname);
    setIsSiteAllowed(!nowDisabled);
  };

  const handleOpenDashboard = () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html') });
    } else if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      window.open(chrome.runtime.getURL('src/options/index.html'));
    } else {
      window.open('/src/options/index.html', '_blank');
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 text-center text-xs text-slate-400">
        Loading AutoQuill...
      </div>
    );
  }

  return (
    <div className="w-[360px] bg-slate-950 text-slate-100 font-sans p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center shadow-md shadow-indigo-500/20">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#72530f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              <path d="m15 5 4 4" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-bold bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-transparent leading-none">
              AutoQuill
            </h1>
            <span className="text-[10px] text-slate-400">Review & Fill Launcher</span>
          </div>
        </div>

        <button
          onClick={handleOpenDashboard}
          className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 transition"
          title="Open Full Dashboard"
        >
          <span>Dashboard</span>
          <span>↗</span>
        </button>
      </div>

      {/* Active Profile Dropdown */}
      <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Active Profile</span>
          <span className="text-[11px] text-indigo-400">{activeProfile?.facts.length || 0} fields</span>
        </div>
        <select
          value={activeProfile?.id || ''}
          onChange={(e) => handleSelectProfile(e.target.value)}
          className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Page Detection Status & Action */}
      <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">Current Page</span>
          {tabInfo.isForm ? (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
              ✓ Form Detected
            </span>
          ) : (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
              No form found
            </span>
          )}
        </div>

        {tabInfo.isForm && (
          <div className="text-xs text-slate-300 flex items-center justify-between">
            <span>Engine: <b>{tabInfo.adapterName || 'Standard Form'}</b></span>
            <span className="text-slate-400">{tabInfo.fieldCount} fields</span>
          </div>
        )}

        {/* Primary Review & Fill Trigger */}
        <button
          onClick={handleLaunchReview}
          disabled={!tabInfo.isForm || !isSiteAllowed}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-md transition ${
            tabInfo.isForm && isSiteAllowed
              ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white shadow-indigo-500/20'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            <path d="m15 5 4 4" />
          </svg>
          <span>Review & Fill on This Tab</span>
        </button>

        <p className="text-[11px] text-slate-400 text-center">
          Shortcut: <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono">Alt+Shift+F</kbd>
        </p>
      </div>

      {/* Per-site enable/disable */}
      {tabInfo.hostname && (
        <div className="flex items-center justify-between pt-1 text-xs text-slate-400 border-t border-slate-800/80">
          <span className="truncate max-w-[190px]" title={tabInfo.hostname}>
            {tabInfo.hostname}
          </span>
          <button
            onClick={handleToggleSite}
            className={`text-[11px] font-medium transition ${
              isSiteAllowed
                ? 'text-emerald-400 hover:text-rose-400'
                : 'text-rose-400 hover:text-emerald-400'
            }`}
          >
            {isSiteAllowed ? 'Enabled (Click to disable)' : 'Disabled (Click to enable)'}
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="text-[11px] text-center text-indigo-400 font-medium animate-pulse">
          {statusMessage}
        </div>
      )}
    </div>
  );
};
