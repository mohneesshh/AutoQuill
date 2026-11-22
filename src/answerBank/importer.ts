import { AnswerEntry } from '../types';

type ParsedAnswer = Pick<AnswerEntry, 'title' | 'questionVariants' | 'answer'>;

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function splitAlternatives(value: string): string[] {
  return value
    .split(/\s*(?:\||;|,|\n)\s*/)
    .map(clean)
    .filter(Boolean);
}

function parseTable(lines: string[]): ParsedAnswer[] {
  const rows = lines.map((line) => line.split(/\s*\|\s*/).map(clean));
  const headerIndex = rows.findIndex((row) =>
    row.some((cell) => /^(?:question|primary question|answer|response|alternative(?: wording| questions?)?)$/i.test(cell))
  );
  if (headerIndex < 0) return [];

  const headers = rows[headerIndex].map((cell) => cell.toLowerCase());
  const questionCol = headers.findIndex((h) => /question/.test(h) && !/alternative/.test(h));
  const answerCol = headers.findIndex((h) => /^(answer|response)$/.test(h));
  const alternativeCol = headers.findIndex((h) => /alternative/.test(h));
  if (questionCol < 0 || answerCol < 0) return [];

  const parsed: ParsedAnswer[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const title = row[questionCol] ?? '';
    const answer = row[answerCol] ?? '';
    if (!title || !answer) continue;
    const alternatives = alternativeCol >= 0 ? splitAlternatives(row[alternativeCol] ?? '') : [];
    parsed.push({ title, questionVariants: [title, ...alternatives], answer });
  }
  return parsed;
}

/** Parse labeled question/answer blocks, or a table with Question / Answer headers. */
export function parseAnswerBankText(text: string): ParsedAnswer[] {
  const lines = text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const tableEntries = parseTable(lines);
  if (tableEntries.length) return tableEntries;

  const entries: ParsedAnswer[] = [];
  let current: { title: string; variants: string[]; answerLines: string[] } | null = null;
  let section: 'question' | 'answer' | 'alternative' | null = null;
  const save = () => {
    if (!current) return;
    const title = clean(current.title);
    const answer = clean(current.answerLines.join(' '));
    if (title && answer) {
      const variants = [...new Set([title, ...current.variants.map(clean)].filter(Boolean))];
      entries.push({ title, questionVariants: variants, answer });
    }
  };

  for (const line of lines) {
    const question = line.match(/^(?:[-*•]\s*)?(?:question|q)(?:\s*\d+)?\s*[:.)-]\s*(.*)$/i);
    if (question) {
      save();
      current = { title: question[1], variants: [], answerLines: [] };
      section = 'question';
      continue;
    }

    const answer = line.match(/^(?:answer|response|a)(?:\s*\d+)?\s*[:.)-]\s*(.*)$/i);
    if (answer && current) {
      section = 'answer';
      if (answer[1]) current.answerLines.push(answer[1]);
      continue;
    }

    const alternative = line.match(/^(?:alternative(?:\s+(?:wording|wordings|questions?))?|variants?|also asked as)\s*[:.)-]\s*(.*)$/i);
    if (alternative && current) {
      section = 'alternative';
      current.variants.push(...splitAlternatives(alternative[1]));
      continue;
    }

    if (!current) continue;
    if (section === 'question') current.title += ` ${line}`;
    else if (section === 'answer') current.answerLines.push(line);
    else if (section === 'alternative') current.variants.push(line);
  }
  save();
  return entries;
}

/** Extract the main document.xml text from a DOCX ZIP using browser APIs only. */
export async function extractTextFromDOCX(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('This DOCX file is not a valid Word document.');

  const entryCount = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < entryCount; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name !== 'word/document.xml') continue;

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(start, start + compressedSize);
    let xmlBytes: Uint8Array;
    if (method === 0) xmlBytes = compressed;
    else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      xmlBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error('This DOCX uses an unsupported compression format.');

    const xml = new DOMParser().parseFromString(decoder.decode(xmlBytes), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('Could not read the Word document content.');
    const body = xml.getElementsByTagNameNS('*', 'body')[0];
    if (!body) throw new Error('The Word document has no readable content.');
    const output: string[] = [];
    for (const child of Array.from(body.children)) {
      if (child.localName === 'p') {
        const line = Array.from(child.getElementsByTagNameNS('*', 't')).map((node) => node.textContent ?? '').join('');
        if (line.trim()) output.push(line);
      } else if (child.localName === 'tbl') {
        for (const row of Array.from(child.getElementsByTagNameNS('*', 'tr'))) {
          const cells = Array.from(row.children).filter((element) => element.localName === 'tc').map((cell) =>
            Array.from(cell.getElementsByTagNameNS('*', 't')).map((node) => node.textContent ?? '').join(' ').trim()
          );
          if (cells.some(Boolean)) output.push(cells.join(' | '));
        }
      }
    }
    return output.join('\n');
  }
  throw new Error('The Word document does not contain document text.');
}

export function createAnswerEntries(parsed: ParsedAnswer[]): AnswerEntry[] {
  return parsed.map((entry) => ({
    id: `ans_import_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`,
    title: entry.title,
    questionVariants: entry.questionVariants,
    answer: entry.answer,
    tags: ['imported'],
    usageCount: 0,
  }));
}
