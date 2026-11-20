// ============================================================
// AutoQuill — Content DOM: Robust Label Resolver
// ============================================================
import { cleanLabel } from '../dom-utils';
import { rootOf } from './deepQuery';

export interface ResolvedLabelInfo {
  label: string;
  helpText?: string;
  sectionHeading?: string;
  placeholder?: string;
}

/**
 * Resolves the question label, help text, and section heading for any form element
 */
export function resolveFieldLabel(element: HTMLElement): ResolvedLabelInfo {
  let labelText = '';
  let helpText = '';
  let sectionHeading = '';
  const placeholder = (element as HTMLInputElement).placeholder?.trim() || undefined;
  const root = rootOf(element);

  // 1. Check <label for="id">
  if (element.id) {
    try {
      const labelFor = root.querySelector<HTMLElement>(`label[for="${CSS.escape(element.id)}"]`);
      if (labelFor && labelFor.innerText?.trim()) {
        labelText = labelFor.innerText.trim();
      }
    } catch {
      // Invalid selector fallback
    }
  }

  // 2. Check enclosing <label>
  if (!labelText) {
    const parentLabel = element.closest('label');
    if (parentLabel && parentLabel.innerText?.trim()) {
      // Clone label and remove element's own text if needed
      const clone = parentLabel.cloneNode(true) as HTMLElement;
      const inputs = clone.querySelectorAll('input, select, textarea');
      inputs.forEach((i) => i.remove());
      labelText = clone.innerText?.trim() || parentLabel.innerText.trim();
    }
  }

  // 3. Check aria-labelledby
  if (!labelText) {
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      const ids = labelledBy.split(/\s+/);
      const parts = ids
        .map((id) => (root.getElementById(id) as HTMLElement | null)?.innerText?.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        labelText = parts.join(' ');
      }
    }
  }

  // 4. Check aria-label
  if (!labelText) {
    const ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel?.trim()) {
      labelText = ariaLabel.trim();
    }
  }

  // 5. Check <legend> inside <fieldset>
  const fieldset = element.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector('legend');
    if (legend && legend.innerText?.trim()) {
      if (!labelText) {
        labelText = legend.innerText.trim();
      } else {
        sectionHeading = legend.innerText.trim();
      }
    }
  }

  // 6. Check nearest container text / heading
  if (!labelText) {
    const container =
      element.closest('.form-group, .field, .form-field, .question, div[role="listitem"], .input-container') ||
      element.parentElement;

    if (container) {
      const heading = container.querySelector(
        '[role="heading"], label, .label, .field-label, .question-title, h1, h2, h3, h4, strong'
      );
      if (heading && heading instanceof HTMLElement && heading.innerText?.trim()) {
        labelText = heading.innerText.trim();
      }
    }
  }

  // 7. Fallback to placeholder or title
  if (!labelText && placeholder) {
    labelText = placeholder;
  }
  if (!labelText) {
    const title = element.getAttribute('title');
    if (title?.trim()) labelText = title.trim();
  }

  // 8. Help text resolution (aria-describedby or .help-text)
  const describedBy = element.getAttribute('aria-describedby');
  if (describedBy) {
    const el = root.getElementById(describedBy.split(/\s+/)[0]) as HTMLElement | null;
    if (el?.innerText?.trim()) {
      helpText = el.innerText.trim();
    }
  }
  if (!helpText && element.parentElement) {
    const descEl = element.parentElement.querySelector(
      '.help-block, .form-text, .hint, .help-text, small, .description'
    );
    if (descEl && descEl instanceof HTMLElement && descEl.innerText?.trim()) {
      helpText = descEl.innerText.trim();
    }
  }

  // 9. Section heading resolution
  if (!sectionHeading) {
    let current: HTMLElement | null = element.parentElement;
    while (current && current !== document.body) {
      let prev: Element | null = current.previousElementSibling;
      while (prev) {
        if (/^H[1-6]$/i.test(prev.tagName) || prev.getAttribute('role') === 'heading') {
          const text = (prev as HTMLElement).innerText?.trim();
          if (text) {
            sectionHeading = text;
            break;
          }
        }
        prev = prev.previousElementSibling;
      }
      if (sectionHeading) break;
      current = current.parentElement;
    }
  }

  return {
    label: cleanLabel(labelText),
    helpText: helpText ? cleanLabel(helpText) : undefined,
    sectionHeading: sectionHeading ? cleanLabel(sectionHeading) : undefined,
    placeholder,
  };
}

/**
 * Question text for a group of radios/checkboxes. The per-option <label>s hold the
 * option text, so look for the group's legend / aria label / nearest heading instead.
 */
export function resolveGroupLabel(inputs: HTMLElement[]): ResolvedLabelInfo {
  const first = inputs[0];
  const root = rootOf(first);

  const group = first.closest<HTMLElement>('fieldset, [role="radiogroup"], [role="group"]');
  if (group) {
    const legend = group.querySelector<HTMLElement>(':scope > legend');
    const labelledBy = group.getAttribute('aria-labelledby');
    const text =
      legend?.innerText ||
      (labelledBy && (root.getElementById(labelledBy.split(/\s+/)[0]) as HTMLElement | null)?.innerText) ||
      group.getAttribute('aria-label');
    if (text?.trim()) return { label: cleanLabel(text) };
  }

  // Smallest ancestor that contains every option, then walk up looking for question text
  let container: HTMLElement | null = first.parentElement;
  while (container && !inputs.every((i) => container!.contains(i))) container = container.parentElement;

  const isOptionText = (el: HTMLElement) =>
    el.querySelector('input, select, textarea') !== null ||
    inputs.some((i) => el.contains(i) || (i as HTMLInputElement).labels?.[0] === el);

  for (let level = 0; container && level < 4; level++, container = container.parentElement) {
    const candidates = container.querySelectorAll<HTMLElement>(
      'legend, label, [role="heading"], h1, h2, h3, h4, h5, h6, p, span, div'
    );
    for (const c of Array.from(candidates)) {
      const text = c.innerText?.trim();
      if (text && text.length < 300 && !isOptionText(c)) {
        return { label: cleanLabel(text) };
      }
    }
  }
  return resolveFieldLabel(first);
}
