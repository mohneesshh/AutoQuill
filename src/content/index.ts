// ============================================================
// AutoQuill — Unified Content Script
// ============================================================
import { getAdapterForPage } from './adapters/registry';
import { openReviewPanel, closeReviewPanel, isReviewPanelOpen } from './ui/mountReviewPanel';
import { showInlineChip, hideInlineChip } from './ui/InlineChip';
import { orchestrateMatching } from '../engine/matchOrchestrator';
import { extractPageContext } from '../engine/templating';
import { computeFormFingerprint } from '../storage/siteMemoryRepo';
import { getSettings, isHostAllowed } from '../storage/settingsRepo';
import { AnswerEntry, Profile, SiteMemory } from '../types';
import { resolveFieldLabel } from './dom/labelResolver';

const TAG = '[AutoQuill·Content]';

interface FillContext {
  profile: Profile | null;
  answers: AnswerEntry[];
  siteMemory: SiteMemory | null;
  aiProvider: string | null;
}

/**
 * Answers and site memory live in the extension's IndexedDB, which a content script
 * can't reach (its IndexedDB belongs to the web page), so ask the background worker.
 */
function getFillContext(fingerprint?: string): Promise<FillContext> {
  return chrome.runtime.sendMessage({ type: 'GET_FILL_CONTEXT', fingerprint });
}

/**
 * Scan page and open the Review Panel with matched suggestions
 */
async function launchReviewFlow(): Promise<{ success: boolean; fieldCount: number }> {
  const adapter = getAdapterForPage(document, window.location.href);
  const descriptors = adapter.scan(document);

  console.log(`${TAG} Detected adapter: "${adapter.name}". Found ${descriptors.length} fields.`);

  if (descriptors.length === 0) {
    return { success: false, fieldCount: 0 };
  }

  const fingerprint = computeFormFingerprint(
    window.location.href,
    descriptors.map((d) => d.label)
  );
  const { profile, answers: answerBank, siteMemory, aiProvider } = await getFillContext(fingerprint);

  if (!profile) {
    console.warn(`${TAG} No active profile found to fill form.`);
    return { success: false, fieldCount: descriptors.length };
  }

  const pageContext = extractPageContext(document);

  // Run matching cascade (Stages 0–3)
  const suggestions = orchestrateMatching(
    descriptors,
    profile,
    answerBank,
    siteMemory,
    pageContext
  );

  // Mount Review Panel inside Shadow DOM
  openReviewPanel({
    suggestions,
    descriptors,
    adapter,
    formFingerprint: fingerprint,
    aiProvider,
    pageContext,
  });

  return { success: true, fieldCount: descriptors.length };
}

/**
 * Inject the floating launcher pill on pages where form elements exist
 */
function injectFloatingLauncher(): void {
  if (document.getElementById('autoquill-floating-launcher')) return;

  const pill = document.createElement('div');
  pill.id = 'autoquill-floating-launcher';
  pill.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 2147483640;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 5px;
    background: rgba(255, 253, 247, 0.95);
    border: 1px solid rgba(202, 163, 69, 0.45);
    box-shadow: 0 12px 30px rgba(67, 56, 31, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    backdrop-filter: blur(18px) saturate(1.25);
    border-radius: 9999px;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
    user-select: none;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  `;

  // Scoped hover styles (IDs + !important so host-page CSS can't override them)
  pill.innerHTML = `
    <style>
      #autoquill-floating-launcher:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(67, 56, 31, 0.24), inset 0 1px 0 rgba(255,255,255,.9) !important; }
      #autoquill-floating-launcher #aq-pill-action {
        display: flex !important; align-items: center; gap: 8px; padding: 6px 12px 6px 10px; border-radius: 9999px;
        cursor: pointer; color: #6b5214 !important; transition: background 150ms ease, color 150ms ease;
      }
      #autoquill-floating-launcher #aq-pill-action:hover { background: #f5e3ad !important; color: #4a3708 !important; }
      #autoquill-floating-launcher #aq-pill-action span { font-size: 13px !important; font-weight: 600 !important; color: inherit !important; -webkit-text-fill-color: currentColor !important; line-height: 1.2; }
      #autoquill-floating-launcher #aq-pill-close {
        display: flex !important; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 9999px;
        cursor: pointer; font-size: 13px; color: #8a8270 !important; transition: background 150ms ease, color 150ms ease;
      }
      #autoquill-floating-launcher #aq-pill-close:hover { background: rgba(168, 82, 73, 0.12) !important; color: #a85249 !important; }
    </style>
    <div id="aq-pill-action" title="Review & fill this form">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
      </svg>
      <span>AutoQuill Review &amp; Fill</span>
    </div>
    <div id="aq-pill-close" title="Dismiss">✕</div>
  `;

  document.body.appendChild(pill);

  const action = pill.querySelector('#aq-pill-action');
  action?.addEventListener('click', () => {
    launchReviewFlow();
  });

  const closeBtn = pill.querySelector('#aq-pill-close');
  closeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    pill.style.display = 'none';
  });
}

/**
 * Setup focus listeners for the Inline "Fill this field" Chip
 */
function setupInlineChipListeners(): void {
  document.addEventListener('focusin', async (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;

    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target.isContentEditable
    ) {
      if (target instanceof HTMLInputElement && (target.type === 'password' || target.type === 'hidden')) {
        return;
      }

      const settings = await getSettings();
      if (!settings.inlineChipEnabled) return;

      const { profile, answers } = await getFillContext();
      if (!profile) return;

      const labelInfo = resolveFieldLabel(target);
      if (!labelInfo.label) return;

      const descriptors = [
        {
          handle: 'inline_temp',
          label: labelInfo.label,
          type: target instanceof HTMLTextAreaElement ? ('long_text' as const) : ('text' as const),
          options: [],
          required: false,
          structural: {
            autocomplete: target.getAttribute('autocomplete') || undefined,
            name: (target as HTMLInputElement).name || undefined,
          },
        },
      ];

      const suggestions = orchestrateMatching(descriptors, profile, answers);

      if (suggestions[0] && suggestions[0].suggestedValue.trim()) {
        showInlineChip(target, suggestions[0].suggestedValue, labelInfo.label);
      }
    }
  });

  document.addEventListener('focusout', () => {
    // Delay hide slightly to allow click event on chip to fire
    setTimeout(() => {
      hideInlineChip();
    }, 250);
  });
}

// 1. Message listeners from Popup and Background Worker
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'SCAN_FORM') {
      const adapter = getAdapterForPage(document, window.location.href);
      const fields = adapter.scan(document);
      sendResponse({
        success: true,
        adapterId: adapter.id,
        adapterName: adapter.name,
        fieldCount: fields.length,
        fieldLabels: fields.map((f) => f.label),
      });
      return true;
    }

    if (message.type === 'AUTOFILL_FORM' || message.type === 'OPEN_REVIEW_PANEL') {
      launchReviewFlow().then((res) => {
        sendResponse(res);
      });
      return true;
    }

    if (message.type === 'CLOSE_REVIEW_PANEL') {
      closeReviewPanel();
      sendResponse({ success: true });
      return true;
    }
  });
}

// 2. Keyboard shortcut: Alt+Shift+F to open Review Panel, Esc to close
document.addEventListener('keydown', (e) => {
  if (e.altKey && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
    e.preventDefault();
    launchReviewFlow();
  } else if (e.key === 'Escape') {
    if (isReviewPanelOpen()) {
      closeReviewPanel();
    }
    hideInlineChip();
  }
});

// 3. Self-initialize on DOM ready
(async () => {
  const allowed = await isHostAllowed(window.location.hostname);
  if (!allowed) {
    console.log(`${TAG} AutoQuill disabled on this host by user settings.`);
    return;
  }

  const checkAndInit = () => {
    const isForm =
      // Now injected on every site: require 2+ fillable fields so lone search boxes don't trigger the pill
      document.querySelectorAll(
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="password"]), textarea, select'
      ).length >= 2 ||
      document.querySelector('div[role="listitem"]') !== null ||
      window.location.hostname.includes('docs.google.com') ||
      window.location.hostname.includes('typeform.com') ||
      window.location.hostname.includes('tally.so');

    if (isForm) {
      injectFloatingLauncher();
      setupInlineChipListeners();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAndInit);
  } else {
    checkAndInit();
  }

  const adapter = getAdapterForPage(document, window.location.href);
  if (adapter.observe) {
    adapter.observe(() => {
      checkAndInit();
    });
  } else {
    // SPAs (React etc.) render fields after document_idle — re-check until the pill appears
    const observer = new MutationObserver(() => {
      if (document.getElementById('autoquill-floating-launcher')) {
        observer.disconnect();
        return;
      }
      checkAndInit();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();

