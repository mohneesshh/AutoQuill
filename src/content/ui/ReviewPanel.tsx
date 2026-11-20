// ============================================================
// AutoQuill — In-Page Review Panel (Shadow DOM Component)
// ============================================================
import React, { useState } from 'react';
import { Suggestion, FieldDescriptor, FormAdapter } from '../../types';
import { PageContext } from '../../engine/templating';
import type { AIAnswer, AIQuestion } from '../../ai/answer';

const MAX_PAGE_TEXT = 4000;

export interface ReviewPanelProps {
  suggestions: Suggestion[];
  descriptors: FieldDescriptor[];
  adapter: FormAdapter;
  formFingerprint: string;
  aiProvider: string | null;
  pageContext: PageContext;
  onClose: () => void;
  onFillComplete?: (filledCount: number) => void;
}

export const ReviewPanel: React.FC<ReviewPanelProps> = ({
  suggestions: initialSuggestions,
  descriptors,
  adapter,
  formFingerprint,
  aiProvider,
  pageContext,
  onClose,
  onFillComplete,
}) => {
  // Map of fieldHandle -> boolean (whether selected for autofill)
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const s of initialSuggestions) {
      // By default:
      // High and Medium are checked IF they have a value and are NOT sensitive
      // Low, Ambiguous, Sensitive, and None start UNCHECKED
      if (
        (s.tier === 'high' || s.tier === 'medium') &&
        s.suggestedValue.trim() !== '' &&
        !s.sensitive
      ) {
        map[s.fieldHandle] = true;
      } else {
        map[s.fieldHandle] = false;
      }
    }
    return map;
  });

  // Map of fieldHandle -> edited value string
  const [valuesMap, setValuesMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of initialSuggestions) {
      map[s.fieldHandle] = s.suggestedValue;
    }
    return map;
  });

  const [isFilling, setIsFilling] = useState(false);
  // Fields whose current value was written by AI
  const [aiFilled, setAiFilled] = useState<Record<string, boolean>>({});
  // 'all' while the bulk request runs, or the handle of a single field being answered
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [fillReport, setFillReport] = useState<{ filled: number; total: number } | null>(null);

  const selectedCount = Object.values(selectedMap).filter(Boolean).length;

  const handleToggleSelect = (handle: string) => {
    setSelectedMap((prev) => ({ ...prev, [handle]: !prev[handle] }));
  };

  const handleSelectAll = (select: boolean) => {
    const next: Record<string, boolean> = {};
    for (const s of initialSuggestions) {
      if ((valuesMap[s.fieldHandle] ?? '').trim() !== '') {
        next[s.fieldHandle] = select;
      } else {
        next[s.fieldHandle] = false;
      }
    }
    setSelectedMap(next);
  };

  const handleValueChange = (handle: string, val: string) => {
    setValuesMap((prev) => ({ ...prev, [handle]: val }));
    setAiFilled((prev) => ({ ...prev, [handle]: false }));
    // If user typed a value into an unselected field, auto-check it
    if (val.trim() !== '' && !selectedMap[handle]) {
      setSelectedMap((prev) => ({ ...prev, [handle]: true }));
    }
  };

  /** Ask the background worker's AI to answer the given fields. */
  const askAI = async (handles: string[], busyKey: string) => {
    const questions: AIQuestion[] = descriptors
      .filter((d) => handles.includes(d.handle))
      .map((d) => ({
        id: d.handle,
        label: d.label,
        helpText: d.helpText,
        type: d.type,
        options: d.options.length ? d.options : undefined,
        maxLength: d.constraints?.maxLength,
      }));
    if (questions.length === 0) return;

    setAiBusy(busyKey);
    setAiError(null);
    try {
      const res: { ok: boolean; answers?: AIAnswer[]; error?: string } = await chrome.runtime.sendMessage({
        type: 'AI_ANSWER',
        questions,
        page: {
          url: window.location.href,
          title: document.title,
          company: pageContext.company,
          role: pageContext.role,
          text: (document.body?.innerText ?? '').slice(0, MAX_PAGE_TEXT),
        },
      });
      if (!res?.ok) throw new Error(res?.error || 'AI request failed.');

      const answered = (res.answers ?? []).filter((a) => a.answer.trim());
      const values = Object.fromEntries(answered.map((a) => [a.id, a.answer]));
      const flags = Object.fromEntries(answered.map((a) => [a.id, true]));
      setValuesMap((prev) => ({ ...prev, ...values }));
      setSelectedMap((prev) => ({ ...prev, ...flags }));
      setAiFilled((prev) => ({ ...prev, ...flags }));
      if (answered.length === 0) {
        setAiError('AI could not answer these from your profile. Add more detail to your profile or resume text.');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(null);
    }
  };

  const emptyHandles = initialSuggestions
    .filter((s) => !(valuesMap[s.fieldHandle] ?? '').trim())
    .map((s) => s.fieldHandle);

  const handleFillSelected = async () => {
    setIsFilling(true);
    let filledCount = 0;
    const confirmedMemory: Record<string, { source: 'fact' | 'answer'; id: string; key?: string }> = {};

    for (const s of initialSuggestions) {
      if (!selectedMap[s.fieldHandle]) continue;

      const desc = descriptors.find((d) => d.handle === s.fieldHandle);
      if (!desc) continue;

      const valueToFill = valuesMap[s.fieldHandle] || s.suggestedValue;
      if (!valueToFill.trim()) continue;

      try {
        const success = await adapter.fill(desc, valueToFill);
        if (success) {
          filledCount++;
          if (aiFilled[s.fieldHandle] || s.source === 'ai') continue; // nothing reusable to remember
          // Save in site memory for learning loop
          confirmedMemory[desc.label.toLowerCase()] = {
            source: s.source === 'answer' ? 'answer' : 'fact',
            id: s.matchedId || s.matchedKey || 'custom',
            key: s.matchedKey,
          };
        }
      } catch (err) {
        console.warn(`[AutoQuill] Error filling field ${desc.label}:`, err);
      }
    }

    // Persist learned choices in Site Memory
    if (Object.keys(confirmedMemory).length > 0) {
      // Site memory lives in the extension's IndexedDB, which only the background can reach
      await chrome.runtime.sendMessage({
        type: 'SAVE_SITE_MEMORY',
        fingerprint: formFingerprint,
        url: window.location.href,
        mappings: confirmedMemory,
      });
    }

    setIsFilling(false);
    setFillReport({ filled: filledCount, total: selectedCount });
    if (onFillComplete) {
      onFillComplete(filledCount);
    }
  };

  const getTierBadge = (s: Suggestion) => {
    if (aiFilled[s.fieldHandle] || s.source === 'ai') {
      return (
        <span style={{ ...styles.badge, background: 'rgba(236, 72, 153, 0.18)', color: '#f9a8d4', border: '1px solid rgba(236, 72, 153, 0.4)' }}>
          ✨ AI
        </span>
      );
    }
    if (s.sensitive) {
      return (
        <span style={{ ...styles.badge, background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
          ⚠ Sensitive
        </span>
      );
    }
    switch (s.tier) {
      case 'high':
        return (
          <span style={{ ...styles.badge, background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
            ✓ High ({Math.round(s.confidence * 100)}%)
          </span>
        );
      case 'medium':
        return (
          <span style={{ ...styles.badge, background: 'rgba(59, 130, 246, 0.2)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.4)' }}>
            ~ Medium ({Math.round(s.confidence * 100)}%)
          </span>
        );
      case 'ambiguous':
        return (
          <span style={{ ...styles.badge, background: 'rgba(168, 85, 247, 0.2)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.4)' }}>
            ? Ambiguous
          </span>
        );
      default:
        return (
          <span style={{ ...styles.badge, background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' }}>
            No match
          </span>
        );
    }
  };

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.brandRow}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            <path d="m15 5 4 4" />
          </svg>
          <span style={styles.title}>AutoQuill Review & Fill</span>
          <span style={styles.countPill}>{initialSuggestions.length} fields</span>
        </div>
        <button style={styles.closeBtn} onClick={onClose} title="Close Panel">
          ✕
        </button>
      </div>

      {/* Info Notice */}
      <div style={styles.noticeBox}>
        <span>Review before filling. Values go into the form only when you approve them. AutoQuill <b>never</b> submits.</span>
      </div>

      {/* AI bar */}
      <div style={styles.aiBar}>
        {aiProvider ? (
          <>
            <button
              style={{ ...styles.aiBtn, opacity: aiBusy || emptyHandles.length === 0 ? 0.6 : 1 }}
              disabled={!!aiBusy || emptyHandles.length === 0}
              onClick={() => askAI(emptyHandles, 'all')}
              title="Draft answers for fields that are still empty, using your profile, resume and saved answers"
            >
              {aiBusy === 'all'
                ? 'Thinking…'
                : `✨ Answer ${emptyHandles.length} empty field${emptyHandles.length === 1 ? '' : 's'} with AI`}
            </button>
            <span style={styles.aiProviderText}>{aiProvider}</span>
          </>
        ) : (
          <span style={styles.aiProviderText}>
            ✨ AI answers are off.{' '}
            <button style={styles.linkBtn} onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}>
              Add an API key
            </button>
          </span>
        )}
      </div>
      {aiError && <div style={styles.aiError}>{aiError}</div>}

      {/* Report Toast if finished */}
      {fillReport && (
        <div style={styles.successReport}>
          <span style={{ fontWeight: 600 }}>✓ Success:</span> Filled {fillReport.filled} of {fillReport.total} selected fields into the page!
        </div>
      )}

      {/* Field List */}
      <div style={styles.list}>
        {initialSuggestions.map((s) => {
          const isChecked = !!selectedMap[s.fieldHandle];
          const currentVal = valuesMap[s.fieldHandle] ?? s.suggestedValue;
          const desc = descriptors.find((d) => d.handle === s.fieldHandle);

          return (
            <div
              key={s.fieldHandle}
              style={{
                ...styles.card,
                borderColor: isChecked ? 'rgba(99, 102, 241, 0.4)' : 'rgba(255, 255, 255, 0.08)',
                background: isChecked ? 'rgba(15, 23, 42, 0.9)' : 'rgba(15, 23, 42, 0.5)',
              }}
            >
              <div style={styles.cardHeader}>
                <label style={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleSelect(s.fieldHandle)}
                    style={styles.checkbox}
                  />
                  <span style={styles.fieldLabel}>
                    {s.label}
                    {desc?.required && <span style={{ color: '#ef4444', marginLeft: 3 }}>*</span>}
                  </span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {getTierBadge(s)}
                  {aiProvider && (
                    <button
                      style={styles.aiMiniBtn}
                      disabled={!!aiBusy}
                      onClick={() => askAI([s.fieldHandle], s.fieldHandle)}
                      title={currentVal.trim() ? 'Rewrite this answer with AI' : 'Answer this with AI'}
                    >
                      {aiBusy === s.fieldHandle ? '…' : '✨'}
                    </button>
                  )}
                </div>
              </div>

              {/* Value Input */}
              <div style={styles.inputWrapper}>
                {desc?.type === 'long_text' ? (
                  <textarea
                    rows={aiFilled[s.fieldHandle] ? 5 : 2}
                    value={currentVal}
                    placeholder="Enter answer..."
                    onChange={(e) => handleValueChange(s.fieldHandle, e.target.value)}
                    style={styles.textarea}
                  />
                ) : (
                  <input
                    type="text"
                    value={currentVal}
                    placeholder="Enter value..."
                    onChange={(e) => handleValueChange(s.fieldHandle, e.target.value)}
                    style={styles.input}
                  />
                )}
              </div>

              {s.explanation && (
                <div style={styles.explanationText}>
                  {s.explanation}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Action Footer */}
      <div style={styles.footer}>
        <div style={styles.toggleRow}>
          <button style={styles.subtleBtn} onClick={() => handleSelectAll(true)}>
            Select All
          </button>
          <span style={{ color: '#475569' }}>|</span>
          <button style={styles.subtleBtn} onClick={() => handleSelectAll(false)}>
            Clear
          </button>
        </div>

        <button
          style={{
            ...styles.fillBtn,
            opacity: selectedCount === 0 || isFilling ? 0.6 : 1,
            cursor: selectedCount === 0 || isFilling ? 'not-allowed' : 'pointer',
          }}
          disabled={selectedCount === 0 || isFilling}
          onClick={handleFillSelected}
        >
          {isFilling ? 'Filling...' : `Fill Selected (${selectedCount})`}
        </button>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    color: '#f8fafc',
    background: '#090d16',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
    background: 'rgba(15, 23, 42, 0.8)',
  },
  brandRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  title: {
    fontSize: '15px',
    fontWeight: 700,
    background: 'linear-gradient(to right, #ffffff, #c7d2fe)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  countPill: {
    fontSize: '11px',
    padding: '2px 8px',
    borderRadius: '12px',
    background: 'rgba(99, 102, 241, 0.25)',
    color: '#a5b4fc',
    fontWeight: 600,
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    color: '#94a3b8',
    fontSize: '16px',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '4px',
    lineHeight: 1,
  },
  noticeBox: {
    margin: '12px 16px 4px 16px',
    padding: '8px 12px',
    borderRadius: '8px',
    fontSize: '12px',
    background: 'rgba(99, 102, 241, 0.12)',
    border: '1px solid rgba(99, 102, 241, 0.25)',
    color: '#c7d2fe',
    lineHeight: 1.4,
  },
  successReport: {
    margin: '8px 16px 0 16px',
    padding: '10px 12px',
    borderRadius: '8px',
    fontSize: '12px',
    background: 'rgba(16, 185, 129, 0.15)',
    border: '1px solid rgba(16, 185, 129, 0.4)',
    color: '#6ee7b7',
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  card: {
    borderRadius: '10px',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    padding: '12px',
    transition: 'all 0.15s ease',
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '8px',
    gap: '8px',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    cursor: 'pointer',
    flex: 1,
  },
  checkbox: {
    accentColor: '#6366f1',
    cursor: 'pointer',
    width: '15px',
    height: '15px',
  },
  fieldLabel: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#e2e8f0',
  },
  badge: {
    fontSize: '11px',
    fontWeight: 500,
    padding: '2px 8px',
    borderRadius: '12px',
    whiteSpace: 'nowrap',
  },
  inputWrapper: {
    marginTop: '6px',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 10px',
    borderRadius: '6px',
    background: 'rgba(30, 41, 59, 0.8)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#ffffff',
    fontSize: '13px',
    outline: 'none',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 10px',
    borderRadius: '6px',
    background: 'rgba(30, 41, 59, 0.8)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    color: '#ffffff',
    fontSize: '12px',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
  },
  aiBar: {
    margin: '8px 16px 0 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
  },
  aiBtn: {
    background: 'linear-gradient(135deg, #db2777 0%, #9333ea 100%)',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '7px 12px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  aiMiniBtn: {
    background: 'rgba(147, 51, 234, 0.2)',
    border: '1px solid rgba(147, 51, 234, 0.4)',
    borderRadius: '6px',
    color: '#f0abfc',
    fontSize: '12px',
    cursor: 'pointer',
    padding: '1px 6px',
    lineHeight: 1.4,
  },
  aiProviderText: {
    fontSize: '11px',
    color: '#94a3b8',
  },
  linkBtn: {
    background: 'transparent',
    border: 'none',
    color: '#a5b4fc',
    fontSize: '11px',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: 0,
  },
  aiError: {
    margin: '6px 16px 0 16px',
    padding: '8px 10px',
    borderRadius: '8px',
    fontSize: '12px',
    background: 'rgba(239, 68, 68, 0.12)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    color: '#fca5a5',
  },
  explanationText: {
    fontSize: '11px',
    color: '#94a3b8',
    marginTop: '5px',
    fontStyle: 'italic',
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 20px',
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    background: 'rgba(15, 23, 42, 0.95)',
  },
  toggleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  subtleBtn: {
    background: 'transparent',
    border: 'none',
    color: '#94a3b8',
    fontSize: '12px',
    cursor: 'pointer',
    padding: '2px 4px',
  },
  fillBtn: {
    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '9px 18px',
    fontSize: '13px',
    fontWeight: 600,
    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
    transition: 'all 0.15s ease',
  },
};

