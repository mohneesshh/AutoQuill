// ============================================================
// AutoQuill — In-Page UI: Shadow DOM Mount Manager
// ============================================================
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Suggestion, FieldDescriptor, FormAdapter } from '../../types';
import { ReviewPanel } from './ReviewPanel';
import { PageContext } from '../../engine/templating';

let shadowHost: HTMLElement | null = null;
let reactRoot: Root | null = null;

export function isReviewPanelOpen(): boolean {
  return shadowHost !== null;
}

export function closeReviewPanel(): void {
  if (reactRoot) {
    reactRoot.unmount();
    reactRoot = null;
  }
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
  }
}

export function openReviewPanel(params: {
  suggestions: Suggestion[];
  descriptors: FieldDescriptor[];
  adapter: FormAdapter;
  formFingerprint: string;
  /** Name of the configured AI provider, or null when AI isn't set up */
  aiProvider: string | null;
  pageContext: PageContext;
  onFillComplete?: (filledCount: number) => void;
}): void {
  closeReviewPanel(); // Close any existing instance

  shadowHost = document.createElement('div');
  shadowHost.id = 'autoquill-shadow-host';
  shadowHost.style.cssText = `
    position: fixed;
    top: 12px;
    right: 12px;
    width: 440px;
    max-width: calc(100vw - 24px);
    height: calc(100vh - 24px);
    z-index: 2147483647;
    border: 1px solid rgba(255, 255, 255, 0.78);
    border-radius: 26px;
    overflow: hidden;
    box-shadow: 0 24px 70px rgba(66, 55, 31, 0.2), 0 4px 14px rgba(66, 55, 31, 0.09);
    display: flex;
    flex-direction: column;
    animation: aq-slide-in 0.32s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  `;

  const shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  // Add styles for the host animation and reset
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    @keyframes aq-slide-in {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    button, input, textarea { font: inherit; }
    button { -webkit-tap-highlight-color: transparent; }
    button:not(:disabled) { cursor: pointer; transition: transform 150ms ease, filter 150ms ease, box-shadow 150ms ease, background 150ms ease, color 150ms ease; }
    button:not(:disabled):active { transform: scale(0.97); }
    .aq-btn-primary:not(:disabled):hover {
      background: linear-gradient(135deg, #e6bd4c, #d4a535) !important;
      color: #3a2b08 !important;
      box-shadow: 0 8px 20px rgba(190, 146, 38, 0.32) !important;
      transform: translateY(-1px);
    }
    .aq-btn-soft:not(:disabled):hover {
      background: rgba(236, 214, 156, 0.75) !important;
      color: #5c430b !important;
    }
    .aq-btn-text:not(:disabled):hover { color: #5c430b !important; text-decoration: underline; }
    button:focus-visible { outline: 2px solid rgba(201, 158, 52, 0.7); outline-offset: 2px; }
    input:focus, textarea:focus {
      border-color: rgba(190, 148, 43, 0.62) !important;
      box-shadow: 0 0 0 3px rgba(229, 195, 109, 0.2), inset 0 1px 2px rgba(58, 48, 27, 0.035) !important;
    }
    .aq-field-label { min-width: 0; overflow-wrap: anywhere; }
    .aq-card-tools { flex-shrink: 0; max-width: 52%; justify-content: flex-end; flex-wrap: wrap; }
    .aq-field-card:hover { box-shadow: 0 8px 22px rgba(73, 62, 35, 0.08), inset 0 1px 0 rgba(255,255,255,.85) !important; }
    @media (max-width: 390px) {
      .aq-card-header { flex-wrap: wrap; }
      .aq-card-tools { max-width: 100%; margin-left: 25px; justify-content: flex-start; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
    }
  `;
  shadowRoot.appendChild(styleEl);

  const mountContainer = document.createElement('div');
  mountContainer.style.height = '100%';
  shadowRoot.appendChild(mountContainer);

  document.body.appendChild(shadowHost);

  reactRoot = createRoot(mountContainer);
  reactRoot.render(
    <ReviewPanel
      suggestions={params.suggestions}
      descriptors={params.descriptors}
      adapter={params.adapter}
      formFingerprint={params.formFingerprint}
      aiProvider={params.aiProvider}
      pageContext={params.pageContext}
      onClose={closeReviewPanel}
      onFillComplete={params.onFillComplete}
    />
  );
}

