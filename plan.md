# AutoQuill — Product & Technical Plan

> Status: **DRAFT for review**. No code changes have been made yet.
> Open questions that need your decision are collected in [§12](#12-open-questions--decisions-needed). Each one has a recommended default.

---

## 1. Goal

A browser extension where the user saves their info **once** (by hand or by uploading a resume/CV). After that it helps fill **any** form: Google Forms, Tally, Typeform, job portals (Greenhouse, Lever, Workday, Ashby…), and custom HTML forms.

Core principles:

1. **User-initiated only.** Nothing is filled when a page loads. The user picks:
   - **Fill all**: scan the form, show a review panel of suggested answers, and fill only the ones the user approves.
   - **Fill this field**: suggest an answer for the field the user is focused on or typing in. One click or keypress inserts it.
2. **Approval before writing.** Every value is shown before it goes into the page. The extension **never submits** a form.
3. **Understands meaning, not just exact words.** "Your experience" and "Tell us about your past work" should map to the same saved answer.
4. **Works across form styles.** Each kind of site gets its own adapter, with a generic fallback for everything else.
5. **Privacy first.** Data stays on the device by default. Any network or AI feature is opt-in.

---

## 2. Audit of the existing code (as of 2026-11-10)

The repo has no commits yet. Build and tests are healthy: `tsc` is clean and **28/28 Vitest tests pass**.

| Area | File(s) | State | Verdict |
|---|---|---|---|
| Build | `vite.config.ts`, `manifest.json` | Vite 5 + `@crxjs/vite-plugin` + React 18 + Tailwind 3, MV3 | **Keep** |
| Types | `src/types/index.ts` | Flat `Profile → ProfileField[]`, plus `DOMField` and `MatchResult` | **Extend.** There is no Q&A bank, no repeating entries (jobs, education), and no documents |
| Storage | `src/storage/*` | IndexedDB (`idb`) holds profiles; the active profile is **copied** into `chrome.storage.local` so content scripts can read it | **Refactor.** Keep one source of truth and have content scripts ask the service worker for data |
| Matching engine | `src/engine/*` | Lexical pipeline: normalize → tokenize → synonyms → trie → Jaccard + Levenshtein → tiers and ambiguity. About 50 synonym groups | **Keep as Stage 1.** It works well for short "identity" fields. It **cannot** handle meaning-level matches such as "past work" vs "experience" |
| Google Forms | `src/content/google-forms*.ts` | Scanner and filler for text, textarea, dropdown and radio. Floating "Autofill" pill | **Port to the adapter interface.** It currently **fills everything with no review step** (including `low` tier matches), which breaks the approval rule. It has no checkbox, date, time or grid support, and depends on obfuscated class names (`.M7eMe`, `.whsOnd`) |
| Typeform | `src/content/typeform.ts` | Stub (a MutationObserver that only logs) | **Rewrite** |
| Resume | `src/resume/resumeExtractor.ts` | `pdfjs-dist` text extraction plus regex rules (email, phone, links, name, school, degree, year, skills) | **Keep and extend.** Add DOCX, work-history and education sections, and an AI-assisted parse as an option |
| Popup | `src/popup/App.tsx` (871 lines) | One large component for profile editing, resume import and the fill trigger | **Split.** Setup moves to a full-page Options/Dashboard. The popup becomes a small launcher |
| Background | `src/background/index.ts` | Seeds a preset and handles GET/SET of the active profile | **Expand** into the central message router and data broker |

Smaller issues to fix along the way:
- `location` and `city_and_state` in the synonym dictionary share nearly every alternate, so they tie on purpose and produce false "ambiguous" results.
- `institution` is mapped to both `school` and `company_name`.
- `host_permissions` only cover Google Forms and Typeform, so the "any form" goal needs a permission strategy (§9).
- `pdfjs-dist` needs its worker set up explicitly for the extension context (the test prints a warning about using the "legacy" build).
- The manifest description says "No AI, no network calls". This needs a decision (§12, Q1).

---

## 3. User flows

### 3.1 Onboarding (first run → Options page)
1. Welcome screen: explain the privacy model and that nothing is filled automatically.
2. **Import a resume** (PDF or DOCX) **or** start from a template (Student / Job seeker / General).
3. **Review the parsed data.** Every extracted value is shown next to its source text. The user accepts, edits or deletes each one.
4. **Answer bank starter.** Prompt the user for 5–8 common long answers: About me, Why this role, Why this company (a template with `{company}` and `{role}` placeholders), Biggest strength, A project you're proud of, Notice period, Expected salary, Work authorization.
5. **Permissions.** Choose "All sites" or "Only sites I enable" (§9).
6. Teach the shortcuts: `Alt+Shift+F` for Fill all and `Alt+Shift+S` to suggest for the current field. Both can be changed.

### 3.2 "Fill all" flow
```
User clicks the toolbar icon / floating button / shortcut
  → content script picks the adapter for this page
  → adapter scans the page → FieldDescriptor[]
  → service worker matches them against the profile and answer bank → Suggestion[]
  → Review Panel (side drawer, inside Shadow DOM on the page):
       ☑ Full name        → "Mohneesh Gupta"         (high, exact)
       ☑ Email            → "…@gmail.com"            (high)
       ☐ Why do you want to join Acme? → [saved answer, {company}=Acme] (medium, semantic 0.82) [edit]
       ⚠ Gender           → (sensitive, off by default)
       ✗ Portfolio link   → no match  [+ save an answer for this]
  → user edits or unticks rows and clicks "Fill selected"
  → adapter fills each field and highlights it; failures are listed
  → the extension never clicks Submit
```
High-confidence rows start ticked. Medium starts ticked, with a different colour. Low, ambiguous and sensitive rows start unticked.

### 3.3 "Fill this field" flow (inline)
- When a supported field gets focus, a small **chip** appears next to it (it never covers the input): `✦ 1 suggestion`.
- Hovering or pressing the shortcut shows a preview card with the top 1–3 candidates.
- `Tab`/`Enter` or a click inserts the chosen candidate. `Esc` dismisses it.
- If the user starts typing, the suggestions are re-ranked against question + typed text.
- The chip can be switched off per site or globally (some people find chips noisy).

### 3.4 Learning loop
- When the user changes a suggested answer, or types an answer into a field that had no match, the extension shows a small toast after they leave the field: *"Save this answer for similar questions?"* It never saves without asking.
- Each confirmed (question → answer) pair is stored as a new **variant** of an answer-bank entry. Next time the match is exact.
- Each confirmed choice is remembered per form: `formFingerprint + fieldSignature → profile key`. This replaces today's unused `MatchHistoryEntry`.

---

## 4. Architecture

```
┌──────────────────────────────── Extension (MV3) ─────────────────────────────────┐
│                                                                                   │
│  Options / Dashboard (React, full tab)      Popup (React, small)                  │
│   - onboarding, profile editor,              - "Fill all" on this tab             │
│     answer bank, resume import,              - per-site toggle, status            │
│     settings, import/export                                                       │
│              │                                       │                            │
│              └──────────── chrome.runtime messages ──┘                            │
│                                   │                                               │
│                     ┌─────────────▼──────────────┐      ┌───────────────────────┐ │
│                     │ Service worker (background)│◄────►│ Offscreen document    │ │
│                     │ - message router (typed)   │      │ - embedding model     │ │
│                     │ - data broker (IndexedDB)  │      │   (transformers.js,   │ │
│                     │ - matching orchestrator    │      │    WASM/WebGPU)       │ │
│                     │ - permissions, commands    │      │ - PDF/DOCX parsing    │ │
│                     │ - optional LLM client      │      └───────────────────────┘ │
│                     └─────────────▲──────────────┘                                │
│                                   │ messages (only the fields this form needs)    │
│  ┌────────────────────────────────┴─────────────────────────────────────────────┐ │
│  │ Content script (all frames, on sites the user allowed)                       │ │
│  │  - adapter registry → pick adapter → scan → FieldDescriptor[]                │ │
│  │  - filler (native setters, events, custom widgets)                           │ │
│  │  - UI: Review Panel + inline chip (React inside Shadow DOM, isolated styles) │ │
│  │  - focus tracker (for "fill this field"), MutationObserver (SPAs, steps)     │ │
│  └──────────────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────────────┘
```

Key decisions:
- **The service worker is the only owner of user data.** Content scripts never get the full profile. They send the field descriptors and get back only the suggestions for that form. This limits what a malicious page could ever see.
- **Matching runs in the service worker and the offscreen document, not in the page.** The ML model needs an extension context (WASM/WebGPU, and the service worker has no DOM). Matching code stays the same everywhere and is unit-testable.
- **The offscreen document** (`chrome.offscreen`) hosts the embedding model and the PDF parser. Service workers get stopped after about 30 seconds idle, while the offscreen document keeps the model loaded for the session.
- **On-page UI goes inside a closed Shadow DOM.** Host page CSS can't break it, and our CSS can't break the page.

---

## 5. Data model (v2)

```ts
// One person can have several profiles (e.g. "Tech jobs", "College events")
interface Profile {
  id: string; name: string; createdAt: string; updatedAt: string;
  facts: Fact[];                 // atomic key/value data
  experiences: Experience[];     // repeating: work history
  education: Education[];        // repeating
  documents: StoredDocument[];   // resume PDF, cover letter, etc. (for <input type=file>)
}

interface Fact {
  id: string;
  key: CanonicalKey | string;    // 'full_name', 'email', 'phone', 'linkedin', 'notice_period', custom…
  label: string;
  value: string;
  type: 'text'|'email'|'phone'|'url'|'date'|'number'|'choice'|'long_text';
  aliases: string[];             // grows through the learning loop
  sensitive?: boolean;           // DOB, gender, ethnicity, disability, SSN, passport, salary → unticked by default
  variants?: Record<string,string>; // e.g. phone: { e164:'+9198…', national:'98…' }, date formats
}

interface AnswerEntry {          // the "answer bank" for open-ended questions
  id: string;
  title: string;                 // "Why do you want to join this company?"
  questionVariants: string[];    // known phrasings, grows over time
  answer: string;                // may contain {company}, {role}, {years_experience}
  shortAnswer?: string;          // for fields with a maxlength / 1-line inputs
  tags: string[];                // 'motivation', 'experience', 'strengths'…
  embedding?: Float32Array;      // cached vector of title + variants (rebuilt when the model changes)
  usageCount: number; lastUsedAt?: string;
}

interface Experience { company; title; location?; start; end?|'present'; description; skills[] }
interface Education  { institution; degree; field; start?; end?; grade? }

interface SiteMemory {           // learned per form/site
  formFingerprint: string;       // host + path + hash of the sorted field labels
  mappings: Record<string /*fieldSignature*/, { source: 'fact'|'answer', id: string }>;
  updatedAt: string;
}

interface Settings {
  activeProfileId; inlineChipEnabled; siteMode: 'all'|'allowlist';
  disabledHosts: string[]; shortcutHints: boolean;
  ai: { semanticMatching: boolean; llmProvider: 'none'|'chrome-builtin'|'anthropic'|'openai'|…; apiKey?: EncryptedBlob };
  encryption: { enabled: boolean; salt?; verifier? };
}
```

Storage:
- **IndexedDB** (via `idb`) in the extension origin: profiles, answers, documents (Blobs), site memory, embeddings.
- **`chrome.storage.local`**: small settings only.
- **Export/import** a JSON file (optionally encrypted) for backup or moving to another device. `chrome.storage.sync` is too small (100 KB) for documents.
- A **schema version plus migrations**, so today's v1 `Profile.fields` turns into v2 `facts` automatically.

---

## 6. Matching engine: understanding the question

A cascade that stops at the first confident stage:

| Stage | Signal | Good for | Cost |
|---|---|---|---|
| **0. Site memory** | User confirmed this field on this form before | Repeat forms | ~0 |
| **1. Structural hints** | `autocomplete="email"`, `type=tel`, `name="first_name"`, `id`, `data-*`, ATS field IDs | Job portals and well-built forms (very reliable) | ~0 |
| **2. Lexical** (existing engine) | Normalized label vs keys, aliases and the synonym dictionary. Trie, Jaccard, Levenshtein | Short identity fields | <1 ms |
| **3. Semantic** | Sentence embedding of the *question text + help text + section heading* vs embeddings of answer-bank `questionVariants` and fact labels. Cosine similarity | "Tell us about your past work" ≈ "Your experience" | ~5–20 ms/field after the model loads |
| **4. LLM (optional)** | Reranks ambiguous candidates or **adapts** a saved answer to the question ("…in under 100 words", "{company}") | Tailoring answers, odd phrasing | Network + API key, or Chrome built-in AI |

Details:
- **Embedding model:** `Xenova/all-MiniLM-L6-v2` (about 23 MB quantized, 384-dim) or `bge-small-en-v1.5`, run with **`@huggingface/transformers` (transformers.js v3)** on WASM, using WebGPU when available. It is **bundled with the extension**, so it works offline and loads no remote code (MV3 policy). Answer-bank embeddings are computed when an answer is saved and cached in IndexedDB. Only the form's questions are embedded at scan time.
- **Hybrid score:** `score = max(lexical, semantic × w) + structuralBonus + typeCompatBonus − sectionPenalty`. The weights and thresholds are tuned on an evaluation set (§10).
- **Field type gates the result:** a long-text question can match an answer-bank entry; an email field can only match an email fact. This prevents "Tell us about yourself" from being filled with a phone number.
- **Context awareness** (already partly built): skip or penalize sections like "Reference", "Emergency contact" or "Parent/Guardian". Tell "Company name" (your current employer) apart from "Company you're applying to" by reading the page title and section text.
- **Choice fields** (radio, select, checkbox): map the stored value to the closest option by exact match, synonym, then embedding. Examples: "Male" ↔ "M", "India" ↔ "IN", "Yes" ↔ "I am authorized to work". If no option is clearly close, show it as *needs review*.
- **Placeholders:** `{company}` and `{role}` are filled from the page (title, `og:site_name`, job title heading). The user can edit them in the review panel.
- **Length limits:** respect `maxlength` and words limits found in help text. Use `shortAnswer`, or flag that the answer is too long. The LLM can shorten it if enabled.
- **Formats:** phone (E.164 vs national), dates (match the `type=date` / placeholder `DD/MM/YYYY`), name split and join, city/state/country composites (already partly in `expandSyntheticFields`).

---

## 7. Form adapters (different sites, different logic)

```ts
interface FormAdapter {
  id: string;
  priority: number;                          // specific adapters run before generic
  detect(doc: Document, url: URL): boolean;
  scan(root: ParentNode): FieldDescriptor[]; // label, help text, section, type, options, constraints, element handle
  fill(field: FieldDescriptor, value: FillValue): Promise<FillResult>;
  observe?(onChange: () => void): () => void;// SPA step changes, one-question-at-a-time forms
}

interface FieldDescriptor {
  handle: string;          // stable id → element kept in a WeakRef map inside the content script
  label: string; helpText?: string; placeholder?: string; section?: string;
  type: FieldType; options?: string[]; required: boolean;
  constraints?: { maxLength?: number; pattern?: string; min?; max? };
  structural: { autocomplete?: string; name?: string; id?: string; inputType?: string };
}
```

| Adapter | Notes / difficulty |
|---|---|
| **Generic HTML** (fallback) | Label resolution order: `<label for>`, wrapping `<label>`, `aria-labelledby`, `aria-label`, `<legend>`, placeholder, `title`, then the nearest preceding text node. Handles `input`, `textarea`, `select`, radio and checkbox groups, `contenteditable`, ARIA `combobox`/`listbox`. Walks **open shadow roots** and same-origin iframes. Cross-origin iframes get their own content script (`all_frames: true`). |
| **Google Forms** | Port the existing scanner. Add checkbox, date/time, linear scale, multiple-choice grid and "Other" text. Use `role`/`aria` and `data-params` rather than obfuscated class names, and handle multi-page "Next" navigation. |
| **Tally** | React SPA with real inputs plus custom selects. One page or step-by-step. Observe step changes. |
| **Typeform** | Shows one question at a time with animations. Fill the visible question, offer "Next" (the user presses it), keyboard-driven choices (A/B/C). |
| **Microsoft Forms** | ARIA-rich, so mostly generic plus choice handling. |
| **Jotform / Wufoo / Zoho / HubSpot / Webflow forms** | Mostly generic, with small tweaks. |
| **Greenhouse / Lever / Ashby / SmartRecruiters** | Standard ATS markup with stable field names. Resume file upload, custom questions, EEO section (sensitive). |
| **Workday** | Hardest: multi-step, custom widgets, `data-automation-id`, account sign-in walls. A later phase. |
| **LinkedIn Easy Apply / Naukri / Indeed** | Modal multi-step flows. Later phase. Check each site's terms. |

**Filling techniques** (shared `filler.ts`):
- Text inputs: the native value setter plus `input`/`change`/`blur` events (already in `dom-utils.ts`). For stubborn React or Angular inputs, fall back to simulating keystrokes or `document.execCommand('insertText')`.
- `contenteditable`: `insertText` keeps the page's undo stack working.
- Custom dropdowns and comboboxes: open, wait for options (MutationObserver with a timeout, not a fixed `setTimeout(200)`), click the best match, and confirm the value took.
- File inputs: build a `File` from the stored resume Blob and assign it via `DataTransfer` to `input.files`, then dispatch `change`. Dropzones get a synthetic `drop` event.
- **Verify after filling:** re-read the value and report failures in the panel instead of failing silently.
- Never trigger submit. Never fill hidden or honeypot fields (check `offsetParent`, `aria-hidden`, zero size).

---

## 8. Resume / CV import

1. **Parse the file** in the offscreen document: PDF with `pdfjs-dist` (keeping positions, so lines and columns can be rebuilt), DOCX with `mammoth`.
2. **Split into sections** by headings (Experience, Education, Projects, Skills, Certifications…).
3. **Extract fields:**
   - Rule-based (existing, extended): contact info, links, education, dates, skills dictionary.
   - **Optional AI parse:** send the text to the chosen LLM with a JSON schema, which gives much better work history and summaries. Only if the user turns it on.
4. **Review screen** shows each field and its source snippet. Nothing is saved until the user confirms.
5. **Draft answers:** offer drafts for "About me" and "Your experience" based on the resume (using the LLM if enabled, otherwise a template). The user edits them before saving to the answer bank.
6. Keep the original file as a `StoredDocument` for resume upload fields.

---

## 9. Permissions, privacy & security

- **Permissions:** `storage`, `activeTab`, `scripting`, `offscreen`, `contextMenus`, `commands`.
- **Host access (recommended):** declare common form hosts (Google Forms, Tally, Typeform, MS Forms, Greenhouse, Lever, Ashby…) as `host_permissions`. Put `<all_urls>` in **`optional_host_permissions`**, so the user grants "all sites" once in onboarding, or per site from the popup with `activeTab` + `scripting.executeScript` for one-off use. This keeps the install warning light and the Chrome Web Store review easier.
- **Data at rest:** IndexedDB in the extension origin, which web pages can't read. **Optional passphrase encryption** with WebCrypto: PBKDF2 → AES-GCM over the profile and answers. The key lives only in `chrome.storage.session`, so it is cleared when the browser closes.
- **Data leaving the device:** none by default. An LLM, if enabled, gets only the question text and the candidate answer(s), never the whole profile. API keys are stored encrypted. A visible "AI used" badge shows on suggestions that used it.
- **Sensitive fields** (DOB, gender, race/ethnicity, disability, veteran status, SSN/Aadhaar/passport, salary) are never pre-ticked in Fill all. They can be marked "never autofill".
- **Hostile pages:** the content script exposes no global API. Messages are validated with `zod`. Suggestions only go to the frame that asked.
- No analytics or telemetry. Only optional local error logs.

---

## 10. Tech stack (detailed)

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript 5** (strict) | Already in use |
| Build | **Vite 5/6 + `@crxjs/vite-plugin` 2.x** | Already in use, with HMR for extension pages and content scripts. *Alternative:* **WXT** (handles Chrome, Firefox and Edge from one codebase, with good Shadow DOM UI helpers). Consider moving if Firefox matters (§12 Q4) |
| UI (extension pages) | **React 18 + Tailwind 3** | Already in use. Add **Radix UI / shadcn-style** primitives for accessible dialogs, menus and tabs |
| UI (in-page) | React rendered into a **Shadow DOM** root, Tailwind compiled into a stylesheet injected in the shadow root | Style isolation |
| State | **Zustand** (small) + `idb` persistence | Simple |
| Validation | **zod** | Message schemas, import file validation, LLM JSON output |
| Storage | **IndexedDB via `idb`**, `chrome.storage.local/session` | Already in use |
| Messaging | Typed RPC layer over `chrome.runtime` (small wrapper, or `@webext-core/messaging`) | Type safety between contexts |
| Semantic matching | **`@huggingface/transformers` v3** + quantized `all-MiniLM-L6-v2` (ONNX, bundled) in an **offscreen document** | Offline, free, about 23 MB |
| Optional LLM | **Chrome built-in AI (Gemini Nano, Prompt API)** where available. BYO key for **Claude (`claude-haiku-5-5` for speed and cost, `claude-sonnet-5-5` for quality)** / OpenAI / Gemini | Answer tailoring, resume parsing |
| Resume parsing | **`pdfjs-dist`** (existing), **`mammoth`** (DOCX) | |
| Fuzzy string | Existing in-house Jaccard/Levenshtein (keep). Optionally `fastest-levenshtein` | No need for Fuse.js |
| Unit tests | **Vitest** + **happy-dom/jsdom** | Already in use |
| DOM fixture tests | Saved HTML snapshots of real forms (Google, Tally, Typeform, Greenhouse, Lever, generic) → scan → snapshot assertions | Catches adapter breakage when sites change |
| E2E | **Playwright** with the unpacked extension loaded (Chromium persistent context) on local fixture pages and a few live public test forms | Tests the full Fill all flow |
| Matching eval | `eval/questions.jsonl`: 300+ labelled (question → expected key/answer) pairs. A script reports precision, recall and false-fill rate | Tuning thresholds; the main quality number is a low **false-fill** rate |
| Lint/format | ESLint (typescript-eslint) + Prettier, Husky + lint-staged | |
| CI | GitHub Actions: typecheck, test, build, zip artifact | |
| Targets | Chrome/Edge/Brave (MV3) first. Firefox later | |

---

## 11. Proposed folder structure

```
src/
  manifest.ts                 # typed manifest (or keep manifest.json)
  shared/
    types/                    # Profile v2, AnswerEntry, FieldDescriptor, messages
    messaging/                # typed RPC + zod schemas
    constants/                # canonical keys, sensitive keys
  background/
    index.ts                  # router, commands, context menus, permissions
    dataBroker.ts             # all reads/writes to storage
    matchOrchestrator.ts      # runs the stage 0–4 cascade
    llm/                      # provider interface + chrome-builtin / anthropic / openai
  offscreen/
    index.html, index.ts      # embedding model host, PDF/DOCX parsing
    embeddings.ts
  engine/                     # pure, testable (existing code moves here)
    lexical/                  # normalize, tokenize, trie, similarity, synonyms (existing)
    structural.ts             # autocomplete/name/id → key
    semantic.ts               # cosine, vector index
    choiceMapper.ts           # value → option
    templating.ts             # {company}/{role} placeholders
    formatters.ts             # phone, date, name split
    scoring.ts                # hybrid score + tiers
  content/
    index.ts                  # bootstrap, adapter selection, focus tracker
    adapters/
      types.ts
      generic.ts
      google-forms.ts
      tally.ts
      typeform.ts
      ms-forms.ts
      greenhouse.ts  lever.ts  ashby.ts  workday.ts (later)
    dom/
      labelResolver.ts        # label/help/section extraction
      filler.ts               # setters, events, combobox, file upload
      visibility.ts           # honeypot / hidden detection
      shadowWalker.ts
    ui/                       # Shadow-DOM React: ReviewPanel, InlineChip, Toast
  options/                    # full-page dashboard: onboarding, profile, answer bank, settings
  popup/                      # small launcher
  resume/                     # parser (existing, extended) + section splitter
  storage/                    # idb schema v2 + migrations, crypto.ts, import/export
tests/
  engine/  adapters/  fixtures/html/  e2e/
eval/
  questions.jsonl  run-eval.ts
```

---

## 12. Open questions / decisions (now answered)

1. **AI policy.** The current manifest says "No AI, no network calls". Options:
   - (a) Fully offline: lexical matching plus a **local embedding model** (no network, about 23 MB extra size). **← recommended default**
2. **Should the LLM generate *new* answers** : no. leave empty for the unknown answers
3. **Site scope at launch.** Recommendation: Generic + Google Forms + Tally + Typeform + MS Forms + Greenhouse + Lever in v1. Workday and LinkedIn Easy Apply in v2.
4. **Browsers.** Chrome/Edge only. for now.
5. **Multi-step forms.** auto re-scan, but still require approval each time.
6. **Inline chip on by default?** Recommendation: on, with a one-click "hide on this site".
9. **Product name.** Keep "AutoQuill"

---

## 13. Roadmap (milestones)

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| **M0** | Foundations | First git commit of the current code; ESLint/Prettier; CI; folder restructure; typed messaging; data model v2 + migration from v1 | Builds, existing 28 tests pass, v1 data migrates |
| **M1** | Options dashboard & onboarding | Full-page setup, profile editor (facts / experience / education), answer bank CRUD, template presets, import/export JSON | User can set up a full profile without the popup |
| **M2** | Adapter framework + Generic + Google Forms | `FormAdapter` interface, label resolver, filler, visibility checks, shadow/iframe walking; Google Forms port with checkbox/date/grid | Fixture tests pass for 10+ saved forms |
| **M3** | Review Panel ("Fill all") | Shadow-DOM drawer, edit/tick rows, confidence badges, sensitive handling, fill report; floating button + popup + shortcut triggers. **Remove today's no-review autofill** | No value is written without approval |
| **M4** | Inline "Fill this field" | Focus tracker, chip, preview, keyboard insert, re-rank while typing, per-site disable | Works on generic + GF + Tally |
| **M5** | Semantic matching | Offscreen doc, transformers.js model, cached answer embeddings, hybrid scoring, choice mapper, eval set + tuned thresholds | Eval: ≥90% top-1 on long-text questions, <2% false-fill |
| **M6** | Learning loop | "Save this answer?" toast, variants, site memory | Second visit to the same form is all high-confidence |
| **M7** | More adapters | Tally, Typeform, MS Forms, Greenhouse, Lever, Ashby; resume file upload | Fixture + E2E tests per adapter |
| **M8** | Resume import v2 | Offscreen PDF/DOCX parsing, sections, work history, review screen, answer drafts | 10 sample resumes parsed with ≥85% field accuracy |
| **M9** | Optional AI (if approved) | Provider interface, Chrome built-in AI, BYO key, answer tailoring, AI resume parse, encrypted keys | Off by default; badge shown when used |
| **M10** | Security & polish | Passphrase encryption, honeypot defence, accessibility, i18n-ready strings, Web Store listing | Store-ready build |
| **M11+** | v2 | Workday, LinkedIn Easy Apply, Firefox, cloud sync (if wanted) | — |

---

Note: we are not going to use any ai model or anything from internet to process these things and logic. we need everything of our own.
## 14. Risks

- **Site markup changes** (Google's obfuscated classes, ATS redesigns) → rely on ARIA and structural attributes, use fixture tests to catch breakage early, and fall back to the generic adapter.
- **False fills are worse than no fill** → conservative thresholds, the review panel, type gating, sensitive defaults, and an eval set that tracks false-fill rate.
- **Extension size** with a bundled model (~25–30 MB) → acceptable for the Web Store. Alternatively download the model once from the extension's own package on first use.
- **MV3 service worker shutdowns** → long-lived state lives in the offscreen document and IndexedDB, never in SW memory.
- **Custom widgets that ignore synthetic events** → keystroke simulation fallback plus verify-after-fill reporting.
- **Web Store review for `<all_urls>`** → optional host permissions and a clear explanation of why they're needed.
