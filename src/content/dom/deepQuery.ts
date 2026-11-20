// ============================================================
// AutoQuill — querySelectorAll that also searches open shadow roots
// ============================================================
// Many application portals (Workday, SmartRecruiters, Salesforce/LWC sites) render
// fields inside web components, which a plain querySelectorAll can't see.

export function deepQuerySelectorAll<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string
): T[] {
  const results: T[] = Array.from(root.querySelectorAll<T>(selector));
  const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const shadow = (node as Element).shadowRoot;
    // skip AutoQuill's own UI (review panel lives in a shadow root)
    if (shadow && !(node as Element).id.startsWith('autoquill-')) results.push(...deepQuerySelectorAll<T>(shadow, selector));
  }
  return results;
}

/** The document or shadow root that owns an element (for id/for lookups) */
export function rootOf(el: Element): Document | ShadowRoot {
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root : document;
}
