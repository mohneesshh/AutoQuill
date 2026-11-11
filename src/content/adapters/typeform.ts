// ============================================================
// AutoQuill — Form Adapters: Typeform Adapter
// ============================================================
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { isElementVisible } from '../dom/visibility';
import { cleanLabel } from '../dom-utils';
import { fillElement } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';

export class TypeformAdapter implements FormAdapter {
  id = 'typeform';
  name = 'Typeform';
  priority = 8;

  detect(doc: Document, url: URL): boolean {
    return (
      url.hostname.includes('typeform.com') ||
      doc.querySelector('[data-qa*="block-"], [data-qa*="question-"]') !== null
    );
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];

    // In Typeform, questions typically have [data-qa*="question-title"]
    // and input in [data-qa*="text-input"], [data-qa*="choice"], etc.
    const activeBlock =
      root.querySelector<HTMLElement>('[data-qa*="block-"]:not([aria-hidden="true"])') ||
      root.querySelector<HTMLElement>('[data-qa*="block-"]') ||
      root;

    const labelEl =
      activeBlock.querySelector<HTMLElement>('[data-qa*="question-title"]') ||
      activeBlock.querySelector<HTMLElement>('h1, h2, h3, [role="heading"]');

    const rawLabel = cleanLabel(labelEl?.innerText?.trim() || '');

    const input = activeBlock.querySelector<HTMLElement>(
      'input:not([type="hidden"]), textarea, [contenteditable="true"], div[role="radio"], div[role="checkbox"]'
    );

    if (input && isElementVisible(input)) {
      let type: FieldType = 'text';
      if (input instanceof HTMLTextAreaElement) type = 'long_text';
      else if (input instanceof HTMLInputElement) {
        const it = input.type.toLowerCase();
        if (it === 'email') type = 'email';
        else if (it === 'tel') type = 'phone';
        else if (it === 'url') type = 'url';
        else if (it === 'number') type = 'number';
      }

      const handle = registerElement(input);
      descriptors.push({
        handle,
        label: rawLabel || 'Question',
        type,
        options: [],
        required: true,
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

  observe(onChange: () => void): () => void {
    const observer = new MutationObserver(() => {
      onChange();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }
}
