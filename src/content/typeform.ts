// ============================================================
// AutoQuill — Content script for Typeform
// ============================================================
// Injected on https://*.typeform.com/*
// Typeform is a single-page app that mounts one question at a time.
// We use a MutationObserver to detect newly mounted question elements.

(() => {
  const TAG = '[AutoQuill·Typeform]';

  console.log(`${TAG} Content script loaded on: ${window.location.href}`);

  // Set up a MutationObserver to watch for question elements being mounted
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLElement) {
          // Typeform question containers typically have data-qa attributes
          // or specific class patterns. This will be refined in milestone 8.
          const questionEl =
            node.querySelector?.('[data-qa]') ??
            (node.hasAttribute?.('data-qa') ? node : null);

          if (questionEl) {
            console.log(`${TAG} New question element detected:`, questionEl);
            // Future: scan, match, and overlay this question
          }
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${TAG} MutationObserver active — watching for question elements.`);
})();
