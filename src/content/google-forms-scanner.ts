// ============================================================
// AutoQuill — Google Forms DOM Scanner and Filler
// ============================================================
import { DOMField, FieldType } from '../types';
import { setInputValue, highlightField, cleanLabel } from './dom-utils';

/**
 * Scan all recognizable form question items in a Google Form
 */
export function scanGoogleFormFields(): DOMField[] {
  const fields: DOMField[] = [];

  // Google Forms wraps each question block in role="listitem" or .Qr7Oae
  const questionContainers = Array.from(
    document.querySelectorAll<HTMLElement>('div[role="listitem"], div.Qr7Oae')
  );

  for (const container of questionContainers) {
    // 1. Extract question label
    const labelEl =
      container.querySelector<HTMLElement>('span.M7eMe') ||
      container.querySelector<HTMLElement>('[role="heading"]') ||
      container.querySelector<HTMLElement>('.HoPgR') ||
      container.querySelector<HTMLElement>('.F9N8pd');

    let rawLabel = labelEl?.innerText?.trim() || '';

    // Check if required
    const isRequired =
      rawLabel.includes('*') ||
      container.querySelector('.vNumgf') !== null ||
      container.querySelector('[aria-required="true"]') !== null;

    rawLabel = cleanLabel(rawLabel);
    if (!rawLabel) continue;

    // 2. Identify the input control inside this question container
    // Short text input
    const textInput = container.querySelector<HTMLInputElement>(
      'input.whsOnd, input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]'
    );
    if (textInput && !textInput.disabled && textInput.type !== 'hidden') {
      let fieldType: FieldType = 'text';
      const typeAttr = textInput.type?.toLowerCase();
      if (typeAttr === 'email' || rawLabel.toLowerCase().includes('email')) {
        fieldType = 'email';
      } else if (
        typeAttr === 'tel' ||
        rawLabel.toLowerCase().includes('phone') ||
        rawLabel.toLowerCase().includes('mobile') ||
        rawLabel.toLowerCase().includes('contact number')
      ) {
        fieldType = 'phone';
      } else if (
        typeAttr === 'url' ||
        rawLabel.toLowerCase().includes('url') ||
        rawLabel.toLowerCase().includes('link') ||
        rawLabel.toLowerCase().includes('website') ||
        rawLabel.toLowerCase().includes('github') ||
        rawLabel.toLowerCase().includes('linkedin')
      ) {
        fieldType = 'url';
      } else if (typeAttr === 'number') {
        fieldType = 'number';
      }

      fields.push({
        domRef: textInput,
        rawLabel,
        fieldType,
        isRequired,
        options: [],
      });
      continue;
    }

    // Paragraph / Long text input
    const textarea = container.querySelector<HTMLTextAreaElement>(
      'textarea.KHxj8b, textarea'
    );
    if (textarea && !textarea.disabled) {
      fields.push({
        domRef: textarea,
        rawLabel,
        fieldType: 'long_text',
        isRequired,
        options: [],
      });
      continue;
    }

    // Dropdown listbox (Google Forms style)
    const listbox = container.querySelector<HTMLElement>(
      'div[role="listbox"], select'
    );
    if (listbox) {
      fields.push({
        domRef: listbox,
        rawLabel,
        fieldType: 'choice',
        isRequired,
        options: [],
      });
      continue;
    }

    // Radio choice options
    const radioGroup = container.querySelector<HTMLElement>('div[role="radiogroup"]');
    if (radioGroup) {
      const radioOptions = Array.from(
        radioGroup.querySelectorAll<HTMLElement>('div[role="radio"]')
      );
      const optionTexts = radioOptions
        .map((r) => r.getAttribute('data-value') || r.innerText?.trim() || '')
        .filter(Boolean);

      fields.push({
        domRef: radioGroup,
        rawLabel,
        fieldType: 'choice',
        isRequired,
        options: optionTexts,
      });
      continue;
    }
  }

  return fields;
}

/**
 * Fill a single Google Form DOMField with a value
 */
export async function fillGoogleFormField(
  domField: DOMField,
  value: string
): Promise<boolean> {
  if (!value || !domField.domRef) return false;

  const target = domField.domRef;

  // 1. Text or textarea input
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    const success = setInputValue(target, value);
    if (success) {
      highlightField(target, true);
      return true;
    }
    return false;
  }

  // 2. Google Forms Dropdown (div[role="listbox"])
  if (target.getAttribute('role') === 'listbox') {
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.click();

      // Wait briefly for dropdown menu popup
      await new Promise((resolve) => setTimeout(resolve, 200));

      // Find all options currently rendered
      const options = Array.from(
        document.querySelectorAll<HTMLElement>(
          'div[role="option"], div[jsname="wQNmvb"]'
        )
      );

      const normalizedVal = value.trim().toLowerCase();
      let matchedOption: HTMLElement | null = null;

      for (const opt of options) {
        const optText = (opt.getAttribute('data-value') || opt.innerText || '')
          .trim()
          .toLowerCase();
        if (
          optText === normalizedVal ||
          optText.includes(normalizedVal) ||
          normalizedVal.includes(optText)
        ) {
          matchedOption = opt;
          break;
        }
      }

      if (matchedOption) {
        matchedOption.click();
        highlightField(target, true);
        return true;
      } else {
        // Close dropdown if no match
        document.body.click();
      }
    } catch (err) {
      console.warn('[AutoQuill] Error interacting with dropdown:', err);
    }
    return false;
  }

  // 3. Radio choice group
  if (target.getAttribute('role') === 'radiogroup') {
    const radioItems = Array.from(
      target.querySelectorAll<HTMLElement>('div[role="radio"]')
    );
    const normalizedVal = value.trim().toLowerCase();

    for (const radio of radioItems) {
      const radioText = (
        radio.getAttribute('data-value') ||
        radio.innerText ||
        ''
      )
        .trim()
        .toLowerCase();

      if (
        radioText === normalizedVal ||
        radioText.includes(normalizedVal) ||
        normalizedVal.includes(radioText)
      ) {
        radio.click();
        highlightField(target, true);
        return true;
      }
    }
    return false;
  }

  return false;
}
