/**
 * Normalises anything the user brings - journal text, calendar exports, CSVs,
 * project logs, JSON retrospectives - into one Entry shape:
 *   {id, date:'YYYY-MM-DD', source, kind, text, private:false}
 */
import { LIMITS, ALLOWED_EXT } from './config.js';

let seq = 0;
const nextId = () => `e${(++seq).toString().padStart(3, '0')}`;

/**
 * Restart entry numbering. Must be called whenever the timeline is replaced, or ids drift
 * out of step with the citations in any analysis already on screen.
 */
export const resetIds = () => { seq = 0; };

const ISO = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/;
const DMY = /\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/;

/** Pull a date out of free text; fall back to the midpoint of the year so nothing is lost. */
export function findDate(text, fallback = '2026-07-01') {
  const iso = ISO.exec(text);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const dmy = DMY.exec(text);
  if (dmy) {
    // Day-first, unless the second number cannot be a month (US-style exports).
    const [day, month] = Number(dmy[2]) > 12 ? [dmy[2], dmy[1]] : [dmy[1], dmy[2]];
    return `${dmy[3]}-${pad(month)}-${pad(day)}`;
  }
  return fallback;
}
const pad = (n) => String(n).padStart(2, '0');

export function makeEntry({ date, source, kind, text }) {
  return {
    id: nextId(),
    date: date || findDate(text),
    source: source || 'notes',
    kind: kind || 'note',
    text: String(text).trim().slice(0, LIMITS.maxEntryChars),
    private: false,
  };
}

/** Minimal RFC-4180-ish CSV reader: handles quoted fields and embedded commas. */
export function parseCsvRows(raw) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (inQuotes) {
      if (c === '"') { if (raw[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Turn a CSV into entries by finding the date-ish column and folding the rest into prose. */
export function fromCsv(raw, source) {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim());
  const dateCol = header.findIndex((h) => /date|day|when|start|month/i.test(h));
  return rows.slice(1).map((cells) => {
    const parts = header
      .map((h, i) => (i === dateCol || !cells[i]?.trim() ? null : `${h}: ${cells[i].trim()}`))
      .filter(Boolean);
    return makeEntry({
      date: dateCol >= 0 ? findDate(cells[dateCol] || '') : undefined,
      source, kind: 'record', text: parts.join(' · '),
    });
  });
}

export function fromJson(raw, source) {
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  const list = Array.isArray(data) ? data : Array.isArray(data.entries) ? data.entries : [data];
  return list.map((o) => {
    if (typeof o === 'string') return makeEntry({ source, text: o });
    const date = o.date || o.day || o.when || o.start;
    const text = o.text || o.note || o.summary || o.title || o.description
      || Object.entries(o).filter(([k]) => k !== 'date').map(([k, v]) => `${k}: ${v}`).join(' · ');
    const entry = makeEntry({ date: date ? findDate(String(date)) : undefined, source: o.source || source, kind: o.kind || 'record', text });
    return o.private ? { ...entry, private: true } : entry;
  });
}

/** iCalendar export (Google, Apple, Outlook): one entry per event. */
export function fromIcs(raw, source) {
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');   // RFC 5545 folds long lines
  const field = (block, name) => {
    const hit = block.match(new RegExp(`^${name}[^:\\n]*:(.*)$`, 'm'));
    return hit ? hit[1].replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim() : '';
  };
  return unfolded.split('BEGIN:VEVENT').slice(1).flatMap((block) => {
    const d = /^(\d{4})(\d{2})(\d{2})/.exec(field(block, 'DTSTART'));
    const text = [field(block, 'SUMMARY'), field(block, 'DESCRIPTION')].filter(Boolean).join(' — ');
    return text ? [makeEntry({ date: d ? d.slice(1).join('-') : undefined, source, kind: 'event', text })] : [];
  });
}

/** Journals and logs: split on blank lines, or on lines that open with a date. */
export function fromText(raw, source) {
  const blocks = raw.split(/\n\s*\n/).flatMap((b) =>
    b.split(/\n(?=\s*(?:20\d{2}[-/]\d|\d{1,2}[-/]\d{1,2}[-/]20\d{2}|[-*]\s))/));
  return blocks
    .map((b) => b.replace(/^[-*]\s*/, '').trim())
    .filter((b) => b.length > 8)
    .map((text) => makeEntry({ source, kind: 'note', text }));
}

export function extensionOf(name = '') {
  return name.split('.').pop().toLowerCase();
}

/** Route a file to the right parser. Rejects unknown types and oversized files. */
export async function ingestFile(file) {
  const ext = extensionOf(file.name);
  if (!ALLOWED_EXT.includes(ext)) throw new Error(`${file.name}: unsupported type .${ext}`);
  if (file.size > LIMITS.maxFileBytes) throw new Error(`${file.name}: larger than 2 MB`);
  const raw = await file.text();
  const source = file.name;
  if (ext === 'csv') return fromCsv(raw, source);
  if (ext === 'json') return fromJson(raw, source);
  if (ext === 'ics') return fromIcs(raw, source);
  return fromText(raw, source);
}

/** A one-line read on coverage, used to set expectations before any analysis runs. */
export function describe(entries) {
  if (!entries.length) return { line: 'Nothing loaded yet.', months: 0 };
  const months = new Set(entries.map((e) => e.date.slice(0, 7)));
  const sources = new Set(entries.map((e) => e.source));
  return {
    months: months.size,
    line: `${entries.length} entries · ${sources.size} source${sources.size > 1 ? 's' : ''} · `
        + `${months.size} of 12 months covered`
        + (months.size < 6 ? ' — sparse, so expect hedged conclusions.' : '.'),
  };
}
