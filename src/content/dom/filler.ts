// ============================================================
// AutoQuill — Content DOM: Universal Element Filler
// ============================================================
import { highlightField } from '../dom-utils';
import { findBestChoiceOption } from '../../engine/choiceMapper';
import { deepQuerySelectorAll, rootOf } from './deepQuery';

const CHOICE_SELECTOR =
  'input[type="radio"], input[type="checkbox"], [role="radio"], [role="checkbox"], [role="option"]';

const fire = (el: Element, type: string) =>
  el.dispatchEvent(new Event(type, { bubbles: true, composed: true }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Fill any kind of form control: text inputs, textareas, native selects, radio/checkbox
 * groups (native or ARIA), autocomplete comboboxes and contenteditable editors.
 */
export async function fillElement(element: HTMLElement, value: string): Promise<boolean> {
  if (!element || !value.trim()) return false;

  try {
    if (element instanceof HTMLInputElement && (element.type === 'radio' || element.type === 'checkbox')) {
      return fillChoices(choiceGroupOf(element), value);
    }

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const finalValue =
        element instanceof HTMLInputElement && element.type === 'date' ? toISODate(value) : value;
      element.focus();
      setNativeValue(element, finalValue);
      fire(element, 'input');
      fire(element, 'change');

      if (isAutocomplete(element)) {
        await pickFromListbox(element, value);
      }
      fire(element, 'blur');
      highlightField(element, true);
      return true;
    }

    if (element instanceof HTMLSelectElement) {
      const options = Array.from(element.options);
      const best = findBestChoiceOption(value, options.map((o) => o.text.trim()));
      const opt = best ? options.find((o) => o.text.trim() === best.option) : undefined;
      if (!opt) return false;
      element.focus();
      element.value = opt.value;
      fire(element, 'input');
      fire(element, 'change');
      highlightField(element, true);
      return true;
    }

    if (element.isContentEditable) {
      element.focus();
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (!document.execCommand('insertText', false, value)) element.innerText = value;
      fire(element, 'input');
      fire(element, 'change');
      highlightField(element, true);
      return true;
    }

    const role = element.getAttribute('role');

    // Custom dropdown (div role=combobox): open it, then pick the option
    if (role === 'combobox' || element.getAttribute('aria-haspopup') === 'listbox') {
      element.click();
      return pickFromListbox(element, value);
    }

    // A single ARIA option
    if (role === 'radio' || role === 'checkbox') {
      element.click();
      highlightField(element, true);
      return true;
    }

    // A container holding the options (radiogroup, fieldset, question block, …)
    const choices = Array.from(element.querySelectorAll<HTMLElement>(CHOICE_SELECTOR));
    if (choices.length > 0) return fillChoices(choices, value);
  } catch (err) {
    console.warn('[AutoQuill] Error filling element:', err);
  }
  return false;
}

/** Set value through the prototype setter so React/Vue/Angular notice the change */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

/** All radios/checkboxes in the same group as `input` (same name within the same form/root) */
function choiceGroupOf(input: HTMLInputElement): HTMLElement[] {
  if (!input.name) return [input];
  const scope: ParentNode = input.form ?? rootOf(input);
  return Array.from(
    scope.querySelectorAll<HTMLInputElement>(`input[type="${input.type}"][name="${CSS.escape(input.name)}"]`)
  );
}

/** Visible text describing one option element */
export function optionText(el: HTMLElement): string {
  const input = el instanceof HTMLInputElement ? el : null;
  return (
    input?.labels?.[0]?.innerText ||
    el.closest('label')?.innerText ||
    el.getAttribute('aria-label') ||
    el.getAttribute('data-value') ||
    el.innerText ||
    input?.value ||
    ''
  ).trim();
}

/**
 * Select the option(s) matching `value`. For checkbox groups, a comma/semicolon separated
 * value selects several options.
 */
function fillChoices(choices: HTMLElement[], value: string): boolean {
  const texts = choices.map(optionText);
  const isCheckbox = choices.some(
    (c) => (c as HTMLInputElement).type === 'checkbox' || c.getAttribute('role') === 'checkbox'
  );

  // Single checkbox ("I agree", "Willing to relocate?"): treat value as yes/no
  if (choices.length === 1 && isCheckbox) {
    const wantChecked = /^(yes|true|1|y|checked|agree)/i.test(value.trim()) || texts[0].toLowerCase() === value.trim().toLowerCase();
    return setChecked(choices[0], wantChecked);
  }

  const isWholeOption = texts.some((t) => t.toLowerCase() === value.trim().toLowerCase());
  const wanted = isCheckbox && !isWholeOption ? value.split(/[,;]\s*/).filter(Boolean) : [value];
  let any = false;
  for (const w of wanted) {
    const best = findBestChoiceOption(w, texts);
    if (!best) continue;
    const idx = texts.indexOf(best.option);
    if (idx >= 0 && setChecked(choices[idx], true)) any = true;
  }
  return any;
}

function setChecked(el: HTMLElement, checked: boolean): boolean {
  const current =
    el instanceof HTMLInputElement ? el.checked : el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true';
  if (current !== checked) {
    el.scrollIntoView({ block: 'nearest' });
    el.click();
    if (el instanceof HTMLInputElement && el.checked !== checked) {
      el.checked = checked;
      fire(el, 'change');
    }
  }
  highlightField((el instanceof HTMLInputElement && (el.labels?.[0] as HTMLElement)) || el, true);
  return true;
}

function isAutocomplete(el: HTMLElement): boolean {
  return (
    el.getAttribute('role') === 'combobox' ||
    el.getAttribute('aria-autocomplete') === 'list' ||
    el.getAttribute('aria-autocomplete') === 'both' ||
    el.hasAttribute('aria-controls') && el.getAttribute('aria-expanded') !== null
  );
}

/**
 * After typing into / opening a combobox, wait for its listbox to render (often portaled
 * to <body>) and click the best matching option.
 */
async function pickFromListbox(trigger: HTMLElement, value: string): Promise<boolean> {
  for (let attempt = 0; attempt < 8; attempt++) {
    await sleep(150);
    const controlsId = trigger.getAttribute('aria-controls') || trigger.getAttribute('aria-owns');
    const listbox = controlsId ? rootOf(trigger).getElementById(controlsId.split(/\s+/)[0]) : null;
    const options = deepQuerySelectorAll<HTMLElement>(listbox ?? document, '[role="option"]').filter(
      (o) => o.offsetParent !== null
    );
    if (options.length === 0) continue;

    const best = findBestChoiceOption(value, options.map((o) => o.innerText.trim()));
    const option = best && options.find((o) => o.innerText.trim() === best.option);
    if (!option) return false;
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    option.click();
    highlightField(trigger, true);
    return true;
  }
  return false;
}

/** Convert loose date strings ("12 March 2003", "03/12/2003") to yyyy-mm-dd for <input type=date> */
function toISODate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
