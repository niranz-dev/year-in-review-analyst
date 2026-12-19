/** Finds dates in the many ways people and exports write them. */
import { MONTHS } from '../shared/limits.js';

const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const YEAR = '(20\\d{2})(?!\\d)';

const monthNumber = (name) => MONTHS.findIndex((m) => m.toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;

/** Most specific first. A month with no day is placed mid-month. */
const FORMATS = [
  [/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/, ([, y, m, d]) => [y, m, d]],
  // Day first, unless the second number cannot be a month (US-style exports).
  [/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})(?!\d)/, ([, a, b, y]) => (b > 12 ? [y, a, b] : [y, b, a])],
  [new RegExp(`\\b${DAY}\\s+${MONTH},?\\s+${YEAR}`, 'i'), ([, d, m, y]) => [y, monthNumber(m), d]],
  [new RegExp(`\\b${MONTH}\\s+${DAY},?\\s+${YEAR}`, 'i'), ([, m, d, y]) => [y, monthNumber(m), d]],
  [new RegExp(`\\b${MONTH},?\\s+${YEAR}`, 'i'), ([, m, y]) => [y, monthNumber(m), 15]],
  [/\b(20\d{2})-(\d{2})(?![\d-])/, ([, y, m]) => [y, m, 15]],
];

const pad = (n) => String(n).padStart(2, '0');

/** Returns {iso, start, end} for the first date in the text, or null. */
export function findDate(text) {
  for (const [pattern, read] of FORMATS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const [year, month, day] = read(match).map(Number);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    return { iso: `${year}-${pad(month)}-${pad(day)}`, start: match.index, end: match.index + match[0].length };
  }
  return null;
}
