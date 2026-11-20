// ============================================================
// AutoQuill — Content DOM: Visibility & Honeypot Detection
// ============================================================

/**
 * Check if a DOM element is truly visible to the user and not a hidden/honeypot field
 */
export function isElementVisible(el: HTMLElement): boolean {
  if (!el) return false;
  if (typeof HTMLElement !== 'undefined' && !(el instanceof HTMLElement)) {
    return false;
  }

  // 1. Hidden attribute or aria-hidden
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }

  // 2. Input type hidden
  if (typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement && el.type === 'hidden') {
    return false;
  }

  // Custom-styled radios/checkboxes hide the native input (opacity 0, 1px, off-screen)
  // and draw their own control — judge those by their visible label instead.
  if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
    const label = el.labels?.[0] ?? el.closest('label');
    if (label) return isElementVisible(label as HTMLElement);
  }

  // 3. Computed style display or visibility
  if (typeof window !== 'undefined' && window.getComputedStyle) {
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.opacity === '0'
    ) {
      return false;
    }
  }

  // 4. Zero dimensions (common honeypot trick: width: 0, height: 0, clip: rect(0,0,0,0))
  if (el.getBoundingClientRect) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return false;
    }

    // 5. Offscreen coordinates (common honeypot trick: left: -9999px)
    if (rect.right < 0 || rect.bottom < 0) {
      return false;
    }

    // 6. Check common honeypot names or tab-index
    const name = (el.getAttribute('name') || el.id || '').toLowerCase();
    if (name.includes('honeypot') || name.includes('bot-field') || name === 'website_hp') {
      return false;
    }
    if (el.tabIndex === -1 && rect.width <= 1 && rect.height <= 1) {
      return false;
    }
  }

  return true;
}
