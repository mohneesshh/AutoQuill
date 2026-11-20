// Offscreen document: hosts Chrome's on-device model for the service worker.
import { builtinAvailability, builtinPrompt } from '../ai/builtin';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen') return;

  if (msg.type === 'AVAILABILITY') {
    builtinAvailability().then((availability) => sendResponse({ availability }));
    return true;
  }

  if (msg.type === 'PROMPT') {
    builtinPrompt(msg.system, msg.user, msg.schema)
      .then((text) => sendResponse({ ok: true, text }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }
});
