// ============================================================
// AutoQuill — Form Adapters: Microsoft Forms Adapter
// ============================================================
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { isElementVisible } from '../dom/visibility';
import { cleanLabel } from '../dom-utils';
import { fillElement } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';

export class MicrosoftFormsAdapter implements FormAdapter {
  id = 'ms_forms';
  name = 'Microsoft Forms';
  priority = 8;

  detect(doc: Document, url: URL): boolean {
    return (
      url.hostname.includes('forms.office.com') ||
      url.hostname.includes('forms.microsoft.com') ||
      doc.querySelector('div[data-automation-id*="questionItem"]') !== null
    );
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];
    const questionItems = Array.from(
      root.querySelectorAll<HTMLElement>('div[data-automation-id*="questionItem"], div.office-form-question')
    );

    for (const item of questionItems) {
      if (!isElementVisible(item)) continue;

      const titleEl = item.querySelector<HTMLElement>(
        '[data-automation-id="questionTitle"], .office-form-question-title, [role="heading"]'
      );
      const rawLabel = cleanLabel(titleEl?.innerText?.trim() || '');
      if (!rawLabel) continue;

      const input = item.querySelector<HTMLElement>(
        'input:not([type="hidden"]), textarea, div[role="radio"], div[role="checkbox"], select'
      );
      if (!input || !isElementVisible(input)) continue;

      let type: FieldType = 'text';
      if (input instanceof HTMLTextAreaElement) type = 'long_text';
      else if (input instanceof HTMLInputElement) {
        const it = input.type.toLowerCase();
        if (it === 'email') type = 'email';
        else if (it === 'tel') type = 'phone';
        else if (it === 'number') type = 'number';
        else if (it === 'date') type = 'date';
      } else if (input.getAttribute('role') === 'radio' || input.getAttribute('role') === 'checkbox') {
        type = 'choice';
      }

      const handle = registerElement(input);
      descriptors.push({
        handle,
        label: rawLabel,
        type,
        options: [],
        required: item.innerText.includes('*') || input.getAttribute('aria-required') === 'true',
        structural: {
          autocomplete: input.getAttribute('autocomplete') || undefined,
          name: (input as HTMLInputElement).name || undefined,
          id: input.id || undefined,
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
