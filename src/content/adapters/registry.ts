// ============================================================
// AutoQuill — Form Adapters: Registry & Detection
// ============================================================
import { FormAdapter } from '../../types';
import { GenericFormAdapter } from './generic';
import { GoogleFormsAdapter } from './google-forms';
import { TallyFormAdapter } from './tally';
import { TypeformAdapter } from './typeform';
import { MicrosoftFormsAdapter } from './ms-forms';

const registeredAdapters: FormAdapter[] = [
  new GoogleFormsAdapter(),
  new TallyFormAdapter(),
  new TypeformAdapter(),
  new MicrosoftFormsAdapter(),
  new GenericFormAdapter(), // Always last as universal fallback
];

/**
 * Returns the highest priority adapter that matches the given document and URL
 */
export function getAdapterForPage(doc: Document = document, urlString?: string): FormAdapter {
  const currentUrl = new URL(urlString || window.location.href);

  // Sort adapters by priority descending
  const sorted = [...registeredAdapters].sort((a, b) => b.priority - a.priority);

  for (const adapter of sorted) {
    try {
      if (adapter.detect(doc, currentUrl)) {
        return adapter;
      }
    } catch (err) {
      console.warn(`[AutoQuill] Adapter ${adapter.id} detect error:`, err);
    }
  }

  return new GenericFormAdapter();
}

export {
  GenericFormAdapter,
  GoogleFormsAdapter,
  TallyFormAdapter,
  TypeformAdapter,
  MicrosoftFormsAdapter,
};

