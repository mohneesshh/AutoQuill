// ============================================================
// AutoQuill — In-Page UI: Inline Focus Chip
// ============================================================
import { fillElement } from '../dom/filler';

let chipHost: HTMLElement | null = null;
let currentFocusedElement: HTMLElement | null = null;

export function showInlineChip(
  target: HTMLElement,
  suggestedText: string,
  fieldLabel: string
): void {
  hideInlineChip();
  if (!suggestedText.trim()) return;

  currentFocusedElement = target;

  const rect = target.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  chipHost = document.createElement('div');
  chipHost.id = 'autoquill-inline-chip';
  chipHost.style.cssText = `
    position: fixed;
    top: ${rect.bottom + window.scrollY + 6}px;
    left: ${Math.max(12, rect.left + window.scrollX)}px;
    z-index: 2147483640;
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0f172a;
    border: 1px solid rgba(99, 102, 241, 0.5);
    box-shadow: 0 8px 20px -4px rgba(0, 0, 0, 0.5), 0 0 10px rgba(99, 102, 241, 0.25);
    border-radius: 8px;
    padding: 6px 12px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #f8fafc;
    font-size: 12px;
    cursor: pointer;
    user-select: none;
    animation: aq-fade-in 0.15s ease-out;
  `;

  const truncatedVal =
    suggestedText.length > 40 ? `${suggestedText.slice(0, 37)}...` : suggestedText;

  chipHost.innerHTML = `
    <span style="display: flex; align-items: center; gap: 4px; color: #818cf8; font-weight: 600;">
      ✦ AutoQuill
    </span>
    <span style="color: #64748b;">|</span>
    <span style="color: #cbd5e1; font-weight: 500;">
      "${truncatedVal}"
    </span>
    <span style="font-size: 10px; background: rgba(99, 102, 241, 0.25); color: #c7d2fe; padding: 2px 5px; border-radius: 4px;">
      Click to fill
    </span>
    <span id="aq-chip-close" style="color: #64748b; margin-left: 2px; padding: 0 4px; cursor: pointer;" title="Dismiss">
      ✕
    </span>
  `;

  document.body.appendChild(chipHost);

  const fillAction = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    if (currentFocusedElement) {
      fillElement(currentFocusedElement, suggestedText);
    }
    hideInlineChip();
  };

  chipHost.addEventListener('mousedown', fillAction);

  const closeBtn = chipHost.querySelector('#aq-chip-close');
  closeBtn?.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    hideInlineChip();
  });
}

export function hideInlineChip(): void {
  if (chipHost) {
    chipHost.remove();
    chipHost = null;
    currentFocusedElement = null;
  }
}

