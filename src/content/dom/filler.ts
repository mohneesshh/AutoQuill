// ============================================================
// AutoQuill — Content DOM: Universal Element Filler
// ============================================================
import { highlightField } from '../dom-utils';

/**
 * Universal fill function supporting text, textarea, select,
 * radio, checkbox, and contenteditable elements.
 */
export async function fillElement(element: HTMLElement, value: string): Promise<boolean> {
  if (!element || !value) return false;

  try {
    // 1. Text or textarea input
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      if (element instanceof HTMLInputElement && (element.type === 'radio' || element.type === 'checkbox')) {
        return fillCheckboxOrRadio(element, value);
      }

      element.focus();
      const proto =
        element instanceof HTMLInputElement
          ? window.HTMLInputElement.prototype
          : window.HTMLTextAreaElement.prototype;

      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor?.set) {
        descriptor.set.call(element, value);
      } else {
        element.value = value;
      }

      element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));

      highlightField(element, true);
      return true;
    }

    // 2. Native <select> element
    if (element instanceof HTMLSelectElement) {
      element.focus();
      const lowerVal = value.trim().toLowerCase();
      let matchedIdx = -1;

      for (let i = 0; i < element.options.length; i++) {
        const opt = element.options[i];
        const optText = opt.text.trim().toLowerCase();
        const optVal = opt.value.trim().toLowerCase();

        if (optText === lowerVal || optVal === lowerVal) {
          matchedIdx = i;
          break;
        }
      }

      if (matchedIdx !== -1) {
        element.selectedIndex = matchedIdx;
        element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        highlightField(element, true);
        return true;
      }
      return false;
    }

    // 3. ARIA radio or checkbox or custom option container
    const role = element.getAttribute('role');
    if (role === 'radiogroup' || role === 'group') {
      const options = Array.from(
        element.querySelectorAll<HTMLElement>('div[role="radio"], div[role="checkbox"], input[type="radio"], input[type="checkbox"]')
      );
      const lowerVal = value.trim().toLowerCase();

      for (const opt of options) {
        const optText = (
          opt.getAttribute('data-value') ||
          opt.getAttribute('aria-label') ||
          opt.innerText ||
          (opt as HTMLInputElement).value ||
          ''
        )
          .trim()
          .toLowerCase();

        if (optText === lowerVal || optText.includes(lowerVal) || lowerVal.includes(optText)) {
          opt.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          opt.click();
          opt.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
          highlightField(opt, true);
          return true;
        }
      }
      return false;
    }

    // 4. Contenteditable
    if (element.isContentEditable || element.getAttribute('contenteditable') === 'true') {
      element.focus();
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(element);
      selection?.removeAllRanges();
      selection?.addRange(range);

      const success = document.execCommand('insertText', false, value);
      if (!success) {
        element.innerText = value;
      }

      element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      element.dispatchEvent(new Event('blur', { bubbles: true, composed: true }));

      highlightField(element, true);
      return true;
    }

    // 5. Fallback generic click (for custom radio/choice buttons)
    if (element.getAttribute('data-value') || role === 'radio' || role === 'checkbox') {
      element.click();
      highlightField(element, true);
      return true;
    }
  } catch (err) {
    console.warn('[AutoQuill] Error filling element:', err);
    return false;
  }

  return false;
}

function fillCheckboxOrRadio(el: HTMLInputElement, value: string): boolean {
  const normVal = value.trim().toLowerCase();
  const elVal = (el.value || '').trim().toLowerCase();

  const shouldCheck =
    normVal === 'true' ||
    normVal === 'yes' ||
    normVal === '1' ||
    elVal === normVal ||
    (elVal && normVal.includes(elVal));

  if (shouldCheck && !el.checked) {
    el.click();
    el.checked = true;
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    highlightField(el, true);
    return true;
  }
  return false;
}
