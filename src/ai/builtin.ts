// ============================================================
// AutoQuill — Chrome built-in AI (Prompt API / Gemini Nano)
// ============================================================
// Used from the offscreen document (runtime prompts) and the options page
// (availability check + model download, which needs a user click).

interface LanguageModelSession {
  prompt(input: string, options?: { responseConstraint?: unknown }): Promise<string>;
  destroy(): void;
}

interface LanguageModelStatic {
  availability(options?: unknown): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options?: {
    initialPrompts?: { role: 'system' | 'user' | 'assistant'; content: string }[];
    expectedInputs?: unknown;
    expectedOutputs?: unknown;
    monitor?: (m: EventTarget) => void;
  }): Promise<LanguageModelSession>;
}

const IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

function api(): LanguageModelStatic | undefined {
  return (globalThis as unknown as { LanguageModel?: LanguageModelStatic }).LanguageModel;
}

export async function builtinAvailability(): Promise<string> {
  const lm = api();
  if (!lm) return 'unavailable';
  try {
    return await lm.availability(IO);
  } catch {
    return 'unavailable';
  }
}

/** Starts (or finishes) the on-device model download. Must be called from a user click. */
export async function downloadBuiltinModel(onProgress?: (fraction: number) => void): Promise<void> {
  const lm = api();
  if (!lm) throw new Error("This Chrome version doesn't support on-device AI.");
  const session = await lm.create({
    ...IO,
    monitor: (m) =>
      m.addEventListener('downloadprogress', (e) => onProgress?.((e as ProgressEvent).loaded)),
  });
  session.destroy();
}

export async function builtinPrompt(system: string, user: string, schema?: unknown): Promise<string> {
  const lm = api();
  if (!lm) throw new Error('On-device AI is not available.');
  const session = await lm.create({ ...IO, initialPrompts: [{ role: 'system', content: system }] });
  try {
    return await session.prompt(user, schema ? { responseConstraint: schema } : undefined);
  } finally {
    session.destroy();
  }
}
