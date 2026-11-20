// ============================================================
// AutoQuill — Form Adapters: Registry & Detection
// ============================================================
import { FormAdapter } from '../../types';
import { GenericFormAdapter } from './generic';
import { GoogleFormsAdapter } from './google-forms';
import { TypeformAdapter } from './typeform';
import { MicrosoftFormsAdapter } from './ms-forms';

const generic = new GenericFormAdapter();

// Highest priority first; the generic adapter is the universal fallback
// (it also covers Tally, Greenhouse, Lever, Ashby, Workday and plain HTML forms).
const adapters: FormAdapter[] = [
  new GoogleFormsAdapter(),
  new TypeformAdapter(),
  new MicrosoftFormsAdapter(),
].sort((a, b) => b.priority - a.priority);

export function getAdapterForPage(doc: Document = document, urlString?: string): FormAdapter {
  const url = new URL(urlString || window.location.href);
  for (const adapter of adapters) {
    try {
      if (adapter.detect(doc, url)) return adapter;
    } catch (err) {
      console.warn(`[AutoQuill] Adapter ${adapter.id} detect error:`, err);
    }
  }
  return generic;
}

export { GenericFormAdapter, GoogleFormsAdapter, TypeformAdapter, MicrosoftFormsAdapter };
