// ============================================================
// AutoQuill — Form Adapters: Generic HTML Adapter (Fallback)
// ============================================================
// Handles any site: native inputs, radio/checkbox groups, ARIA widgets,
// comboboxes, contenteditable editors — including fields inside open shadow roots.
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { isElementVisible } from '../dom/visibility';
import { resolveFieldLabel, resolveGroupLabel } from '../dom/labelResolver';
import { fillElement, optionText } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';
import { deepQuerySelectorAll, rootOf } from '../dom/deepQuery';

const FIELD_SELECTOR = [
  'input:not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="hidden"]):not([type="password"]):not([type="image"]):not([type="file"]):not([type="search"])',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[role="combobox"]:not(input)',
  '[role="radiogroup"]',
  '[role="textbox"]',
].join(', ');

function inferTextType(input: HTMLInputElement, label: string): FieldType {
  const t = input.type.toLowerCase();
  const l = label.toLowerCase();
  if (t === 'email' || /e-?mail/.test(l)) return 'email';
  if (t === 'tel' || /phone|mobile|whatsapp/.test(l)) return 'phone';
  if (t === 'number') return 'number';
  if (t === 'date') return 'date';
  if (t === 'url' || /\burl\b|link|website|portfolio|linkedin|github/.test(l)) return 'url';
  return 'text';
}

export class GenericFormAdapter implements FormAdapter {
  id = 'generic_html';
  name = 'Standard Web Form';
  priority = 1;

  detect(): boolean {
    return true; // universal fallback
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];
    const seenGroups = new Set<string>();
    const elements = deepQuerySelectorAll<HTMLElement>(root, FIELD_SELECTOR);

    for (const el of elements) {
      if (el.closest('#autoquill-floating-launcher')) continue; // our own UI
      // A combobox wrapper around a real <input>: the input itself is the field
      if (el.getAttribute('role') === 'combobox' && el.querySelector('input')) continue;
      if (!isElementVisible(el)) continue;

      // ---- Native radio / checkbox groups ----
      if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
        const scope: ParentNode = el.form ?? rootOf(el);
        const groupKey = el.name ? `${el.type}:${el.name}` : '';
        if (groupKey && seenGroups.has(groupKey)) continue;
        if (groupKey) seenGroups.add(groupKey);

        const group = el.name
          ? Array.from(scope.querySelectorAll<HTMLInputElement>(`input[type="${el.type}"][name="${CSS.escape(el.name)}"]`))
          : [el];
        const isSingleCheckbox = el.type === 'checkbox' && group.length === 1;
        const labelInfo = isSingleCheckbox ? resolveFieldLabel(el) : resolveGroupLabel(group);

        descriptors.push({
          handle: registerElement(el),
          label: labelInfo.label || el.name || 'Choice',
          helpText: labelInfo.helpText,
          section: labelInfo.sectionHeading,
          type: 'choice',
          options: isSingleCheckbox ? ['Yes', 'No'] : group.map(optionText).filter(Boolean),
          required: group.some((r) => r.required),
          structural: { name: el.name || undefined, id: el.id || undefined, inputType: el.type },
        });
        continue;
      }

      // ---- ARIA radiogroup (custom widgets) ----
      if (el.getAttribute('role') === 'radiogroup') {
        const opts = Array.from(el.querySelectorAll<HTMLElement>('[role="radio"], input[type="radio"]'));
        const labelInfo = opts.length ? resolveGroupLabel(opts) : resolveFieldLabel(el);
        if (opts.length && el.querySelector('input[type="radio"][name]')) {
          // native radios inside: they'll be picked up as a named group instead
          continue;
        }
        descriptors.push({
          handle: registerElement(el),
          label: labelInfo.label || 'Choice',
          type: 'choice',
          options: opts.map(optionText).filter(Boolean),
          required: el.getAttribute('aria-required') === 'true',
          structural: { id: el.id || undefined },
        });
        continue;
      }

      const labelInfo = resolveFieldLabel(el);
      const name = el.getAttribute('name') || '';
      if (!labelInfo.label && !name && !el.id) continue;
      const label = labelInfo.label || name || el.id;

      let type: FieldType = 'text';
      const options: string[] = [];
      if (el instanceof HTMLTextAreaElement || el.isContentEditable || el.getAttribute('aria-multiline') === 'true') {
        type = 'long_text';
      } else if (el instanceof HTMLSelectElement) {
        type = 'choice';
        for (const o of Array.from(el.options)) {
          const text = o.text.trim();
          // skip "Select…" placeholders
          if (text && o.value !== '' && !/^(-+|select|choose|please select)/i.test(text)) options.push(text);
        }
      } else if (el instanceof HTMLInputElement) {
        type = inferTextType(el, label);
      } else if (el.getAttribute('role') === 'combobox') {
        type = 'choice';
      }

      const maxLength = (el as HTMLInputElement).maxLength;
      descriptors.push({
        handle: registerElement(el),
        label,
        helpText: labelInfo.helpText,
        placeholder: labelInfo.placeholder,
        section: labelInfo.sectionHeading,
        type,
        options,
        required:
          el.hasAttribute('required') || el.getAttribute('aria-required') === 'true' || /\*\s*$/.test(label),
        constraints: {
          maxLength: maxLength > 0 ? maxLength : undefined,
          pattern: (el as HTMLInputElement).pattern || undefined,
        },
        structural: {
          autocomplete: el.getAttribute('autocomplete') || undefined,
          name: name || undefined,
          id: el.id || undefined,
          inputType: el instanceof HTMLInputElement ? el.type : undefined,
        },
      });
    }

    return descriptors;
  }

  async fill(field: FieldDescriptor, value: string): Promise<boolean> {
    const el = getElementByHandle(field.handle);
    return el ? fillElement(el, value) : false;
  }
}
