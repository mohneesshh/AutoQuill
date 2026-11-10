// ============================================================
// AutoQuill — Offline Resume Parser & Heuristic Field Extractor
// ============================================================
// 100% deterministic, offline information extraction from resumes.
// Zero AI/LLM calls. Uses pattern recognition, dictionary scanning,
// and structural layout heuristics.

import * as pdfjsLib from 'pdfjs-dist';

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

// Top tech & professional skills dictionary for deterministic scanning
const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'React.js', 'Next.js', 'Vue', 'Vue.js',
  'Angular', 'Node.js', 'Express', 'Python', 'Java', 'C++', 'C', 'C#', 'Go', 'Rust',
  'HTML', 'HTML5', 'CSS', 'CSS3', 'Tailwind', 'Tailwind CSS', 'Bootstrap',
  'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite', 'Prisma',
  'Docker', 'Kubernetes', 'AWS', 'Google Cloud', 'GCP', 'Azure', 'Linux', 'Git', 'GitHub',
  'REST API', 'GraphQL', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow',
  'OpenCV', 'ROS', 'Robotics', 'Drone Technology', 'Embedded Systems', 'IoT', 'Arduino',
  'Figma', 'UI/UX', 'Jest', 'Vitest', 'Cypress', 'Data Structures', 'Algorithms'
];

/** Extract text from PDF buffer using pdfjs-dist with stream regex fallback */
export async function extractTextFromPDF(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useWorkerFetch: false,
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    let fullText = '';

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageStrings = textContent.items
        .map((item: any) => ('str' in item ? item.str : ''))
        .filter(Boolean);

      fullText += pageStrings.join(' ') + '\n';
    }

    if (fullText.trim().length > 20) {
      return fullText;
    }
  } catch (err) {
    console.warn('[AutoQuill] pdfjs-dist error, using raw fallback:', err);
  }

  return extractRawPDFText(arrayBuffer);
}

/** Fallback extractor for raw PDF bytes */
function extractRawPDFText(arrayBuffer: ArrayBuffer): string {
  const bytes = new Uint8Array(arrayBuffer);
  let raw = '';
  // Convert printable ASCII characters
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      raw += String.fromCharCode(b);
    } else if (b === 10 || b === 13) {
      raw += '\n';
    }
  }

  // Extract text within parenthesis inside Tj or TJ operators
  const matches = raw.match(/\(([^()]{2,100})\)\s*(?:Tj|'|")/g) || [];
  if (matches.length > 0) {
    return matches
      .map((m) => m.replace(/^\(/, '').replace(/\)\s*(?:Tj|'|")$/, ''))
      .join(' ');
  }

  return raw;
}

/**
 * Heuristically extract structured profile fields from raw resume text
 */
export function parseResumeText(rawText: string): ExtractedResumeData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const result: ExtractedResumeData = {
    rawText,
  };

  // 1. Email Extraction
  const emailMatch = rawText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,7}\b/);
  if (emailMatch) {
    result.email = emailMatch[0].toLowerCase();
  }

  // 2. Phone Extraction
  // Matches international format (+91 9876543210, +1 (555) 123-4567, etc.)
  const phoneMatch = rawText.match(/(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}\b/);
  if (phoneMatch) {
    const cleaned = phoneMatch[0].trim();
    if (cleaned.replace(/\D/g, '').length >= 10) {
      result.phone = cleaned;
    }
  }

  // 3. LinkedIn URL
  const linkedinMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9_\-\.]+)/i);
  if (linkedinMatch) {
    result.linkedin = linkedinMatch[0].startsWith('http')
      ? linkedinMatch[0]
      : `https://${linkedinMatch[0]}`;
  }

  // 4. GitHub URL
  const githubMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_\-]+)/i);
  if (githubMatch) {
    result.github = githubMatch[0].startsWith('http')
      ? githubMatch[0]
      : `https://${githubMatch[0]}`;
  }

  // 5. Portfolio / Website URL
  const urlMatches = rawText.match(/https?:\/\/[a-zA-Z0-9.\-_]+\.[a-zA-Z]{2,}(?:\/[^\s)]*)?/gi) || [];
  for (const url of urlMatches) {
    if (!url.includes('linkedin.com') && !url.includes('github.com')) {
      result.website = url;
      break;
    }
  }

  // 6. Candidate Name
  // Usually in the top 5 lines of the resume, 2 to 4 capitalized words, excluding labels
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const line = lines[i].replace(/[|•·\-,]/g, ' ').trim();
    if (
      line.length >= 3 &&
      line.length <= 40 &&
      !line.includes('@') &&
      !line.includes('http') &&
      !line.includes('linkedin') &&
      !line.includes('github') &&
      !/\d/.test(line) &&
      !/^(resume|curriculum|vitae|cv|page|profile|contact)/i.test(line)
    ) {
      // Check word count: 2 to 4 words
      const words = line.split(/\s+/);
      if (words.length >= 2 && words.length <= 4) {
        result.fullName = line;
        break;
      }
    }
  }

  // 7. College / University / Institute
  const instituteRegex = /\b(?:[A-Z][a-zA-Z&.\s]*(?:University|Institute of Technology|College of Engineering|Institute|College|Academy|IIT|NIT|BITS|IIIT|TIT)[a-zA-Z&.\s]*)\b/i;
  for (const line of lines) {
    const match = line.match(instituteRegex);
    if (match && match[0].length >= 8 && match[0].length <= 80) {
      result.school = match[0].trim();
      break;
    }
  }

  // 8. Degree & Branch / Specialization
  const degreeRegex = /\b(?:B\.?Tech|B\.?E\.?|B\.?Sc|BCA|M\.?Tech|M\.?E\.?|MCA|M\.?Sc|Bachelor of [A-Za-z ]+|Master of [A-Za-z ]+)\b/i;
  const branchRegex = /\b(?:Computer Science|Information Technology|Mechanical|Electrical|Electronics|Civil|Data Science|Artificial Intelligence|Robotics|CSE|ECE|IT)\b/i;

  let foundDegree = '';
  let foundBranch = '';

  for (const line of lines) {
    if (!foundDegree) {
      const dMatch = line.match(degreeRegex);
      if (dMatch) foundDegree = dMatch[0];
    }
    if (!foundBranch) {
      const bMatch = line.match(branchRegex);
      if (bMatch) foundBranch = bMatch[0];
    }
    if (foundDegree && foundBranch) break;
  }

  if (foundDegree && foundBranch) {
    result.major = `${foundDegree} in ${foundBranch}`;
  } else if (foundDegree || foundBranch) {
    result.major = foundDegree || foundBranch;
  }

  // 9. Graduation / Passing Year
  const yearMatch = rawText.match(/(?:20\d{2})\s*(?:-|–|to)\s*(20[1-3]\d)|\b(20[1-3]\d)\b/);
  if (yearMatch) {
    result.graduationYear = yearMatch[1] || yearMatch[2];
  }

  // 10. Location / City & State
  const locationHeaderMatch = rawText.match(/(?:Location|Address|Based in|Residence)[:\s]*([A-Za-z\s,]+)/i);
  if (locationHeaderMatch) {
    const loc = locationHeaderMatch[1].trim().split('\n')[0].replace(/[|•·]/g, '').trim();
    if (loc.length > 2 && loc.length < 50) {
      result.cityAndState = loc;
      result.location = loc;
    }
  } else {
    // Try matching pattern "City, State" e.g. "Bhopal, MP" or "San Francisco, CA"
    const cityStatePattern = /\b([A-Z][a-zA-Z\s]{2,20}),\s*([A-Z]{2,20}|[A-Za-z\s]{2,20})\b/;
    for (let i = 0; i < Math.min(lines.length, 12); i++) {
      const line = lines[i];
      const segments = line.split(/[|•·]/).map((s) => s.trim());
      for (const seg of segments) {
        if (!seg.includes('@') && !seg.includes('http') && !seg.includes('www.')) {
          const csMatch = seg.match(cityStatePattern);
          if (csMatch && csMatch[0].length < 35) {
            result.cityAndState = csMatch[0].trim();
            result.location = csMatch[0].trim();
            break;
          }
        }
      }
      if (result.cityAndState) break;
    }
  }

  // 11. Skills List
  const matchedSkills: string[] = [];
  const lowerText = rawText.toLowerCase();

  for (const skill of KNOWN_SKILLS) {
    const skillRegex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (skillRegex.test(lowerText)) {
      matchedSkills.push(skill);
    }
  }

  if (matchedSkills.length > 0) {
    result.skills = matchedSkills.slice(0, 15).join(', ');
  }

  return result;
}
