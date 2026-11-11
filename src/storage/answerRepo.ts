// ============================================================
// AutoQuill — Storage Layer: Answer Bank Repository
// ============================================================
import { AnswerEntry } from '../types';
import { getDB } from './db';

export const STARTER_ANSWERS: AnswerEntry[] = [
  {
    id: 'starter_why_company',
    title: 'Why do you want to join this company?',
    questionVariants: [
      'why do you want to join',
      'why are you interested in this position',
      'why do you want to work here',
      'what excites you about our company',
      'why this role',
      'why us',
      'what attracted you to this position',
    ],
    answer:
      "I am deeply inspired by {company}'s mission and product quality. In the {role} position, I look forward to applying my problem-solving skills, building resilient systems, and collaborating with your exceptional team to make a meaningful impact.",
    shortAnswer:
      "Inspired by {company}'s vision, I am excited to bring my technical skills to the {role} team.",
    tags: ['motivation', 'company', 'culture'],
    usageCount: 0,
  },
  {
    id: 'starter_about_me',
    title: 'Tell us about yourself / About me',
    questionVariants: [
      'tell us about yourself',
      'brief introduction',
      'short bio',
      'about you',
      'professional summary',
      'introduce yourself',
      'give us a quick summary of your background',
    ],
    answer:
      'I am an enthusiastic technologist and developer with hands-on experience building clean, accessible, and user-centric software. I love tackling complex technical challenges, writing clean code, and working closely with diverse teams.',
    shortAnswer:
      'Enthusiastic software engineer experienced in building fast, accessible web applications.',
    tags: ['bio', 'introduction', 'general'],
    usageCount: 0,
  },
  {
    id: 'starter_biggest_strength',
    title: 'What is your greatest strength?',
    questionVariants: [
      'what is your greatest strength',
      'what are your strengths',
      'key strengths',
      'what do you do best',
      'greatest professional strength',
    ],
    answer:
      'My greatest strength is my rapid adaptability and deep curiosity. When facing unfamiliar technologies or domain challenges, I quickly grasp the fundamentals, experiment methodically, and produce robust, well-tested solutions.',
    shortAnswer:
      'Rapid problem-solving, attention to detail, and quick adaptation to new tools.',
    tags: ['strengths', 'soft_skills'],
    usageCount: 0,
  },
  {
    id: 'starter_proud_project',
    title: 'A project you are proud of',
    questionVariants: [
      "tell us about a project you're proud of",
      'notable accomplishment',
      'favorite project',
      'highlight a project you built',
      'most significant achievement',
    ],
    answer:
      'I built a full-stack tool that automated complex manual workflows for hundreds of users. I spearheaded architecture, UI responsiveness, and automated test coverage, resulting in a 70% reduction in processing time.',
    shortAnswer:
      'Led development of an end-to-end automation tool that reduced workflow time by 70%.',
    tags: ['projects', 'accomplishment'],
    usageCount: 0,
  },
  {
    id: 'starter_notice_period',
    title: 'Notice Period / Availability',
    questionVariants: [
      'notice period',
      'when can you start',
      'availability to join',
      'earliest start date',
      'how soon can you start',
    ],
    answer: 'Available immediately.',
    shortAnswer: 'Immediate',
    tags: ['logistics', 'availability'],
    usageCount: 0,
  },
  {
    id: 'starter_work_auth',
    title: 'Work Authorization',
    questionVariants: [
      'are you authorized to work',
      'work authorization',
      'do you require visa sponsorship',
      'sponsorship required',
      'eligible to work',
    ],
    answer:
      'I am fully authorized to work without requiring visa sponsorship now or in the future.',
    shortAnswer: 'Authorized to work without sponsorship.',
    tags: ['logistics', 'legal'],
    usageCount: 0,
  },
];

/** Get all answers from the Answer Bank. Auto-seeds default answers if empty. */
export async function getAllAnswers(): Promise<AnswerEntry[]> {
  try {
    const db = await getDB();
    const answers = await db.getAll('answer_bank');
    if (answers && answers.length > 0) {
      return answers;
    }

    // Auto-seed starter answers
    const tx = db.transaction('answer_bank', 'readwrite');
    for (const item of STARTER_ANSWERS) {
      await tx.store.put(item);
    }
    await tx.done;
    return STARTER_ANSWERS;
  } catch (err) {
    console.warn('[AutoQuill] Error fetching answer bank:', err);
    return STARTER_ANSWERS;
  }
}

/** Get a single answer by ID */
export async function getAnswerById(id: string): Promise<AnswerEntry | null> {
  try {
    const db = await getDB();
    const item = await db.get('answer_bank', id);
    return item ?? null;
  } catch (err) {
    console.warn('[AutoQuill] Error getting answer by ID:', err);
    return null;
  }
}

/** Save (insert or update) an answer */
export async function saveAnswer(answer: AnswerEntry): Promise<void> {
  try {
    const db = await getDB();
    await db.put('answer_bank', answer);
  } catch (err) {
    console.warn('[AutoQuill] Error saving answer:', err);
  }
}

/** Delete an answer by ID */
export async function deleteAnswer(id: string): Promise<void> {
  try {
    const db = await getDB();
    await db.delete('answer_bank', id);
  } catch (err) {
    console.warn('[AutoQuill] Error deleting answer:', err);
  }
}

/** Record usage of an answer entry */
export async function recordAnswerUsage(id: string): Promise<void> {
  try {
    const db = await getDB();
    const answer = await db.get('answer_bank', id);
    if (answer) {
      answer.usageCount = (answer.usageCount || 0) + 1;
      answer.lastUsedAt = new Date().toISOString();
      await db.put('answer_bank', answer);
    }
  } catch (err) {
    console.warn('[AutoQuill] Error recording answer usage:', err);
  }
}

/** Add a question variant to an existing answer */
export async function addVariantToAnswer(id: string, newVariant: string): Promise<void> {
  try {
    const db = await getDB();
    const answer = await db.get('answer_bank', id);
    if (answer) {
      const clean = newVariant.trim().toLowerCase();
      if (!answer.questionVariants.some((v) => v.toLowerCase() === clean)) {
        answer.questionVariants.push(newVariant.trim());
        await db.put('answer_bank', answer);
      }
    }
  } catch (err) {
    console.warn('[AutoQuill] Error adding variant to answer:', err);
  }
}
