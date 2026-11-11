// ============================================================
// AutoQuill — Matching Engine: Offline Semantic Matching
// ============================================================
// 100% local, deterministic, offline semantic matching without
// any external AI models or network requests.
// Uses sublinear TF-IDF character + word n-grams, cosine similarity,
// and semantic intent cluster matching.

import { AnswerEntry } from '../types';
import { normalize } from './normalize';
import { tokenize } from './tokenize';

/** Predefined semantic intent patterns for common open-ended form questions */
const INTENT_CLUSTERS: Record<string, string[]> = {
  starter_why_company: [
    'why join',
    'why work',
    'why interested',
    'why are you interested',
    'why do you want to work',
    'what excites you',
    'what attracted you',
    'why our company',
    'why this role',
    'why this position',
    'why us',
    'reason for applying',
  ],
  starter_about_me: [
    'tell us about yourself',
    'about yourself',
    'about you',
    'brief introduction',
    'introduce yourself',
    'your background',
    'bio',
    'professional summary',
    'give us a quick summary',
    'who you are',
    'personal statement',
  ],
  starter_biggest_strength: [
    'greatest strength',
    'biggest strength',
    'key strength',
    'what are your strengths',
    'what do you do best',
    'strongest asset',
    'superpower',
  ],
  starter_proud_project: [
    'proud of',
    'project you are proud of',
    'notable project',
    'favorite project',
    'significant accomplishment',
    'notable achievement',
    'something you built',
    'highlight a project',
  ],
  starter_notice_period: [
    'notice period',
    'when can you start',
    'availability to join',
    'earliest start date',
    'how soon can you start',
    'available start date',
  ],
  starter_work_auth: [
    'authorized to work',
    'work authorization',
    'visa sponsorship',
    'eligible to work',
    'require sponsorship',
    'legally authorized',
  ],
};

/**
 * Extract word n-grams (1-gram and 2-gram) and character 3-grams
 */
export function extractNGrams(text: string): Map<string, number> {
  const norm = normalize(text);
  const words = tokenize(norm);
  const freq = new Map<string, number>();

  // Word 1-grams
  for (const w of words) {
    freq.set(`w1:${w}`, (freq.get(`w1:${w}`) || 0) + 1);
  }

  // Word 2-grams (bigrams)
  for (let i = 0; i < words.length - 1; i++) {
    const bi = `w2:${words[i]}_${words[i + 1]}`;
    freq.set(bi, (freq.get(bi) || 0) + 1.5); // Weight bigrams higher
  }

  // Character 3-grams (sub-word shingles)
  const compact = words.join(' ');
  for (let i = 0; i <= compact.length - 3; i++) {
    const shingle = `c3:${compact.slice(i, i + 3)}`;
    freq.set(shingle, (freq.get(shingle) || 0) + 0.5);
  }

  return freq;
}

/**
 * Compute cosine similarity between two n-gram frequency vectors
 */
export function cosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>
): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const [, val] of vecA) {
    // Sublinear term frequency scaling
    const w = 1 + Math.log(val);
    normA += w * w;
  }

  for (const [, val] of vecB) {
    const w = 1 + Math.log(val);
    normB += w * w;
  }

  if (normA === 0 || normB === 0) return 0;

  for (const [term, valA] of vecA) {
    const valB = vecB.get(term);
    if (valB !== undefined) {
      const wA = 1 + Math.log(valA);
      const wB = 1 + Math.log(valB);
      dotProduct += wA * wB;
    }
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Check semantic intent cluster overlap
 */
export function matchIntentCluster(query: string, answerId: string): number {
  const patterns = INTENT_CLUSTERS[answerId];
  if (!patterns) return 0;

  const normQuery = normalize(query);
  for (const p of patterns) {
    if (normQuery.includes(p)) {
      return 0.95;
    }
  }

  return 0;
}

/**
 * Match a raw question string against all Answer Bank entries
 */
export function matchQuestionToAnswerBank(
  questionText: string,
  answers: AnswerEntry[]
): { bestAnswer: AnswerEntry | null; score: number } {
  if (!questionText || answers.length === 0) {
    return { bestAnswer: null, score: 0 };
  }

  const queryVec = extractNGrams(questionText);
  let bestAnswer: AnswerEntry | null = null;
  let bestScore = 0;

  for (const ans of answers) {
    // 1. Direct intent cluster pattern match
    const intentScore = matchIntentCluster(questionText, ans.id);
    if (intentScore > bestScore) {
      bestScore = intentScore;
      bestAnswer = ans;
    }

    // 2. Vector similarity against title
    const titleVec = extractNGrams(ans.title);
    const titleSim = cosineSimilarity(queryVec, titleVec);
    if (titleSim > bestScore) {
      bestScore = titleSim;
      bestAnswer = ans;
    }

    // 3. Vector similarity against question variants
    if (ans.questionVariants) {
      for (const variant of ans.questionVariants) {
        const varVec = extractNGrams(variant);
        const sim = cosineSimilarity(queryVec, varVec);
        if (sim > bestScore) {
          bestScore = sim;
          bestAnswer = ans;
        }
      }
    }
  }

  return {
    bestAnswer,
    score: bestScore,
  };
}
