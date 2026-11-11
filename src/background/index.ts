// ============================================================
// AutoQuill — Background Service Worker (MV3)
// ============================================================
import { PROFILE_PRESETS } from '../storage/presets';
import { syncActiveProfileToStorage } from '../storage/db';

console.log('[AutoQuill] Service worker loaded.');

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    console.log('[AutoQuill] Installed. Initializing default preset profile...');
    const defaultProfile = PROFILE_PRESETS[0].createProfile();

    await syncActiveProfileToStorage(defaultProfile);
    chrome.storage.local.set({
      overlayEnabled: true,
      autoquill_user_settings: {
        activeProfileId: defaultProfile.id,
        inlineChipEnabled: true,
        siteMode: 'all',
        disabledHosts: [],
        shortcutHints: true,
        overlayEnabled: true,
      },
    });
  }
});

// Listen for keyboard command triggers (e.g. Alt+Shift+F)
if (chrome.commands?.onCommand) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'fill_all') {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeTabId = tabs[0]?.id;
      if (activeTabId) {
        chrome.tabs.sendMessage(activeTabId, { type: 'OPEN_REVIEW_PANEL' }).catch(() => {
          // Tab might not have content script loaded
        });
      }
    }
  });
}

// Listen for messages from popup, options, or content scripts
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'GET_ACTIVE_PROFILE') {
    chrome.storage.local.get(['activeProfileData', 'activeProfileId'], (result) => {
      sendResponse({
        activeProfileId: result.activeProfileId ?? null,
        activeProfileData: result.activeProfileData ?? null,
      });
    });
    return true;
  }

  if (message.type === 'SET_ACTIVE_PROFILE') {
    chrome.storage.local.set(
      {
        activeProfileId: message.profileId,
        activeProfileData: message.profile,
      },
      () => {
        sendResponse({ success: true });
      }
    );
    return true;
  }

  if (message.type === 'OPEN_OPTIONS_PAGE') {
    if (chrome.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else if (chrome.tabs?.create) {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html') });
    }
    sendResponse({ success: true });
    return true;
  }
});

export { };
