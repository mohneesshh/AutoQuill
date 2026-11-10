// ============================================================
// AutoQuill — Background Service Worker (MV3)
// ============================================================
import { PROFILE_PRESETS } from '../storage/presets';

console.log('[AutoQuill] Service worker loaded.');

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    console.log('[AutoQuill] Installed. Initializing default preset profile...');
    const defaultProfile = PROFILE_PRESETS[0].createProfile();

    chrome.storage.local.set({
      activeProfileId: defaultProfile.id,
      activeProfileData: defaultProfile,
      overlayEnabled: true,
    });
  }
});

// Listen for messages from popup or content scripts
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
});

export {};
