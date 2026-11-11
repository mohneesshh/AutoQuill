import { describe, it, expect } from 'vitest';
import {
  getAdapterForPage,
  GenericFormAdapter,
  GoogleFormsAdapter,
  TallyFormAdapter,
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

  it('detects Tally Forms by URL', () => {
    const adapter = getAdapterForPage(dummyDoc, 'https://tally.so/r/mZOp12');
    expect(adapter).toBeInstanceOf(TallyFormAdapter);
    expect(adapter.id).toBe('tally');
    expect(adapter.name).toBe('Tally Forms');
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

  it('GenericFormAdapter scans provided mock elements correctly', () => {
    const mockInput = {
      tagName: 'INPUT',
      type: 'email',
      id: 'user_email',
      name: 'email',
      hasAttribute: (attr: string) => attr === 'required',
      getAttribute: (attr: string) => (attr === 'autocomplete' ? 'email' : null),
      closest: () => null,
      parentElement: null,
      getBoundingClientRect: () => ({ width: 100, height: 30, right: 100, bottom: 30 }),
      nodeType: 1,
    } as unknown as HTMLElement;

    const mockRoot = {
      querySelectorAll: () => [mockInput],
    } as unknown as ParentNode;

    // Temporarily mock window.getComputedStyle
    (globalThis as any).window = {
      getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
      HTMLInputElement: function () { },
      HTMLTextAreaElement: function () { },
      HTMLSelectElement: function () { },
    };
    Object.setPrototypeOf(mockInput, (globalThis as any).window.HTMLInputElement.prototype);

    const adapter = new GenericFormAdapter();
    const fields = adapter.scan(mockRoot);

    expect(fields.length).toBe(1);
    expect(fields[0].type).toBe('email');
    expect(fields[0].required).toBe(true);
    expect(fields[0].structural.autocomplete).toBe('email');
  });
});
