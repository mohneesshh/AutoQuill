// ============================================================
// AutoQuill — Matching Engine: Orchestrator (Stages 0–3)
// ============================================================
import {
  Profile,
  ProfileField,
  AnswerEntry,
  SiteMemory,
  FieldDescriptor,
  Suggestion,
  factToProfileField,
} from '../types';
import {
  matchField,
  expandSyntheticFields,
  buildTrieFromProfile,
  isSectionSkipped,
} from './matcher';
import { buildSynonymLookup } from './synonymDictionary';
import { matchStructuralHints } from './structural';
import { matchQuestionToAnswerBank } from './semantic';
import { renderTemplate, PageContext } from './templating';
import { findBestChoiceOption } from './choiceMapper';

const SENSITIVE_KEYS = new Set([
  'gender',
  'date_of_birth',
  'dob',
  'ssn',
  'aadhaar',
  'passport',
  'salary',
  'expected_salary',
  'ethnicity',
  'race',
  'disability',
  'veteran_status',
  'marital_status',
]);

/**
 * Run the full 4-stage matching cascade across a list of field descriptors.
 */
export function orchestrateMatching(
  descriptors: FieldDescriptor[],
  profile: Profile,
  answerBank: AnswerEntry[] = [],
  siteMemory: SiteMemory | null = null,
  context: PageContext = { company: 'your company', role: 'this role' }
): Suggestion[] {
  // Prepare profile fields with synthetic expansions (synchronizing facts if present)
  const baseFields =
    profile.facts && profile.facts.length > 0
      ? profile.facts.map(factToProfileField)
      : profile.fields || [];

  const expandedFields: ProfileField[] = expandSyntheticFields(baseFields);
  const trie = buildTrieFromProfile(expandedFields);
  const synonymLookup = buildSynonymLookup();

  const fieldKeyMap = new Map<string, ProfileField>();
  for (const f of expandedFields) {
    fieldKeyMap.set(f.key.toLowerCase(), f);
  }

  const suggestions: Suggestion[] = [];

  for (const desc of descriptors) {
    // 0. Check section context
    if (isSectionSkipped(desc.section)) {
      suggestions.push({
        fieldHandle: desc.handle,
        label: desc.label,
        suggestedValue: '',
        source: 'fact',
        matchedKey: '',
        confidence: 0,
        tier: 'skipped',
        explanation: 'Section skipped (belongs to referee/guardian/contact)',
      });
      continue;
    }

    const normLabel = desc.label.trim().toLowerCase();

    // Stage 0: Site memory lookup
    if (siteMemory && siteMemory.mappings) {
      const memoryEntry =
        siteMemory.mappings[normLabel] ||
        (desc.structural.name ? siteMemory.mappings[desc.structural.name.toLowerCase()] : undefined);

      if (memoryEntry) {
        if (memoryEntry.source === 'fact') {
          const factField = expandedFields.find(
            (f) => f.id === memoryEntry.id || f.key === memoryEntry.key
          );
          if (factField && factField.value.trim()) {
            let finalVal = factField.value;
            if (desc.type === 'choice' && desc.options.length > 0) {
              const matched = findBestChoiceOption(finalVal, desc.options);
              if (matched) finalVal = matched.option;
            }
            suggestions.push({
              fieldHandle: desc.handle,
              label: desc.label,
              suggestedValue: finalVal,
              source: 'site_memory',
              matchedKey: factField.key,
              matchedId: factField.id,
              confidence: 1.0,
              tier: 'high',
              sensitive: SENSITIVE_KEYS.has(factField.key.toLowerCase()) || factField.sensitive,
              explanation: 'Remembered choice from your previous confirmation on this site',
            });
            continue;
          }
        } else if (memoryEntry.source === 'answer') {
          const ans = answerBank.find((a) => a.id === memoryEntry.id);
          if (ans) {
            const rendered = renderTemplate(ans.answer, context);
            suggestions.push({
              fieldHandle: desc.handle,
              label: desc.label,
              suggestedValue: rendered,
              source: 'site_memory',
              matchedKey: ans.id,
              matchedId: ans.id,
              confidence: 1.0,
              tier: 'high',
              explanation: 'Remembered answer from your previous confirmation on this site',
            });
            continue;
          }
        }
      }
    }

    // Stage 1: Structural hints
    const structuralMatch = matchStructuralHints(desc);
    if (structuralMatch) {
      const matchedField = fieldKeyMap.get(structuralMatch.key.toLowerCase());
      if (matchedField && matchedField.value.trim()) {
        let finalVal = matchedField.value;
        if (desc.type === 'choice' && desc.options.length > 0) {
          const matched = findBestChoiceOption(finalVal, desc.options);
          if (matched) finalVal = matched.option;
        }

        const isSensitive =
          SENSITIVE_KEYS.has(matchedField.key.toLowerCase()) || matchedField.sensitive;

        suggestions.push({
          fieldHandle: desc.handle,
          label: desc.label,
          suggestedValue: finalVal,
          source: 'fact',
          matchedKey: matchedField.key,
          matchedId: matchedField.id,
          confidence: structuralMatch.confidence,
          tier: 'high',
          sensitive: isSensitive,
          explanation: `Matched structural attribute (${desc.structural.autocomplete || desc.structural.name || 'HTML type'})`,
        });
        continue;
      }
    }

    // Stage 2: Lexical matching against Profile Fields
    const domFieldStub = {
      domRef: null as any,
      rawLabel: desc.label,
      fieldType: desc.type,
      isRequired: desc.required,
      options: desc.options,
      sectionHeading: desc.section,
    };

    const lexicalResult = matchField(domFieldStub, expandedFields, trie, synonymLookup);

    if (
      (lexicalResult.tier === 'high' || lexicalResult.tier === 'low') &&
      lexicalResult.matchedProfileField &&
      lexicalResult.matchedProfileField.value.trim()
    ) {
      let finalVal = lexicalResult.matchedProfileField.value;
      if (desc.type === 'choice' && desc.options.length > 0) {
        const choiceMatch = findBestChoiceOption(finalVal, desc.options);
        if (choiceMatch) finalVal = choiceMatch.option;
      }

      const isSensitive =
        SENSITIVE_KEYS.has(lexicalResult.matchedProfileField.key.toLowerCase()) ||
        lexicalResult.matchedProfileField.sensitive;

      suggestions.push({
        fieldHandle: desc.handle,
        label: desc.label,
        suggestedValue: finalVal,
        source: 'fact',
        matchedKey: lexicalResult.matchedProfileField.key,
        matchedId: lexicalResult.matchedProfileField.id,
        confidence: lexicalResult.confidence,
        tier: lexicalResult.tier === 'high' ? 'high' : 'medium',
        sensitive: isSensitive,
        explanation: 'Lexical match with saved profile details',
      });
      continue;
    }

    if (lexicalResult.tier === 'ambiguous' && lexicalResult.ambiguousCandidates) {
      suggestions.push({
        fieldHandle: desc.handle,
        label: desc.label,
        suggestedValue: lexicalResult.ambiguousCandidates[0]?.value || '',
        source: 'fact',
        matchedKey: lexicalResult.ambiguousCandidates[0]?.key || '',
        matchedId: lexicalResult.ambiguousCandidates[0]?.id,
        confidence: lexicalResult.confidence,
        tier: 'ambiguous',
        ambiguousCandidates: lexicalResult.ambiguousCandidates.map((c) => ({
          id: c.id,
          label: c.displayLabel,
          value: c.value,
        })),
        explanation: 'Multiple potential matches found',
      });
      continue;
    }

    // Stage 3: Offline Semantic matching against Answer Bank
    // (Particularly effective for paragraph/long-text or narrative questions)
    if (answerBank.length > 0 && (desc.type === 'long_text' || desc.type === 'text')) {
      const fullQuery = `${desc.label} ${desc.helpText || ''} ${desc.placeholder || ''}`;
      const { bestAnswer, score } = matchQuestionToAnswerBank(fullQuery, answerBank);

      if (bestAnswer && score >= 0.45) {
        const rendered = renderTemplate(
          desc.constraints?.maxLength && desc.constraints.maxLength < 120 && bestAnswer.shortAnswer
            ? bestAnswer.shortAnswer
            : bestAnswer.answer,
          context
        );

        suggestions.push({
          fieldHandle: desc.handle,
          label: desc.label,
          suggestedValue: rendered,
          source: 'answer',
          matchedKey: bestAnswer.id,
          matchedId: bestAnswer.id,
          confidence: score,
          tier: score >= 0.65 ? 'high' : 'medium',
          explanation: `Answer Bank match: "${bestAnswer.title}"`,
        });
        continue;
      }
    }

    // No match
    suggestions.push({
      fieldHandle: desc.handle,
      label: desc.label,
      suggestedValue: '',
      source: 'fact',
      matchedKey: '',
      confidence: 0,
      tier: 'none',
      explanation: 'No matching saved info found',
    });
  }

  return suggestions;
}
