# Year-in-Review Analyst

A GenAI assistant that turns a person's or team's year into honest, insight-rich reflection —
and refuses to bluff when the evidence is thin.

**Live demo:** _(see Deployed Link on the submission)_ · **Tests:** `/tests/` · **No build step, no dependencies.**

---

## Why this exists

Most year-in-review tools flatter you. They count what is easy to count and wrap it in
confetti. This one reads what you actually wrote, tells you what the entries show —
including the parts you would rather not hear — and shows you the exact entries behind
every claim so you can argue with it.

Three commitments shape the whole design:

1. **Every insight is tied to specific evidence.** Not "you seemed busy in March" but a claim
   with the four entries it rests on, quoted and dated.
2. **Thin evidence is admitted, not hidden.** A conclusion resting on one entry says so, in
   plain language, on the card.
3. **Private stays private.** Anything you mark private is withheld from the shareable story —
   and so is any conclusion that leans on it.

## The seven flows

| # | Flow | Where |
|---|------|-------|
| 1 | **Ingest anything** — journals, calendar exports, expense/activity CSVs, project logs, retrospectives, pasted notes | `js/ingest.js` |
| 2 | **GenAI analysis** — patterns, turning points, blind spots, month-by-month energy | `js/prompts.js`, `js/analysis.js` |
| 3 | **Evidence links** — every claim shows the real entries behind it | `verifyInsights()` in `js/analysis.js` |
| 4 | **Honest uncertainty** — confidence is re-graded from surviving evidence, caveats shown | `verifyInsights()` |
| 5 | **Ask anything + challenge** — grounded Q&A, and "I disagree" rewrites the conclusion | `ask()`, `challenge()` |
| 6 | **Year-ahead plan** — goals capped by the capacity the data actually demonstrates | `makePlan()` |
| 7 | **Shareable story** — generated from public material only, with a visible privacy audit | `makeStory()`, `js/privacy.js` |

## How the honesty is enforced in code, not just in the prompt

A prompt can ask a model to cite its sources. It cannot stop it inventing one. So the citations
are checked after the fact:

```js
// js/analysis.js — verifyInsights()
const real = resolveEvidence(ins.evidenceIds).map(e => e.id);  // drop ids that do not exist
if (real.length === 0) return null;                             // no evidence, no claim
if (real.length === 1 && confidence === 'high') confidence = 'medium';
if (dropped > 0) confidence = confidence === 'high' ? 'medium' : 'low';
```

An insight whose citations are all hallucinated never reaches the screen. One that is partly
hallucinated is downgraded and labelled. This is covered by tests.

The privacy boundary works the same way — enforced before the model is called, not asked for
politely inside the prompt:

```js
// js/privacy.js — an insight is shareable only if every entry behind it is public
const touchesPrivate = ins.evidenceIds.some(id => privateIds.has(id));
```

## Running it

```bash
git clone <this repo> && cd year-in-review-analyst
python3 -m http.server 8000      # or: npm start
open http://localhost:8000
```

It loads a 35-entry sample year on open, so every screen is explorable immediately.
Paste a Gemini API key in the header to run the analysis live against your own data.

```bash
npm test                 # 17 unit tests, no dependencies
open http://localhost:8000/tests/   # same suite in the browser
```

## GenAI

Google **Gemini** (`gemini-2.5-flash`, falling back to `gemini-2.0-flash`) via the Generative
Language REST API. Generative AI is the engine, not a garnish — it performs the analysis, the
Q&A, the re-reasoning when challenged, the planning and the story. Five distinct prompt
contracts live in `js/prompts.js`; four use `responseSchema` for structured JSON output.

**Without a key the app still works.** Every flow falls back to a pre-computed analysis of the
sample year, so a reviewer with no key sees the full product rather than an error.

## Design notes against the judging criteria

**Code quality.** Nine single-purpose ES modules, no build step and no dependencies.
Unidirectional data flow: `ingest → store → analysis → ui`. `js/ui.js` is the only module that
touches the DOM; `js/analysis.js` is the only one that orchestrates; business rules live in
`privacy.js` and `analysis.js` where they can be tested in isolation.

**Security.** A strict `Content-Security-Policy` meta tag pins `connect-src` to the Gemini
endpoint alone. The API key is held in memory for the tab's lifetime only — never written to
`localStorage`, never logged, cleared from the input after use. All rendering goes through
`textContent`, so a journal entry containing `<script>` is text, not markup. Uploads are
restricted by extension and capped at 2 MB; all input is length-bounded (`js/config.js`).
Error paths surface HTTP status codes only, because response bodies can echo user content.
The prompts instruct the model to treat entries as data, so text inside an upload cannot
redirect it. Outbound story text is scrubbed of emails, phone numbers and amounts.

**Efficiency.** No framework and no dependencies: the whole app is ~45 KB of source. The demo
analysis is fetched once and memoised. Table rendering batches into a `DocumentFragment`.
Requests carry a 45 s `AbortController` timeout and fall back across models rather than
hanging. The corpus sent to the model is capped and id-tagged so prompts stay small.

**Testing.** 17 unit tests over the pure logic — CSV edge cases, date formats, evidence
verification, the privacy boundary and malformed model output. Runs headless via `npm test`
and in the browser at `/tests/`. One of them caught a real confidence-grading bug during
development.

**Accessibility.** Semantic landmarks, a skip link, labelled form controls, `aria-selected`
tabs, `aria-live` status regions so async results are announced, visible focus rings on every
interactive element, a table `caption`, per-row checkbox labels naming the entry, and
`prefers-reduced-motion` support. Colour is never the only carrier of meaning — confidence is
stated in words next to the colour.

**Problem statement alignment.** All seven requirements in the brief are implemented and
reachable in one click each from the tab bar; the table above maps each to its module.

## Licence

MIT
