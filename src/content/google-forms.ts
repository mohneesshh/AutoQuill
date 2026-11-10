// ============================================================
// AutoQuill — Google Forms Content Script
// ============================================================
import { Profile } from '../types';
import { matchAllFields } from '../engine/matcher';
import { scanGoogleFormFields, fillGoogleFormField } from './google-forms-scanner';

const TAG = '[AutoQuill·GoogleForms]';

/** Execute form autofill with the given profile */
async function executeAutofill(profile: Profile): Promise<{
  totalFound: number;
  filledCount: number;
  filledFieldNames: string[];
}> {
  console.log(`${TAG} Executing autofill with profile: "${profile.name}" (${profile.fields.length} fields)`);
  
  const domFields = scanGoogleFormFields();
  console.log(`${TAG} Scanned ${domFields.length} form questions from DOM:`, domFields.map(f => f.rawLabel));

  const matchResults = matchAllFields(domFields, profile.fields);
  console.log(`${TAG} Match results:`, matchResults);

  let filledCount = 0;
  const filledFieldNames: string[] = [];

  for (const match of matchResults) {
    if (
      (match.tier === 'high' || match.tier === 'low') &&
      match.matchedProfileField &&
      match.matchedProfileField.value.trim() !== ''
    ) {
      const success = await fillGoogleFormField(
        match.domField,
        match.matchedProfileField.value
      );
      if (success) {
        filledCount++;
        filledFieldNames.push(match.domField.rawLabel);
      }
    }
  }

  console.log(`${TAG} Finished filling. Successfully filled ${filledCount}/${domFields.length} fields.`);
  return {
    totalFound: domFields.length,
    filledCount,
    filledFieldNames,
  };
}

/** Get active profile stored in local storage */
async function getStoredActiveProfile(): Promise<Profile | null> {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(['activeProfileData'], (res) => {
        resolve(res.activeProfileData ?? null);
      });
    } else {
      resolve(null);
    }
  });
}

/**
 * Create and inject a subtle floating action widget on Google Forms
 */
function injectFloatingPill(): void {
  // Prevent duplicate injection
  if (document.getElementById('autoquill-floating-widget')) return;

  const widget = document.createElement('div');
  widget.id = 'autoquill-floating-widget';
  widget.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 999999;
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0f172a;
    border: 1px solid rgba(99, 102, 241, 0.4);
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 0 15px rgba(99, 102, 241, 0.2);
    border-radius: 9999px;
    padding: 6px 14px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #ffffff;
    user-select: none;
    transition: all 0.2s ease;
  `;

  widget.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px; cursor: pointer;" id="autoquill-fill-trigger">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
      </svg>
      <span style="font-size: 13px; font-weight: 600; background: linear-gradient(to right, #a5b4fc, #818cf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
        AutoQuill Autofill
      </span>
      <span id="autoquill-badge" style="font-size: 11px; padding: 2px 7px; border-radius: 12px; background: rgba(99, 102, 241, 0.25); color: #c7d2fe; font-weight: 500;">
        Ready
      </span>
    </div>
    <div id="autoquill-close-btn" style="cursor: pointer; opacity: 0.5; font-size: 14px; margin-left: 4px; padding: 0 4px;" title="Dismiss">
      ✕
    </div>
  `;

  document.body.appendChild(widget);

  const fillBtn = widget.querySelector('#autoquill-fill-trigger');
  const badge = widget.querySelector('#autoquill-badge') as HTMLElement;
  const closeBtn = widget.querySelector('#autoquill-close-btn');

  closeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    widget.style.display = 'none';
  });

  fillBtn?.addEventListener('click', async () => {
    if (badge) {
      badge.innerText = 'Filling...';
      badge.style.background = 'rgba(234, 179, 8, 0.25)';
      badge.style.color = '#fef08a';
    }

    const profile = await getStoredActiveProfile();
    if (!profile) {
      if (badge) {
        badge.innerText = 'No profile set';
        badge.style.background = 'rgba(239, 68, 68, 0.25)';
        badge.style.color = '#fca5a5';
      }
      return;
    }

    const res = await executeAutofill(profile);
    if (badge) {
      badge.innerText = `Filled ${res.filledCount}`;
      badge.style.background = 'rgba(16, 185, 129, 0.25)';
      badge.style.color = '#86efac';
    }
  });
}

// 1. Initialise Message Listener for Popup and Background commands
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'SCAN_FORM') {
      const fields = scanGoogleFormFields();
      sendResponse({
        success: true,
        fieldCount: fields.length,
        fieldLabels: fields.map((f) => f.rawLabel),
      });
      return true;
    }

    if (message.type === 'AUTOFILL_FORM') {
      (async () => {
        let profile = message.profile as Profile | undefined;
        if (!profile) {
          profile = (await getStoredActiveProfile()) ?? undefined;
        }

        if (!profile) {
          sendResponse({
            success: false,
            error: 'No profile provided or found in storage.',
          });
          return;
        }

        const result = await executeAutofill(profile);
        sendResponse({
          success: true,
          ...result,
        });
      })();
      return true; // async sendResponse
    }
  });
}

// 2. Self-init when page is ready
(() => {
  console.log(`${TAG} Content script active on: ${window.location.href}`);

  const checkAndInit = () => {
    const isForm =
      document.querySelector('form') !== null ||
      document.querySelector('div[role="listitem"]') !== null ||
      document.querySelector('.Qr7Oae') !== null;

    if (isForm) {
      injectFloatingPill();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAndInit);
  } else {
    checkAndInit();
  }

  // Also re-check on DOM updates (Google Forms loads pages dynamically)
  const observer = new MutationObserver(() => {
    if (!document.getElementById('autoquill-floating-widget')) {
      checkAndInit();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
