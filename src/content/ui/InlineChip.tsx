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
    top: ${rect.bottom + 6}px;
    left: ${Math.max(12, Math.min(rect.left, window.innerWidth - 320))}px;
    z-index: 2147483640;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100vw - 24px);
    background: rgba(255, 253, 247, 0.92);
    border: 1px solid rgba(202, 163, 69, 0.38);
    box-shadow: 0 12px 32px rgba(67, 56, 31, 0.16), inset 0 1px 0 rgba(255,255,255,.9);
    backdrop-filter: blur(18px) saturate(1.25);
    border-radius: 14px;
    padding: 8px 11px;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
    color: #302e27;
    font-size: 12px;
    cursor: pointer;
    user-select: none;
    animation: aq-fade-in 0.15s ease-out;
  `;

  const truncatedVal =
    suggestedText.length > 40 ? `${suggestedText.slice(0, 37)}...` : suggestedText;

  chipHost.innerHTML = `
    <style>
      #autoquill-inline-chip { transition: border-color 150ms ease, box-shadow 150ms ease; }
      #autoquill-inline-chip:hover { border-color: rgba(202, 163, 69, 0.7) !important; box-shadow: 0 14px 34px rgba(67, 56, 31, 0.22), inset 0 1px 0 rgba(255,255,255,.9) !important; }
      #autoquill-inline-chip:hover #aq-chip-fill { background: #efd88f !important; color: #5c430b !important; }
      #autoquill-inline-chip #aq-chip-close { border-radius: 6px; transition: background 150ms ease, color 150ms ease; }
      #autoquill-inline-chip #aq-chip-close:hover { background: rgba(168, 82, 73, 0.12) !important; color: #a85249 !important; }
    </style>
    <span style="display: flex; align-items: center; gap: 4px; color: #80631c; font-weight: 700;">
      ✦ AutoQuill
    </span>
    <span style="color: #b1a98f;">|</span>
    <span style="color: #514d43; font-weight: 500;">
      "${truncatedVal}"
    </span>
    <span id="aq-chip-fill" style="font-size: 10px; background: #f7e9bd; transition: background 150ms ease; color: #755817; padding: 4px 7px; border-radius: 8px; font-weight: 600;">
      Click to fill
    </span>
    <span id="aq-chip-close" style="color: #827a68; margin-left: 2px; padding: 0 4px; cursor: pointer;" title="Dismiss">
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

