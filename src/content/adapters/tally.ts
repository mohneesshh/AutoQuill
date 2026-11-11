// ============================================================
// AutoQuill — Form Adapters: Tally Form Adapter
// ============================================================
import { FormAdapter, FieldDescriptor, FieldType } from '../../types';
import { isElementVisible } from '../dom/visibility';
import { resolveFieldLabel } from '../dom/labelResolver';
import { fillElement } from '../dom/filler';
import { registerElement, getElementByHandle } from '../dom/elementStore';

export class TallyFormAdapter implements FormAdapter {
  id = 'tally';
  name = 'Tally Forms';
  priority = 8;

  detect(doc: Document, url: URL): boolean {
    return (
      url.hostname.includes('tally.so') ||
      doc.querySelector('[data-tally-form], iframe[src*="tally.so"]') !== null
    );
  }

  scan(root: ParentNode = document): FieldDescriptor[] {
    const descriptors: FieldDescriptor[] = [];

    // Tally wraps inputs in field blocks or standard form controls
    const inputs = Array.from(
      root.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not([type="submit"]), textarea, select, div[role="radio"], div[role="checkbox"]'
      )
    );

    for (const el of inputs) {
      if (!isElementVisible(el)) continue;

      const labelInfo = resolveFieldLabel(el);
      if (!labelInfo.label) continue;

      let type: FieldType = 'text';
      if (el instanceof HTMLTextAreaElement) {
        type = 'long_text';
      } else if (el instanceof HTMLInputElement) {
        const t = el.type.toLowerCase();
        if (t === 'email' || labelInfo.label.toLowerCase().includes('email')) type = 'email';
        else if (t === 'tel' || labelInfo.label.toLowerCase().includes('phone')) type = 'phone';
        else if (t === 'number') type = 'number';
        else if (t === 'date') type = 'date';
        else if (t === 'url') type = 'url';
      } else if (el.getAttribute('role') === 'radio' || el.getAttribute('role') === 'checkbox') {
        type = 'choice';
      }

      const handle = registerElement(el);
      descriptors.push({
        handle,
        label: labelInfo.label,
        helpText: labelInfo.helpText,
        placeholder: labelInfo.placeholder,
        section: labelInfo.sectionHeading,
        type,
        options: [],
        required: el.getAttribute('aria-required') === 'true' || labelInfo.label.includes('*'),
        structural: {
          autocomplete: el.getAttribute('autocomplete') || undefined,
          name: (el as HTMLInputElement).name || undefined,
          id: el.id || undefined,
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
