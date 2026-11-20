/// <reference types="vite/client" />
// ============================================================
// AutoQuill — Offline Resume Parser & Heuristic Field Extractor
// ============================================================
// Deterministic, offline extraction. The options page can optionally refine the
// result with AI (see src/ai/resume.ts) when the user has configured a provider.

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// pdf.js refuses to parse without a worker; the bundled worker ships as an extension asset.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedResumeData {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  cityAndState?: string;
  school?: string;
  major?: string;
  graduationYear?: string;
  linkedin?: string;
  github?: string;
  website?: string;
  skills?: string;
  rawText: string;
}

// Dictionary fallback when the resume has no recognisable Skills section
const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'React.js', 'Next.js', 'Vue', 'Vue.js',
  'Angular', 'Node.js', 'Express', 'Python', 'Java', 'C++', 'C#', 'Rust', 'Kotlin', 'Swift',
  'HTML', 'HTML5', 'CSS', 'CSS3', 'Tailwind', 'Tailwind CSS', 'Bootstrap',
  'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite', 'Prisma', 'Firebase',
  'Docker', 'Kubernetes', 'AWS', 'Google Cloud', 'GCP', 'Azure', 'Linux', 'Git', 'GitHub',
  'REST API', 'GraphQL', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow',
  'OpenCV', 'ROS', 'Robotics', 'Embedded Systems', 'IoT', 'Arduino', 'MATLAB',
  'Figma', 'UI/UX', 'Jest', 'Vitest', 'Cypress', 'Data Structures', 'Algorithms',
  'Pandas', 'NumPy', 'scikit-learn', 'Flask', 'Django', 'FastAPI', 'Spring Boot',
];
// Too ambiguous to find by plain word search ("C", "Go", "R"): only accepted as list items
const SHORT_SKILLS = ['C', 'Go', 'R'];

const SECTION_HEADERS = [
  'education', 'academic background', 'academics', 'qualifications',
  'experience', 'work experience', 'professional experience', 'employment', 'internships', 'internship',
  'projects', 'personal projects', 'academic projects',
  'skills', 'technical skills', 'key skills', 'core skills', 'skills & interests', 'skills and interests',
  'technologies', 'tech stack', 'tools', 'tools & technologies',
  'certifications', 'certificates', 'courses', 'relevant coursework', 'coursework',
  'achievements', 'awards', 'honors', 'honours', 'accomplishments',
  'summary', 'professional summary', 'objective', 'career objective', 'profile', 'about me', 'about',
  'publications', 'research', 'activities', 'extracurricular activities', 'extra-curricular activities',
  'positions of responsibility', 'leadership', 'volunteering', 'volunteer experience',
  'interests', 'hobbies', 'languages', 'contact', 'personal details', 'references', 'declaration',
  'links', // appended by extractTextFromPDF
];

type Section = { header: string; lines: string[] };

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Rebuild visual lines from pdf.js text items. pdf.js returns text fragments in content-stream
 * order, so a single "line" can be split into many items and two columns can interleave.
 */
export function itemsToLines(items: PositionedItem[]): string[] {
  const rows: { y: number; height: number; items: PositionedItem[] }[] = [];
  for (const item of items) {
    if (!item.str.trim()) continue;
    const tolerance = Math.max(2, item.height * 0.5);
    const row = rows.find((r) => Math.abs(r.y - item.y) <= tolerance);
    if (row) row.items.push(item);
    else rows.push({ y: item.y, height: item.height, items: [item] });
  }
  // PDF y grows upwards: sort top-to-bottom
  rows.sort((a, b) => b.y - a.y);

  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd = -Infinity;
    for (const it of row.items) {
      const gap = it.x - prevEnd;
      if (line) {
        // A wide gap means separate visual cells (e.g. "University ...      2021 – 2025")
        if (gap > Math.max(it.height, 6) * 2) line += ' | ';
        else if (gap > 1 && !line.endsWith(' ') && !it.str.startsWith(' ')) line += ' ';
      }
      line += it.str;
      prevEnd = it.x + it.width;
    }
    return line.replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
}

/** Extract text (one visual line per row) and hyperlink targets from a PDF. */
export async function extractTextFromPDF(arrayBuffer: ArrayBuffer): Promise<string> {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const pageTexts: string[] = [];
  const links = new Set<string>();

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PositionedItem[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      items.push({
        str: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        height: item.height || Math.abs(item.transform[3]) || 10,
      });
    }
    pageTexts.push(itemsToLines(items).join('\n'));

    // Resumes often show "LinkedIn" / "GitHub" as clickable words; the URL is only in the link
    const annotations = await page.getAnnotations();
    for (const a of annotations) {
      if (typeof a.url === 'string' && /^https?:|^mailto:|^tel:/i.test(a.url)) links.add(a.url);
    }
  }

  const text = pageTexts.join('\n').trim();
  if (text.length < 20) {
    throw new Error(
      'This PDF has no selectable text (it is probably a scanned image). Export your resume from Word/Google Docs as PDF and try again.'
    );
  }
  return links.size ? `${text}\n\nLinks:\n${[...links].join('\n')}` : text;
}

function isSectionHeader(line: string): string | null {
  const clean = line.replace(/[:|•·\-–—_]+$/g, '').replace(/^[^A-Za-z]+/, '').trim().toLowerCase();
  if (clean.length > 40) return null;
  return SECTION_HEADERS.includes(clean) ? clean : null;
}

function splitSections(lines: string[]): { header: Section; sections: Section[] } {
  const header: Section = { header: '', lines: [] };
  const sections: Section[] = [];
  let current = header;
  for (const line of lines) {
    const h = isSectionHeader(line);
    if (h) {
      current = { header: h, lines: [] };
      sections.push(current);
    } else {
      current.lines.push(line);
    }
  }
  return { header, sections };
}

function findSection(sections: Section[], pattern: RegExp): Section | undefined {
  return sections.find((s) => pattern.test(s.header));
}

function toTitleCase(s: string): string {
  return s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

function normaliseUrl(url: string): string {
  const trimmed = url.replace(/[).,;]+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const YEAR_RE = /\b(19[89]\d|20[0-4]\d)\b/g;

/**
 * Heuristically extract structured profile fields from resume text (one visual line per row).
 */
export function parseResumeText(rawText: string): ExtractedResumeData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const { header, sections } = splitSections(lines);
  const result: ExtractedResumeData = { rawText };

  // ---- Email ----
  const emailMatch = rawText.match(/(?:mailto:)?\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
  if (emailMatch) result.email = emailMatch[1].toLowerCase();

  // ---- Phone: first number with 10–13 digits that isn't a date/year range ----
  const phoneCandidates = rawText.match(/(?:tel:)?(?:\+\d{1,3}[\s.-]?)?\(?\d[\d\s().-]{8,16}\d/g) || [];
  for (const cand of phoneCandidates) {
    const digits = cand.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) continue;
    if (/\b(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}\b/.test(cand)) continue;
    result.phone = cand.replace(/^tel:/, '').trim();
    break;
  }

  // ---- Links ----
  const linkedin = rawText.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_\-%.]+\/?/i);
  if (linkedin) result.linkedin = normaliseUrl(linkedin[0]);

  const github = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_\-]+\/?/i);
  if (github) result.github = normaliseUrl(github[0]);

  const urls = rawText.match(/https?:\/\/[^\s|,]+/gi) || [];
  const site = urls.find((u) => !/linkedin\.com|github\.com|mailto:|tel:|leetcode|codeforces|codechef|hackerrank/i.test(u));
  if (site) result.website = normaliseUrl(site);

  // ---- Name: first header-area line that looks like 2–5 name words ----
  const nameArea = (header.lines.length ? header.lines : lines).slice(0, 6);
  for (const raw of nameArea) {
    // The name is sometimes on the same row as contact details: take the first cell
    const line = raw.split(/\s\|\s|[|•·]/)[0].trim();
    if (/@|https?:|www\.|\d/.test(line)) continue;
    if (/^(resume|curriculum vitae|cv|page\b)/i.test(line)) continue;
    const words = line.split(/\s+/);
    if (words.length < 2 || words.length > 5) continue;
    if (!words.every((w) => /^[\p{L}][\p{L}.'-]*$/u.test(w))) continue;
    result.fullName = line === line.toUpperCase() ? toTitleCase(line) : line;
    break;
  }

  // ---- Education: school, degree, graduation year ----
  const eduSection = findSection(sections, /education|academic|qualification/);
  const eduLines = eduSection?.lines ?? lines;
  const instituteRe =
    /(?:university|institute|college|academy|school of|iit\b|nit\b|iiit\b|bits\b|polytechnic|vidyalaya|vidyapeeth)/i;
  const schoolIdx = eduLines.findIndex((l) => instituteRe.test(l));
  if (schoolIdx >= 0) {
    // Keep only the cell with the institute name (drop dates, locations, grades in other cells)
    const cell = eduLines[schoolIdx].split(/\s\|\s|\s[–—-]\s|,\s(?=[A-Z][a-z]+(?:,|$))/).find((c) => instituteRe.test(c)) ?? '';
    const name = cell.replace(YEAR_RE, '').replace(/[\s,|–—-]+$/, '').trim();
    if (name.length >= 4 && name.length <= 100) result.school = name;
  }

  const degreeRe =
    /\b(B\.?\s?Tech|B\.?\s?E\b|B\.?\s?Sc|B\.?\s?S\b|B\.?\s?A\b|BBA|BCA|B\.?\s?Com|M\.?\s?Tech|M\.?\s?E\b|M\.?\s?Sc|M\.?\s?S\b|MBA|MCA|Ph\.?\s?D|Bachelor(?:'s)?(?: of [A-Za-z ]+)?|Master(?:'s)?(?: of [A-Za-z ]+)?|Diploma)\b\.?/i;
  const fieldRe =
    /\b(Computer Science(?: (?:and|&) Engineering)?|Information Technology|Electronics(?: (?:and|&) Communication)?(?: Engineering)?|Electrical(?: (?:and|&) Electronics)?(?: Engineering)?|Mechanical Engineering|Mechanical|Civil Engineering|Civil|Chemical Engineering|Data Science|Artificial Intelligence(?: (?:and|&) (?:Machine Learning|Data Science))?|Robotics|Mathematics|Physics|Biotechnology|Commerce|Economics|CSE|ECE|EEE|IT)\b/;
  const degreeWindow = schoolIdx >= 0 ? eduLines.slice(Math.max(0, schoolIdx - 2), schoolIdx + 4) : eduLines;
  let degree = '';
  let field = '';
  for (const l of degreeWindow) {
    const dm = !degree ? l.match(degreeRe) : null;
    if (dm) {
      degree = dm[0].trim();
      // "B.Tech in Computer Engineering, CGPA 8.7" → "Computer Engineering"
      const after = l.slice((dm.index ?? 0) + dm[0].length);
      const named = after.match(/^\s*(?:in|of|\(|-|–|:|,)?\s*((?:[A-Z][A-Za-z.]*|and|&)(?:\s+(?:[A-Z][A-Za-z.]*|and|&))*)/);
      const phrase = named?.[1].replace(/\s+(?:and|&)$/, '').trim();
      if (phrase && !/^(CGPA|GPA|SGPA|CPI|Percentage)$/i.test(phrase)) field = phrase;
    }
    if (!field) field = l.match(fieldRe)?.[0] ?? '';
  }
  if (degree && field && !degree.toLowerCase().includes(field.toLowerCase())) result.major = `${degree} in ${field}`;
  else if (degree || field) result.major = degree || field;

  // Graduation year = latest year mentioned around the most recent degree
  const yearWindow = schoolIdx >= 0 ? eduLines.slice(Math.max(0, schoolIdx - 1), schoolIdx + 4) : eduSection?.lines ?? [];
  const years = yearWindow.join(' ').match(YEAR_RE)?.map(Number) ?? [];
  if (years.length) result.graduationYear = String(Math.max(...years));

  // ---- Location: labelled, else a "City, State" cell in the header area ----
  const labelled = rawText.match(/^(?:location|address|based in|residence)\s*[:\-]\s*(.+)$/im);
  if (labelled && labelled[1].length < 60) {
    result.cityAndState = labelled[1].split(/\s\|\s/)[0].trim();
  } else {
    const cityState = /^([A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+){0,2}),\s*([A-Z][A-Za-z.]+(?: [A-Z][A-Za-z.]+){0,2}|[A-Z]{2})(?:,\s*[A-Z][A-Za-z]+)?$/;
    for (const line of (header.lines.length ? header.lines : lines).slice(0, 10)) {
      const cell = line.split(/\s\|\s|[|•·]/).map((c) => c.trim()).find((c) => cityState.test(c));
      if (cell) {
        result.cityAndState = cell;
        break;
      }
    }
  }
  result.location = result.cityAndState;

  // ---- Skills: prefer the Skills section text, else dictionary scan ----
  const skillSection = findSection(sections, /skill|technolog|tech stack|^tools/);
  if (skillSection && skillSection.lines.length) {
    const items = skillSection.lines
      .slice(0, 12)
      .map((l) => l.replace(/^[\p{L} &/]{2,30}:\s*/u, '')) // "Languages: C++, Python" → "C++, Python"
      .join(', ')
      .split(/\s*[,|•·;]\s*|\s\|\s/)
      .map((s) => s.replace(/^[-–•\s]+|[.\s]+$/g, ''))
      .filter((s) => s.length > 0 && s.length <= 40);
    const unique = [...new Set(items)];
    if (unique.length) result.skills = unique.slice(0, 30).join(', ');
  }
  if (!result.skills) {
    const found = KNOWN_SKILLS.filter((skill) => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(rawText);
    });
    for (const short of SHORT_SKILLS) {
      // Case-sensitive, and only as a list item: "C, C++" or "| Go |"
      if (new RegExp(`(^|[,|/•:]\\s*)${short}(\\s*[,|/•]|\\s*$)`, 'm').test(rawText)) found.push(short);
    }
    if (found.length) result.skills = found.slice(0, 20).join(', ');
  }

  return result;
}
