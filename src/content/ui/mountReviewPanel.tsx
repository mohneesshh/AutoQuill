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
    top: 0;
    right: 0;
    width: 440px;
    max-width: 90vw;
    height: 100vh;
    z-index: 2147483647;
    box-shadow: -10px 0 30px rgba(0, 0, 0, 0.6);
    display: flex;
    flex-direction: column;
    animation: aq-slide-in 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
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

