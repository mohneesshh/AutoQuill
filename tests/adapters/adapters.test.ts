// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import {
  getAdapterForPage,
  GenericFormAdapter,
  GoogleFormsAdapter,
  TypeformAdapter,
  MicrosoftFormsAdapter,
} from '../../src/content/adapters/registry';

describe('Form Adapters & Detection', () => {
  const dummyDoc = {
    querySelector: () => null,
  } as unknown as Document;

  it('detects Google Forms by URL', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://docs.google.com/forms/d/e/1FAIpQLSc_xyz/viewform');
    expect(adapter).toBeInstanceOf(GoogleFormsAdapter);
    expect(adapter.id).toBe('google_forms');
    expect(adapter.name).toBe('Google Forms');
  });

  it('handles Tally Forms with the generic adapter', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://tally.so/r/mZOp12');
    expect(adapter).toBeInstanceOf(GenericFormAdapter);
  });

  it('detects Typeform by URL', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://myform.typeform.com/to/AbCdEf');
    expect(adapter).toBeInstanceOf(TypeformAdapter);
    expect(adapter.id).toBe('typeform');
    expect(adapter.name).toBe('Typeform');
  });

  it('detects Microsoft Forms by URL', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://forms.office.com/Pages/ResponsePage.aspx?id=xyz');
    expect(adapter).toBeInstanceOf(MicrosoftFormsAdapter);
    expect(adapter.id).toBe('ms_forms');
    expect(adapter.name).toBe('Microsoft Forms');
  });

  it('falls back to Generic HTML adapter for standard web pages', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://example.com/careers/apply');
    expect(adapter).toBeInstanceOf(GenericFormAdapter);
    expect(adapter.id).toBe('generic_html');
    expect(adapter.name).toBe('Standard Web Form');
  });

  it('GenericFormAdapter scans a real form correctly', () => {
    const root = document.createElement('form');
    root.innerHTML = '<label for="user_email">Email</label><input type="email" id="user_email" name="email" autocomplete="email" required>';
    document.body.appendChild(root);
    // happy-dom does no layout, so give every element a non-zero box
    HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 30, right: 100, bottom: 30 }) as DOMRect;

    const fields = new GenericFormAdapter().scan(root);

    expect(fields.length).toBe(1);
    expect(fields[0].type).toBe('email');
    expect(fields[0].required).toBe(true);
    expect(fields[0].structural.autocomplete).toBe('email');
    root.remove();
  });
});
