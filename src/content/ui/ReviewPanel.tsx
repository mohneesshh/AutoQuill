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
        <span style={{ ...styles.badge, background: '#fceaf3', color: '#8e3c66', border: '1px solid #f0c9dc' }}>
          ✨ AI
        </span>
      );
    }
    if (s.sensitive) {
      return (
        <span style={{ ...styles.badge, background: '#fff4d7', color: '#805d13', border: '1px solid #f0dfa9' }}>
          ⚠ Sensitive
        </span>
      );
    }
    switch (s.tier) {
      case 'high':
        return (
          <span style={{ ...styles.badge, background: '#e9f5ed', color: '#276c42', border: '1px solid #cce7d4' }}>
            ✓ High ({Math.round(s.confidence * 100)}%)
          </span>
        );
      case 'medium':
        return (
          <span style={{ ...styles.badge, background: '#e9f2fb', color: '#315f8b', border: '1px solid #cbdff2' }}>
            ~ Medium ({Math.round(s.confidence * 100)}%)
          </span>
        );
      case 'ambiguous':
        return (
          <span style={{ ...styles.badge, background: '#f2edfb', color: '#694d94', border: '1px solid #dfd2f3' }}>
            ? Ambiguous
          </span>
        );
      default:
        return (
          <span style={{ ...styles.badge, background: '#f0eee8', color: '#706b61', border: '1px solid #e3dfd5' }}>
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
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#bd8e20" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            <path d="m15 5 4 4" />
          </svg>
          <span style={styles.title}>AutoQuill Review & Fill</span>
          <span style={styles.countPill}>{initialSuggestions.length} fields</span>
        </div>
        <button className="aq-btn-soft" style={styles.closeBtn} onClick={onClose} title="Close Panel">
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
              className="aq-btn-primary"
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
            <button className="aq-btn-text" style={styles.linkBtn} onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}>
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
              className="aq-field-card"
              style={{
                ...styles.card,
                borderColor: isChecked ? 'rgba(202, 157, 48, 0.42)' : 'rgba(111, 98, 67, 0.13)',
                background: isChecked ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.68)',
              }}
            >
              <div className="aq-card-header" style={styles.cardHeader}>
                <label style={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleSelect(s.fieldHandle)}
                    style={styles.checkbox}
                  />
                  <span className="aq-field-label" style={styles.fieldLabel}>
                    {s.label}
                    {desc?.required && <span style={{ color: '#ef4444', marginLeft: 3 }}>*</span>}
                  </span>
                </label>
                <div className="aq-card-tools" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {getTierBadge(s)}
                  {aiProvider && (
                    <button
                      className="aq-btn-soft"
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
          <button className="aq-btn-text" style={styles.subtleBtn} onClick={() => handleSelectAll(true)}>
            Select All
          </button>
          <span style={{ color: '#c9c2b0' }}>|</span>
          <button className="aq-btn-text" style={styles.subtleBtn} onClick={() => handleSelectAll(false)}>
            Clear
          </button>
        </div>

        <button
          className="aq-btn-primary"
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
    minHeight: 0,
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
    color: '#29271f',
    background: 'linear-gradient(155deg, rgba(255, 254, 250, 0.97), rgba(249, 246, 237, 0.96))',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '17px 20px',
    borderBottom: '1px solid rgba(113, 94, 48, 0.12)',
    background: 'rgba(255, 255, 255, 0.68)',
    backdropFilter: 'blur(24px)',
  },
  brandRow: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    gap: '9px',
  },
  title: {
    fontSize: '14px',
    fontWeight: 700,
    color: '#342f22',
    whiteSpace: 'nowrap',
  },
  countPill: {
    fontSize: '11px',
    padding: '4px 9px',
    borderRadius: '999px',
    background: '#fff4d4',
    color: '#775710',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  closeBtn: {
    flexShrink: 0,
    background: 'rgba(115, 103, 77, 0.07)',
    border: 'none',
    color: '#716c61',
    fontSize: '15px',
    cursor: 'pointer',
    padding: '7px 9px',
    borderRadius: '10px',
    lineHeight: 1,
  },
  noticeBox: {
    margin: '12px 16px 5px',
    padding: '10px 13px',
    borderRadius: '13px',
    fontSize: '12px',
    background: 'rgba(255, 246, 219, 0.78)',
    border: '1px solid rgba(218, 184, 100, 0.32)',
    color: '#65542d',
    lineHeight: 1.5,
  },
  successReport: {
    margin: '8px 16px 0',
    padding: '10px 12px',
    borderRadius: '12px',
    fontSize: '12px',
    background: '#eaf6ee',
    border: '1px solid #c8e7d1',
    color: '#286a40',
  },
  list: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: '12px 16px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '11px',
  },
  card: {
    minWidth: 0,
    borderRadius: '16px',
    border: '1px solid rgba(111, 98, 67, 0.13)',
    padding: '13px 14px',
    boxShadow: '0 5px 18px rgba(73, 62, 35, 0.045), inset 0 1px 0 rgba(255,255,255,.8)',
    transition: 'border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease',
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: '9px',
    gap: '10px',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'flex-start',
    minWidth: 0,
    gap: '9px',
    cursor: 'pointer',
    flex: 1,
    paddingTop: '2px',
  },
  checkbox: {
    accentColor: '#bd8e20',
    cursor: 'pointer',
    width: '16px',
    height: '16px',
    flexShrink: 0,
    margin: 0,
  },
  fieldLabel: {
    minWidth: 0,
    fontSize: '13px',
    fontWeight: 600,
    color: '#343127',
    lineHeight: 1.4,
    overflowWrap: 'anywhere',
  },
  badge: {
    fontSize: '10px',
    lineHeight: 1.35,
    fontWeight: 600,
    padding: '4px 8px',
    borderRadius: '999px',
    whiteSpace: 'nowrap',
  },
  inputWrapper: {
    marginTop: '7px',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 11px',
    borderRadius: '11px',
    background: 'rgba(255, 255, 255, 0.82)',
    border: '1px solid rgba(112, 101, 75, 0.17)',
    color: '#302d25',
    fontSize: '13px',
    outline: 'none',
    boxShadow: 'inset 0 1px 2px rgba(58, 48, 27, 0.035)',
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 11px',
    borderRadius: '11px',
    background: 'rgba(255, 255, 255, 0.82)',
    border: '1px solid rgba(112, 101, 75, 0.17)',
    color: '#302d25',
    fontSize: '12px',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
    lineHeight: 1.5,
    boxShadow: 'inset 0 1px 2px rgba(58, 48, 27, 0.035)',
  },
  aiBar: {
    margin: '8px 16px 0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  aiBtn: {
    background: 'linear-gradient(135deg, #edcb70, #e3b84f)',
    color: '#493710',
    border: 'none',
    borderRadius: '11px',
    padding: '9px 13px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    boxShadow: '0 5px 13px rgba(188, 145, 42, 0.18)',
  },
  aiMiniBtn: {
    background: 'rgba(244, 231, 196, 0.72)',
    border: '1px solid rgba(199, 161, 75, 0.32)',
    borderRadius: '9px',
    color: '#775710',
    fontSize: '12px',
    cursor: 'pointer',
    padding: '4px 8px',
    lineHeight: 1.3,
  },
  aiProviderText: {
    fontSize: '11px',
    color: '#777164',
  },
  linkBtn: {
    background: 'transparent',
    border: 'none',
    color: '#846316',
    fontSize: '11px',
    cursor: 'pointer',
    textDecoration: 'underline',
    padding: 0,
  },
  aiError: {
    margin: '6px 16px 0',
    padding: '8px 10px',
    borderRadius: '12px',
    fontSize: '12px',
    background: '#fff0ee',
    border: '1px solid #f1c9c3',
    color: '#97493e',
  },
  explanationText: {
    fontSize: '11px',
    color: '#777164',
    marginTop: '7px',
    lineHeight: 1.4,
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '13px 18px',
    borderTop: '1px solid rgba(113, 94, 48, 0.13)',
    background: 'rgba(255, 255, 255, 0.78)',
    backdropFilter: 'blur(24px)',
    boxShadow: '0 -8px 22px rgba(73, 62, 35, 0.035)',
  },
  toggleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  subtleBtn: {
    background: 'transparent',
    border: 'none',
    color: '#716b5e',
    fontSize: '12px',
    cursor: 'pointer',
    padding: '2px 4px',
  },
  fillBtn: {
    background: 'linear-gradient(135deg, #edc85e 0%, #ddb142 100%)',
    color: '#40310f',
    border: 'none',
    borderRadius: '13px',
    padding: '11px 18px',
    fontSize: '13px',
    fontWeight: 600,
    boxShadow: '0 6px 16px rgba(190, 146, 38, 0.24)',
    transition: 'all 0.15s ease',
  },
};

