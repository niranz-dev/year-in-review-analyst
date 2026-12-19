/** Short builders so each test shows only what matters to it. */
export const entry = (n, extra = {}) => ({
  id: `e${String(n).padStart(3, '0')}`, date: '2026-03-14', source: 'journal', text: `Entry number ${n}`, private: false, ...extra,
});

export const insight = (evidenceIds, extra = {}) => ({
  title: 'A conclusion', detail: 'Some detail.', kind: 'pattern', confidence: 'high', thinEvidence: '', evidenceIds, ...extra,
});
