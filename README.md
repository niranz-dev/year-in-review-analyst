# YearLens

A Year-in-Review Analyst that reads your year honestly. Bring journals, calendar exports, expense CSVs, project logs or retrospectives. Gemini finds the patterns, turning points and blind spots, and **every conclusion is checked against your own entries before you see it**.

**Live app:** https://year-in-review-analyst.wrk-niranjan.workers.dev  
**Demo video (2 minutes):** https://yearlens-demo.wrk-niranjan.workers.dev

**Test login:** username `promptraipur`, password `raipur@2026`. Both are already filled in, so just press **Sign in**. No API key is needed.

- **A short tour** points at each control on your first visit and says what it is for. **Take the tour** replays it.
- **Demo data** is already loaded. Open any tab and Gemini writes the result live, usually within ten seconds.
- **Your data:** press **Upload**. The dialog shows how each kind of file should look, with sample files to download or try in one click. Your data is kept apart from the demo, and nothing goes to Gemini until you press the button.

## Chosen vertical

**Year-in-Review Analyst.** The user is someone at the end of a year with scattered records: notes, a calendar, a few CSVs, two retros. They want to know what really happened, argue with the answer, plan the next year realistically, and share a version that leaves out what is private.

## Approach and logic

A prompt can ask a model to cite its sources. It cannot stop the model inventing one. So this app treats everything Gemini returns as a claim to be checked:

1. **Every entry gets an id.** Gemini must cite ids for each conclusion.
2. **The server looks every id up.** Invented ids are removed. A conclusion with nothing real behind it is rejected, and the app shows how many were.
3. **Confidence is lowered to match the evidence that survives.** One entry can never support "high confidence", and thin evidence is stated in plain words on the card.
4. **Privacy is enforced before the model is called.** Private entries, and any conclusion that cites one, are removed in the browser and again on the server, so they are never in the prompt that writes the shareable story.

The rules live in [`public/shared/evidence.js`](public/shared/evidence.js) and [`public/shared/privacy.js`](public/shared/privacy.js), and the tests cover each of them.

## How the solution works

| The brief asks for | In the app | Code |
|---|---|---|
| Make sense of whatever the user brings | Reads TXT, Markdown, CSV, JSON and `.ics`, finds dates in many formats, and merges everything into one timeline. Every source can be opened to see its numbers by month. The **Entries** tab lists what was read, what was not, and why | `public/js/ingest.js`, `dates.js`, `summary.js`, `ui/explorer.js`, `ui/entries.js` |
| Patterns, turning points and blind spots | **Insights** tab, with a month-by-month energy chart | `server/tasks.js` → `analyse` |
| Every insight tied to specific evidence | Each card quotes the dated entries behind it | `public/shared/evidence.js` |
| A plain admission when evidence is thin | Anything below high confidence says why on the card, and the app counts the conclusions it rejected | `public/shared/evidence.js` |
| Ask anything about the year | **Ask anything** tab. Follow-up questions work, and each answer lists the entries it used | `ask` |
| Challenge or reshape conclusions | "I disagree with this" makes Gemini rethink, and the card records what changed | `challenge` |
| A realistic plan for the year ahead | **Year ahead** tab: goals sized to the pace the data shows, what could derail them, and what to drop | `plan` |
| A shareable story without private items | **Share** tab, with a privacy check listing what was left out | `story`, `public/shared/privacy.js` |

```
public/          the page: HTML, CSS and small JavaScript modules, no framework and no build step
public/js/       app.js starts the page, features/ runs each part of it, ui/ draws it
public/shared/   evidence, privacy and size rules, used by both the browser and the server
server/          Cloudflare Worker: signs visitors in, checks each request, calls Gemini, checks the answer
tests/           100 tests using Node's built-in test runner
```

**Generative AI:** Google Gemini, called live through OpenRouter for all five tasks: analyse, ask, challenge, plan and story. Gemini 3.6 Flash is the default. **GenAI powered** in the header shows the real state of the connection and lets anyone switch to Gemini 3.8 Flash or 3.5 Flash-Lite. If the chosen model is unavailable another takes over, and the page names the one that answered. Nothing is pre-written. If Gemini does not answer, the app says so instead of showing a substitute.

**Hosting:** Cloudflare Workers. The API key is stored there as a secret and never reaches the browser or this repository.

### Run it yourself

You need Node 22 or later and an [OpenRouter](https://openrouter.ai) key.

```bash
cat > .env <<END
OPENROUTER_API_KEY=your-key
LOGIN_USER=choose-a-username
LOGIN_PASSWORD=choose-a-password
SESSION_KEY=$(openssl rand -hex 32)
END
npm start          # http://localhost:8787
npm test           # no network or key needed
```

## Assumptions

- **One person or team, one browser.** Entries and results are saved in the browser's local storage, so a refresh does not lose them. There is one shared test login, no sign-up and no database. The server does not store entries or answers.
- **Private means private from the story, not from the analysis.** Private entries still inform what you see yourself. Entries are sent to Gemini, through OpenRouter, when you ask for a result, using only hosts that do not keep or train on them.
- **A conclusion can be influenced by a private entry without citing it.** The app cannot detect that, so it asks you to read the story before sharing it.
- **Notes with no date are kept,** placed at 1 July, and you are told how many there were.
- **Text inside an entry is data.** The prompts tell Gemini to ignore instructions found there.

## Quality notes

- **Security:** every AI call needs a sign-in that the server checks itself, using a signed cookie that page scripts cannot read. Sign-in attempts have a lower limit of their own, and the API answers only this site's own pages. The test login is public on purpose, so that judges can get in; the server checks it against its own secrets. Strict Content Security Policy, all text rendered as text and never as HTML, every request validated and size-limited, an exact limit of 30 requests a minute and 300 an hour for each visitor, cross-site calls refused, instructions kept apart from user text in every prompt, and personal text kept out of logs.
- **Efficiency:** no framework or dependencies. The page's small modules are fetched side by side, not in a chain. Summaries are worked out once for each version of the data and reused, and changes made together are saved once. The same analysis never runs twice at the same time. Cloudflare serves and compresses the page files without running our code. Results arrive in about 5 to 10 seconds. Switching one entry to private updates one row, not the whole table.
- **Testing:** `npm test` covers sign-in, file parsing, evidence and privacy rules, all five tasks, the API checks, and what happens when data changes while Gemini is working. Gemini is replaced by a stand-in in tests only.
- **Accessibility:** keyboard-operable tabs and tour, labelled controls, announced status messages, text contrast of at least 4.5:1, and a table for every value in the energy chart. While numbers count up, screen readers are given the real figure, and all movement is off for people who ask their device for less of it.

Poppins font by the Poppins Project Authors, [SIL Open Font License](public/fonts/OFL.txt). Code: MIT.
