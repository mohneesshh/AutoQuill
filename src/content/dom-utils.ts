// ============================================================
// AutoQuill — Content DOM Utilities
// ============================================================

/**
 * Robustly set the value of an input or textarea element,
 * bypassing React/Closure prototype setter interception
 * and triggering standard DOM events.
 */
export function setInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string
): boolean {
  try {
    el.focus();

    // Use native prototype descriptor to update value
    const prototype =
      el instanceof HTMLInputElement
        ? window.HTMLInputElement.prototype
        : window.HTMLTextAreaElement.prototype;

    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }

    // Dispatch full cycle of events
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));

    return true;
  } catch (err) {
    console.error('[AutoQuill] Failed to set input value:', err);
    return false;
  }
}

/**
 * Add a subtle, sleek highlight animation to visually confirm autofill
 */
export function highlightField(element: HTMLElement, success = true): void {
  const originalOutline = element.style.outline;
  const originalTransition = element.style.transition;

  element.style.transition = 'outline 0.3s ease, box-shadow 0.3s ease';
  element.style.outline = success
    ? '2px solid rgba(16, 185, 129, 0.7)'
    : '2px solid rgba(245, 158, 11, 0.7)';
  element.style.boxShadow = success
    ? '0 0 12px rgba(16, 185, 129, 0.25)'
    : '0 0 12px rgba(245, 158, 11, 0.25)';

  setTimeout(() => {
    element.style.outline = originalOutline;
    element.style.boxShadow = '';
    element.style.transition = originalTransition;
  }, 2500);
}

/**
 * Clean and strip asterisk, colons, and excessive whitespace from label
 */
export function cleanLabel(text: string): string {
  return text
    .replace(/[\*\:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
