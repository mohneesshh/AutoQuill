// ============================================================
// AutoQuill — Form Adapters: Generic HTML Adapter (Fallback)
// ============================================================
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { isElementVisible } from '../dom/visibility';
import { resolveFieldLabel } from '../dom/labelResolver';
import { fillElement } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';

export class GenericFormAdapter implements FormAdapter {
  id = 'generic_html';
  name = 'Standard Web Form';
  priority = 1;

  detect(_doc: Document, _url: URL): boolean {
    return true; // Always available as universal fallback
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];
    const processedRadioGroups = new Set<string>();

    const query = [
      'input:not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="hidden"]):not([type="password"]):not([type="image"])',
      'textarea',
      'select',
      '[contenteditable="true"]',
      'div[role="combobox"]',
      'div[role="radiogroup"]',
    ].join(', ');

    const elements = Array.from(root.querySelectorAll<HTMLElement>(query));

    for (const el of elements) {
      if (!isElementVisible(el)) continue;

      const isInput =
        (typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement) ||
        el.tagName === 'INPUT';
      const isTextarea =
        (typeof HTMLTextAreaElement !== 'undefined' && el instanceof HTMLTextAreaElement) ||
        el.tagName === 'TEXTAREA';
      const isSelect =
        (typeof HTMLSelectElement !== 'undefined' && el instanceof HTMLSelectElement) ||
        el.tagName === 'SELECT';

      // Handle radio groups
      if (isInput && (el as HTMLInputElement).type === 'radio') {
        const groupName = (el as HTMLInputElement).name;
        if (groupName && processedRadioGroups.has(groupName)) {
          continue; // Already processed as group
        }
        if (groupName) {
          processedRadioGroups.add(groupName);
          const allRadios = Array.from(
            root.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(groupName)}"]`)
          );
          const options = allRadios.map((r) => r.value || r.labels?.[0]?.innerText?.trim() || '').filter(Boolean);
          const labelInfo = resolveFieldLabel(allRadios[0]);

          const handle = registerElement(el);
          descriptors.push({
            handle,
            label: labelInfo.label || groupName,
            helpText: labelInfo.helpText,
            section: labelInfo.sectionHeading,
            type: 'choice',
            options,
            required: allRadios.some((r) => r.required),
            structural: {
              name: groupName,
              inputType: 'radio',
            },
          });
          continue;
        }
      }

      const labelInfo = resolveFieldLabel(el);
      if (!labelInfo.label && !el.getAttribute('name') && !el.id) continue;
      const displayLabel = labelInfo.label || (el.getAttribute('name') || el.id || 'Field');

      let type: FieldType = 'text';
      const options: string[] = [];

      if (isTextarea) {
        type = 'long_text';
      } else if (isSelect) {
        type = 'choice';
        const sel = el as HTMLSelectElement;
        if (sel.options) {
          for (let i = 0; i < sel.options.length; i++) {
            const optText = sel.options[i].text?.trim();
            if (optText) options.push(optText);
          }
        }
      } else if (isInput) {
        const inputType = ((el as HTMLInputElement).type || 'text').toLowerCase();
        if (inputType === 'email' || displayLabel.toLowerCase().includes('email')) {
          type = 'email';
        } else if (
          inputType === 'tel' ||
          displayLabel.toLowerCase().includes('phone') ||
          displayLabel.toLowerCase().includes('mobile')
        ) {
          type = 'phone';
        } else if (inputType === 'number') {
          type = 'number';
        } else if (inputType === 'date') {
          type = 'date';
        } else if (
          inputType === 'url' ||
          displayLabel.toLowerCase().includes('url') ||
          displayLabel.toLowerCase().includes('link') ||
          displayLabel.toLowerCase().includes('website')
        ) {
          type = 'url';
        } else if (inputType === 'checkbox') {
          type = 'choice';
          if ((el as HTMLInputElement).value) options.push((el as HTMLInputElement).value);
        }
      } else if (el.getAttribute('role') === 'radiogroup' || el.getAttribute('role') === 'combobox') {
        type = 'choice';
      }

      const handle = registerElement(el);
      const isReq =
        el.hasAttribute('required') ||
        el.getAttribute('aria-required') === 'true' ||
        displayLabel.includes('*');

      descriptors.push({
        handle,
        label: displayLabel,
        helpText: labelInfo.helpText,
        placeholder: labelInfo.placeholder,
        section: labelInfo.sectionHeading,
        type,
        options,
        required: isReq,
        constraints: {
          maxLength: (el as HTMLInputElement).maxLength > 0 ? (el as HTMLInputElement).maxLength : undefined,
          pattern: (el as HTMLInputElement).pattern || undefined,
        },
        structural: {
          autocomplete: el.getAttribute('autocomplete') || undefined,
          name: el.getAttribute('name') || undefined,
          id: el.id || undefined,
          inputType: isInput ? (el as HTMLInputElement).type : undefined,
        },
      });
    }

    return descriptors;
  }

  async fill(field: FieldDescriptor, value: string): Promise<boolean> {
    const el = getElementByHandle(field.handle);
    if (!el) return false;
    return fillElement(el, value);
  }
}
