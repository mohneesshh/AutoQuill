// ============================================================
// AutoQuill — Matching Engine: Dynamic Templating
// ============================================================

export interface PageContext {
  company?: string;
  role?: string;
  formTitle?: string;
}

/**
 * Extract likely company name and job/event role from page title and DOM metadata
 */
export function extractPageContext(doc?: Document): PageContext {
  if (!doc) {
    return { company: 'your company', role: 'this role' };
  }

  let company = '';
  let role = '';

  // 1. Check OpenGraph / Meta tags
  const ogSiteName = doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content');
  const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute('content');
  const pageTitle = doc.title || '';

  if (ogSiteName && ogSiteName.length > 1 && ogSiteName.length < 50) {
    company = ogSiteName.trim();
  }

  // 2. Parse title patterns like "Role at Company" or "Company - Job Application"
  const titleToParse = ogTitle || pageTitle;
  if (titleToParse) {
    // Check "Job Title at Company" or "Job Title @ Company"
    const atMatch = titleToParse.match(/(.+?)\s+(?:at|@)\s+([^|\-–]+)/i);
    if (atMatch) {
      if (!role) role = atMatch[1].trim();
      if (!company) company = atMatch[2].trim();
    } else {
      // Check "Company - Role" or "Company | Role"
      const dashParts = titleToParse.split(/\s*[-–|:]\s*/);
      if (dashParts.length >= 2) {
        if (!company && dashParts[0].length < 40) company = dashParts[0].trim();
        if (!role && dashParts[1].length < 50) role = dashParts[1].trim();
      }
    }
  }

  // 3. Check prominent <h1> or form title
  const h1 = doc.querySelector('h1, div[role="heading"][aria-level="1"]');
  if (h1 && (!company || !role)) {
    const h1Text = h1.textContent?.trim() || '';
    if (h1Text && !role && h1Text.length < 60) {
      role = h1Text;
    }
  }

  // Clean company name of suffixes like "Jobs", "Careers", "Google Forms"
  if (company) {
    company = company
      .replace(/(?:Google Forms|Typeform|Careers|Job Application|Application Form)/gi, '')
      .trim();
  }

  return {
    company: company || 'your company',
    role: role || 'this position',
    formTitle: pageTitle,
  };
}

/**
 * Render an answer template string replacing placeholders like {company} and {role}
 */
export function renderTemplate(template: string, context: PageContext): string {
  if (!template) return '';

  return template
    .replace(/\{company\}/gi, context.company || 'your company')
    .replace(/\{role\}/gi, context.role || 'this position')
    .replace(/\{position\}/gi, context.role || 'this position');
}
