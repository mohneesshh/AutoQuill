import { describe, it, expect } from 'vitest';
import * as pdfjsLib from 'pdfjs-dist';

describe('pdfjs-dist check', () => {
  it('loads pdfjsLib and has getDocument', () => {
    expect(pdfjsLib.getDocument).toBeDefined();
  });
});
