# Year-in-Review Analyst

A GenAI assistant that turns a person's or team's year into honest, insight-rich reflection —
and refuses to bluff when the evidence is thin.

**Live:** https://niranz-dev.github.io/year-in-review-analyst/

**No build step · no dependencies · 25 unit tests · Lighthouse Accessibility 100 / Best Practices 100**

---

## 1. Chosen vertical

**Year-in-Review Analyst** (Warm-up Challenge).

The persona is someone at the end of a working year holding a pile of unstructured residue —
journal notes, a calendar export, an expenses CSV, project logs, two retrospectives — who wants
to know what actually happened, not a flattering montage. They want to interrogate the
conclusions, push back on the ones that feel wrong, turn what survives into a plan they will
actually keep, and share a version of the story that leaves out the parts that are nobody
else's business.

## 2. Approach and logic

Most year-in-review tools count what is easy to count and wrap it in confetti. The design
premise here is the opposite: **an insight is worthless unless you can see what it rests on and
how much to trust it.** Three commitments follow from that, and they shaped every module.

**Every insight is tied to specific evidence.** Not "you seemed busy in March" but a claim with
the dated entries behind it, quoted on the card.

**Thin evidence is admitted, not hidden.** A conclusion resting on one entry says so in plain
language and is graded `low`.

**Private stays private.** Anything marked private is withheld from the shareable story — and so
is any conclusion that leans on it.

### The key decision: honesty is enforced in code, not asked for in the prompt

A prompt can *ask* a model to cite its sources. It cannot *stop* it inventing one. So the model's
citations are treated as untrusted input and verified after the fact:

```js
// js/analysis.js — verifyInsights()
const real = resolveEvidence(ins.evidenceIds).map(e => e.id);  // drop ids that do not exist
if (real.length === 0) return null;                            // no evidence, no claim
if (real.length === 1 && confidence === 'high') confidence = 'medium';
if (dropped > 0) confidence = confidence === 'high' ? 'medium' : 'low';
```

An insight whose citations are entirely hallucinated never reaches the screen. One that is
partly hallucinated is downgraded and labelled. The privacy boundary works the same way —
enforced before the story call is made. Private entries are
never in that prompt, and a conclusion citing one is dropped first:

```js
// js/privacy.js — shareable only if every entry behind it is public
const touchesPrivate = ins.evidenceIds.some(id => privateIds.has(id));
```

This is the difference between a product that *claims* to be grounded and one that *is*.

## 3. How the solution works

```
ingest.js ──▶ store.js ──▶ analysis.js ──▶ ui.js
 (parse)      (state)      (Gemini +        (render)
                            verification)
```

Data flows one way. `js/ui.js` is the only module that touches the DOM, `js/analysis.js` the only
one that orchestrates, and the rules that matter live in `privacy.js` and `analysis.js` where
they can be tested without a browser.

| # | Flow | Implementation |
|---|------|----------------|
| 1 | **Ingest anything** — journals, calendar exports (`.ics` or CSV), expense/activity CSVs, project logs, retrospectives, pasted notes, normalised into one timeline | `js/ingest.js` |
| 2 | **GenAI analysis** — patterns, turning points, blind spots, month-by-month energy | `js/prompts.js`, `analyseYear()` |
| 3 | **Evidence links** — every claim shows the real entries behind it | `verifyInsights()` |
| 4 | **Honest uncertainty** — confidence re-graded from surviving evidence, caveats shown | `verifyInsights()` |
| 5 | **Ask anything + challenge** — grounded Q&A, and "I disagree" makes the model re-reason | `ask()`, `challenge()` |
| 6 | **Year-ahead plan** — goals capped by the capacity the data demonstrates | `makePlan()` |
| 7 | **Shareable story** — public material only, with a visible privacy audit | `makeStory()`, `privacy.js` |

### Running it

```bash
python3 -m http.server 8000      # or: npm start
open http://localhost:8000
```

**Evaluators: paste a Gemini API key in the header first.** Every feature makes a real
model call — nothing is canned, so nothing runs without one. A free key takes about thirty
seconds at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

A 35-entry sample year (`data/sample-year.json`) loads on open as *input* to analyse, so you can
exercise all seven flows immediately without writing a journal first. Replace it with your own
files at any time — it is sample input, never sample output.

```bash
npm test                              # 25 unit tests, no dependencies
open http://localhost:8000/tests/     # same suite in the browser
```

### GenAI

Google **Gemini** (`gemini-3.6-flash`, falling back to `gemini-3.5-flash-lite` and `gemini-flash-latest`) via the Generative
Language REST API. Generative AI is the engine, not a garnish: five distinct prompt contracts in
`js/prompts.js` drive the analysis, the Q&A, the re-reasoning when challenged, the planning and
the story. Three use `responseSchema` for structured JSON.

## 4. Assumptions made

1. **A Gemini API key is required, by design.** There is deliberately no offline or
   pre-computed path: a canned answer dressed up as model output would misrepresent what the
   product does. Without a key the app says so plainly and stops. A free key takes about
   thirty seconds at aistudio.google.com/apikey.
2. **A single user's year, held client-side.** No backend, no accounts, no database. Entries
   never leave the browser except as prompt content sent to Gemini, which keeps the privacy
   story simple and honest.
3. **"Private" means private from the shared story, not from the analysis.** Private entries
   still inform the insights the user sees themselves — hiding them would make the analysis
   wrong. They are excluded only at the sharing boundary.
4. **Undated material is kept, not dropped.** An entry with no parseable date is assigned a
   mid-year fallback rather than discarded, because losing data silently is worse than placing
   it imprecisely.
5. **Model output is untrusted input.** Cited ids, JSON shape and confidence claims are all
   verified or repaired before display.
6. **English-language input**, and a year that fits comfortably in one prompt; the corpus
   builder caps size and tells the model when its view is partial.

## 5. Notes against the evaluation criteria

**Code quality.** Nine single-purpose ES modules, no build step, no dependencies,
unidirectional data flow, every state mutation behind a named action in `store.js`.

**Security.** A strict `Content-Security-Policy` pins `connect-src` to the Gemini endpoint
alone. The API key lives in memory for the tab's lifetime only — never in `localStorage`, never
logged, cleared from the DOM after use. All rendering goes through `textContent`, so a journal
entry containing `<script>` is text, not markup. Uploads are extension-restricted and capped at
2 MB; all input is length-bounded. Error paths surface HTTP status codes only, because response
bodies can echo user content. Prompts instruct the model to treat entries as data, so text
inside an upload cannot redirect it. Outbound story text is scrubbed of emails, phone numbers
and amounts.

**Efficiency.** ~67 KB of source, no framework. Table rendering
batches into a `DocumentFragment`; toggling one row's privacy updates that row rather than
re-rendering the table; requests carry a 90 s `AbortController` timeout and fall back across
models rather than hanging.

**Testing.** 25 unit tests over the pure logic — CSV edge cases, date formats, evidence
verification, the privacy boundary, malformed model output, with regression tests locking
in bugs found during a self-review pass. Headless via `npm test`, in-browser at `/tests/`.

**Accessibility.** Lighthouse 100. Full WAI-ARIA tab pattern (`tablist`/`tab`/`tabpanel`,
roving `tabindex`, arrow/Home/End keys), semantic landmarks, skip link, labelled controls,
`aria-live` regions so async results are announced, `aria-busy` on pending actions, visible
focus rings, table caption, per-row checkbox labels naming the entry, and
`prefers-reduced-motion`. Confidence is stated in words as well as colour. The challenge
control is an inline labelled form, not a `window.prompt()`.

**Problem statement alignment.** All seven requirements in the brief are implemented and
reachable in one click each; the table in §3 maps each to its module.

## Licence

MIT
