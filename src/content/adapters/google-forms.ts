// ============================================================
// AutoQuill — Form Adapters: Google Forms Adapter
// ============================================================
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { cleanLabel } from '../dom-utils';
import { fillElement } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';
import { highlightField } from '../dom-utils';

export class GoogleFormsAdapter implements FormAdapter {
  id = 'google_forms';
  name = 'Google Forms';
  priority = 10;

  detect(_doc: Document, url: URL): boolean {
    return (
      url.hostname === 'docs.google.com' &&
      url.pathname.includes('/forms')
    );
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];

    // Google Forms wraps each question block in role="listitem" or .Qr7Oae
    const containers = Array.from(
      root.querySelectorAll<HTMLElement>('div[role="listitem"], div.Qr7Oae')
    );

    for (const container of containers) {
      // 1. Label Extraction
      const labelEl =
        container.querySelector<HTMLElement>('.M7eMe') ||
        container.querySelector<HTMLElement>('[role="heading"]') ||
        container.querySelector<HTMLElement>('.HoPgR') ||
        container.querySelector<HTMLElement>('.F9N8pd');

      let rawLabel = labelEl?.innerText?.trim() || '';
      if (!rawLabel) continue;

      const isRequired =
        rawLabel.includes('*') ||
        container.querySelector('.vNumgf') !== null ||
        container.querySelector('[aria-required="true"]') !== null;

      rawLabel = cleanLabel(rawLabel);

      // 2. Help text extraction
      const helpEl = container.querySelector<HTMLElement>('.g4EkAe, .cBGGId, .RjsPE');
      const helpText = helpEl?.innerText?.trim() || undefined;

      // 3. Short text input
      const textInput = container.querySelector<HTMLInputElement>(
        'input.whsOnd, input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="date"]'
      );
      if (textInput && !textInput.disabled && textInput.type !== 'hidden') {
        let type: FieldType = 'text';
        const inputType = textInput.type?.toLowerCase();

        if (inputType === 'email' || rawLabel.toLowerCase().includes('email')) {
          type = 'email';
        } else if (
          inputType === 'tel' ||
          rawLabel.toLowerCase().includes('phone') ||
          rawLabel.toLowerCase().includes('mobile') ||
          rawLabel.toLowerCase().includes('contact number')
        ) {
          type = 'phone';
        } else if (
          inputType === 'url' ||
          rawLabel.toLowerCase().includes('url') ||
          rawLabel.toLowerCase().includes('link') ||
          rawLabel.toLowerCase().includes('website') ||
          rawLabel.toLowerCase().includes('github') ||
          rawLabel.toLowerCase().includes('linkedin')
        ) {
          type = 'url';
        } else if (inputType === 'number') {
          type = 'number';
        } else if (inputType === 'date') {
          type = 'date';
        }

        const handle = registerElement(textInput);
        descriptors.push({
          handle,
          label: rawLabel,
          helpText,
          type,
          options: [],
          required: isRequired,
          structural: {
            inputType,
            name: textInput.name || undefined,
            autocomplete: textInput.getAttribute('autocomplete') || undefined,
          },
        });
        continue;
      }

      // 4. Long text / Paragraph textarea
      const textarea = container.querySelector<HTMLTextAreaElement>('textarea.KHxj8b, textarea');
      if (textarea && !textarea.disabled) {
        const handle = registerElement(textarea);
        descriptors.push({
          handle,
          label: rawLabel,
          helpText,
          type: 'long_text',
          options: [],
          required: isRequired,
          structural: {
            name: textarea.name || undefined,
          },
        });
        continue;
      }

      // 5. Radio choice group
      const radioGroup = container.querySelector<HTMLElement>('div[role="radiogroup"]');
      if (radioGroup) {
        const radioItems = Array.from(radioGroup.querySelectorAll<HTMLElement>('div[role="radio"]'));
        const options = radioItems
          .map((r) => r.getAttribute('data-value') || r.innerText?.trim() || '')
          .filter(Boolean);

        const handle = registerElement(radioGroup);
        descriptors.push({
          handle,
          label: rawLabel,
          helpText,
          type: 'choice',
          options,
          required: isRequired,
          structural: {
            inputType: 'radio',
          },
        });
        continue;
      }

      // 6. Checkbox choice group
      const checkboxGroup = container.querySelector<HTMLElement>('div[role="group"]');
      if (checkboxGroup) {
        const checkboxes = Array.from(
          checkboxGroup.querySelectorAll<HTMLElement>('div[role="checkbox"]')
        );
        if (checkboxes.length > 0) {
          const options = checkboxes
            .map((c) => c.getAttribute('data-value') || c.innerText?.trim() || '')
            .filter(Boolean);

          const handle = registerElement(checkboxGroup);
          descriptors.push({
            handle,
            label: rawLabel,
            helpText,
            type: 'choice',
            options,
            required: isRequired,
            structural: {
              inputType: 'checkbox',
            },
          });
          continue;
        }
      }

      // 7. Dropdown listbox
      const listbox = container.querySelector<HTMLElement>('div[role="listbox"], select');
      if (listbox) {
        const handle = registerElement(listbox);
        descriptors.push({
          handle,
          label: rawLabel,
          helpText,
          type: 'choice',
          options: [],
          required: isRequired,
          structural: {
            inputType: 'select',
          },
        });
        continue;
      }
    }

    return descriptors;
  }

  async fill(field: FieldDescriptor, value: string): Promise<boolean> {
    const el = getElementByHandle(field.handle);
    if (!el || !value) return false;

    // Handle Google Forms Dropdown (div[role="listbox"])
    if (el.getAttribute('role') === 'listbox') {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.click();

        await new Promise((r) => setTimeout(r, 200));

        const renderedOptions = Array.from(
          document.querySelectorAll<HTMLElement>('div[role="option"], div[jsname="wQNmvb"]')
        );

        const normVal = value.trim().toLowerCase();
        let matched: HTMLElement | null = null;

        for (const opt of renderedOptions) {
          const optText = (opt.getAttribute('data-value') || opt.innerText || '').trim().toLowerCase();
          if (optText === normVal || optText.includes(normVal) || normVal.includes(optText)) {
            matched = opt;
            break;
          }
        }

        if (matched) {
          matched.click();
          highlightField(el, true);
          return true;
        } else {
          document.body.click();
        }
      } catch (err) {
        console.warn('[AutoQuill] Error filling Google Forms dropdown:', err);
      }
      return false;
    }

    // Handle standard inputs, textareas, and radio/checkbox groups
    return fillElement(el, value);
  }

  observe(onChange: () => void): () => void {
    const observer = new MutationObserver(() => {
      onChange();
    });

    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }
}
