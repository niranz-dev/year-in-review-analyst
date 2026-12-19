/**
 * Turns whatever the user brings into one entry shape: {date, source, text, private, undated}.
 * Handles journals, project logs, retrospectives, CSV and calendar exports, and JSON.
 */
import { findDate } from './dates.js';
import { LIMITS } from '../shared/limits.js';

/** Entries with no date are kept, flagged, and placed mid-year rather than silently dropped. */
function makeEntry({ date, source, text, isPrivate = false }) {
  return {
    date: date ?? `${new Date().getFullYear()}-07-01`,
    undated: !date,
    source,
    text: text.trim().slice(0, LIMITS.maxEntryChars),
    private: isPrivate,
  };
}

/** CSV reader that respects quotes and works out whether the file uses commas, semicolons or tabs. */
export function parseCsv(raw) {
  const text = raw.replace(/^\uFEFF/, '');
  const header = text.split('\n', 1)[0];
  const [delimiter] = [',', ';', '\t'].sort((a, b) => header.split(b).length - header.split(a).length);

  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const endField = () => { row.push(field.trim()); field = ''; };
  const endRow = () => { endField(); rows.push(row); row = []; };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (quoted) field += char;
    else if (char === delimiter) endField();
    else if (char === '\n') endRow();
    else if (char !== '\r') field += char;
  }
  if (field || row.length) endRow();
  return rows.filter((cells) => cells.some(Boolean));
}

export function fromCsv(raw, source) {
  const [header, ...rows] = parseCsv(raw);
  if (!rows.length) return [];
  const dateColumn = header.findIndex((name) => /date|day|when|start|month|time/i.test(name));
  return rows.map((cells) => {
    const facts = header.flatMap((name, i) => (i === dateColumn || !cells[i] ? [] : [`${name}: ${cells[i]}`]));
    return makeEntry({ date: findDate(cells[dateColumn] ?? '')?.iso, source, text: facts.join(' | ') });
  }).filter((entry) => entry.text);
}

export function fromJson(raw, source) {
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('it is not valid JSON'); }
  const list = [data, ...Object.values(data ?? {})].find(Array.isArray) ?? [data];
  return list.map((item) => {
    if (typeof item === 'string') return makeEntry({ date: findDate(item)?.iso, source, text: item });
    const when = item.date ?? item.day ?? item.when ?? item.start;
    const text = item.text ?? item.note ?? item.summary ?? item.title
      ?? Object.entries(item).filter(([, value]) => value !== when).map(([key, value]) => `${key}: ${value}`).join(' | ');
    return makeEntry({ date: findDate(String(when ?? ''))?.iso, source: item.source ?? source, text: String(text), isPrivate: item.private === true });
  });
}

/** iCalendar export (Google, Apple, Outlook): one entry per event. */
export function fromIcs(raw, source) {
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');   // RFC 5545 folds long lines
  const field = (event, name) => {
    const match = event.match(new RegExp(`^${name}[^:\\n]*:(.*)$`, 'm'));
    return match ? match[1].replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim() : '';
  };
  return unfolded.split('BEGIN:VEVENT').slice(1).map((event) => {
    const start = field(event, 'DTSTART').replace(/^(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3');
    const text = [field(event, 'SUMMARY'), field(event, 'DESCRIPTION')].filter(Boolean).join(' | ');
    return makeEntry({ date: findDate(start)?.iso, source, text });
  }).filter((entry) => entry.text);
}

/**
 * Journals and logs. A note ends at a blank line, a bullet or a line that opens with a date.
 * Notes with no date of their own take the last one above them, as under a dated heading.
 * Headings without a date, such as "# Journal", are titles rather than notes.
 */
export function fromText(raw, source) {
  const notes = [];
  let note = [];
  const endNote = () => { if (note.length) notes.push(note.join('\n')); note = []; };
  for (const line of raw.split(/\r?\n/)) {
    const content = line.replace(/^[\s#>*•-]+/, '');
    const date = findDate(content);
    const isTitle = /^\s*#/.test(line) && !date;
    if (!content || isTitle || date?.start === 0 || /^\s*[*•-]\s/.test(line)) endNote();
    if (content && !isTitle) note.push(content);
  }
  endNote();

  let latest;
  return notes.flatMap((text) => {
    const date = findDate(text);
    latest = date?.iso ?? latest;
    const body = date?.start === 0 ? text.slice(date.end).replace(/^[\s:,.|–—-]+/, '') : text;
    return /\w{3}/.test(body) ? [makeEntry({ date: latest, source, text: body })] : [];
  });
}

const READERS = { txt: fromText, md: fromText, log: fromText, csv: fromCsv, json: fromJson, ics: fromIcs };

async function readFile(file) {
  const read = READERS[file.name.split('.').pop().toLowerCase()];
  if (!read) throw new Error('this type is not supported');
  if (file.size > LIMITS.maxFileBytes) throw new Error('it is larger than 2 MB');
  const entries = read(await file.text(), file.name);
  if (!entries.length) throw new Error('we found no entries in it');
  return entries;
}

/** Read several files. One bad file does not stop the others: it is returned with the reason. */
export async function readFiles(files) {
  const results = await Promise.allSettled(files.map(readFile));
  return {
    entries: results.flatMap((r) => r.value ?? []),
    skipped: results.flatMap((r, i) => (r.reason ? [{ name: files[i].name, reason: r.reason.message }] : [])),
  };
}
