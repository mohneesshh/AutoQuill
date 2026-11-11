// ============================================================
// AutoQuill — Content DOM: Element Handle Store
// ============================================================

let handleCounter = 0;
const elementRegistry = new Map<string, HTMLElement>();

/** Store an HTMLElement and return a unique serialisable handle */
export function registerElement(el: HTMLElement): string {
  const handle = `aq_handle_${++handleCounter}_${Math.random().toString(36).slice(2, 6)}`;
  elementRegistry.set(handle, el);
  return handle;
}

/** Retrieve an HTMLElement by its handle */
export function getElementByHandle(handle: string): HTMLElement | null {
  return elementRegistry.get(handle) ?? null;
}

/** Clear all stored elements */
export function clearElementRegistry(): void {
  elementRegistry.clear();
  handleCounter = 0;
}
