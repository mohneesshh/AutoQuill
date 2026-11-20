import { describe, it, expect, beforeAll } from 'vitest';
import { pathToFileURL } from 'url';
import { resolve } from 'path';
import * as pdfjsLib from 'pdfjs-dist';
import { extractTextFromPDF, itemsToLines, parseResumeText } from '../../src/resume/resumeExtractor';

/** [x, y, fontSize, text] — y grows upwards like real PDF coordinates */
type Run = [number, number, number, string];

/** Builds a minimal one-page PDF with Helvetica text runs and optional link annotations. */
function buildPdf(runs: Run[], links: { rect: [number, number, number, number]; url: string }[] = []): ArrayBuffer {
  const esc = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
  const stream = runs.map(([x, y, size, text]) => `BT /F1 ${size} Tf ${x} ${y} Td (${esc(text)}) Tj ET`).join('\n');
  const annotIds = links.map((_, i) => 6 + i);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R${
      annotIds.length ? ` /Annots [${annotIds.map((id) => `${id} 0 R`).join(' ')}]` : ''
    } >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...links.map(
      (l) => `<< /Type /Annot /Subtype /Link /Rect [${l.rect.join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${l.url}) >> >>`
    ),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf).buffer as ArrayBuffer;
}

beforeAll(() => {
  // In the extension the worker is a bundled asset URL; under Node point at the file directly
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
    resolve(__dirname, '../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
  ).href;
});

describe('Resume PDF extraction', () => {
  // A typical single-column resume, with fragments split the way Word/Docs exports them
  const resumePdf = () =>
    buildPdf(
      [
        [72, 740, 22, 'PRIYA'],
        [150, 740, 22, 'SHARMA'],
        [72, 716, 10, 'priya.sharma@gmail.com | +91 98765 43210 | Pune, Maharashtra | LinkedIn | GitHub'],
        [72, 680, 12, 'EDUCATION'],
        [72, 662, 10, 'Vishwakarma Institute of Technology, Pune'],
        [460, 662, 10, 'Aug 2021 - May 2025'],
        [72, 648, 10, 'B.Tech in Computer Engineering, CGPA: 8.7/10'],
        [72, 620, 12, 'EXPERIENCE'],
        [72, 602, 10, 'Software Intern, Acme Corp'],
        [460, 602, 10, 'Jun 2024 - Aug 2024'],
        [72, 588, 10, 'Built a dashboard used by 40 teams; wrote services in Grade C quality review.'],
        [72, 560, 12, 'TECHNICAL SKILLS'],
        [72, 542, 10, 'Languages: C, C++, Python, JavaScript'],
        [72, 528, 10, 'Frameworks: React, Node.js, Django'],
      ],
      [
        { rect: [380, 712, 420, 724], url: 'https://www.linkedin.com/in/priya-sharma-dev/' },
        { rect: [430, 712, 470, 724], url: 'https://github.com/priyasharma' },
      ]
    );

  it('reads a PDF into visual lines, including hyperlink-only URLs', async () => {
    const text = await extractTextFromPDF(resumePdf());
    const lines = text.split('\n');

    expect(lines[0]).toBe('PRIYA SHARMA');
    // Date in the right-hand column stays on the institute's line, as a separate cell
    expect(lines).toContain('Vishwakarma Institute of Technology, Pune | Aug 2021 - May 2025');
    expect(text).toContain('https://www.linkedin.com/in/priya-sharma-dev/');
    expect(text).toContain('https://github.com/priyasharma');
  });

  it('extracts profile fields from a real PDF end to end', async () => {
    const data = parseResumeText(await extractTextFromPDF(resumePdf()));

    expect(data.fullName).toBe('Priya Sharma');
    expect(data.email).toBe('priya.sharma@gmail.com');
    expect(data.phone).toBe('+91 98765 43210');
    expect(data.cityAndState).toBe('Pune, Maharashtra');
    expect(data.linkedin).toBe('https://www.linkedin.com/in/priya-sharma-dev/');
    expect(data.github).toBe('https://github.com/priyasharma');
    expect(data.school).toBe('Vishwakarma Institute of Technology, Pune');
    expect(data.major).toBe('B.Tech in Computer Engineering');
    expect(data.graduationYear).toBe('2025'); // not the 2024 internship
    expect(data.skills).toBe('C, C++, Python, JavaScript, React, Node.js, Django');
  });

  it('explains scanned/image-only PDFs instead of returning junk', async () => {
    await expect(extractTextFromPDF(buildPdf([]))).rejects.toThrow(/no selectable text/);
  });
});

describe('Resume text heuristics', () => {
  it('does not report "C" as a skill just because the letter appears in prose', () => {
    const data = parseResumeText('Rahul Verma\nrahul@x.com\nEXPERIENCE\nScored grade C in a course\nUsed Python daily');
    expect(data.skills).toBe('Python');
  });

  it('merges fragments on one row and orders rows top to bottom', () => {
    const lines = itemsToLines([
      { str: 'World', x: 140, y: 700, width: 40, height: 10 },
      { str: 'Second line', x: 72, y: 680, width: 60, height: 10 },
      { str: 'Hello', x: 72, y: 700.5, width: 30, height: 10 },
    ]);
    expect(lines).toEqual(['Hello | World', 'Second line']);
  });
});
