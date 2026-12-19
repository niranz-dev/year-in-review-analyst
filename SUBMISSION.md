# Hack2skill submission — paste-ready

## Public GitHub Repository Link
https://github.com/niranz-dev/year-in-review-analyst

## Deployed Link
https://niranz-dev.github.io/year-in-review-analyst/

## Describe the changes/updates made in the deployed version
Full working build of the Year-in-Review Analyst, deployed as a static site with no build step.

All seven requirements of the brief are implemented and reachable in one click each:
(1) ingest of mixed formats - journals, calendar exports, expense/activity CSVs, project logs,
retrospectives, pasted notes - normalised into one timeline; (2) Gemini analysis producing
patterns, turning points, blind spots and month-by-month energy; (3) every insight linked to
the specific entries behind it; (4) thin evidence admitted in plain language with confidence
re-graded in code; (5) grounded ask-anything Q&A plus an "I disagree" control that makes the
model re-reason and records how its view moved; (6) a year-ahead plan capped by the capacity
the data actually shows; (7) a shareable story generated from public entries only, with a
visible privacy audit.

Every feature makes a real Gemini API call - there is no mock mode, cached response or
hardcoded output anywhere in the repository. A 35-entry sample year ships as INPUT to analyse
so all seven flows can be exercised immediately, but every insight, answer, plan and story is
generated live. Paste a Gemini key in the header to run it; a free key takes thirty seconds at
aistudio.google.com/apikey.
21 unit tests ship with it at /tests/, and the deployed page scores 100 for Accessibility
and 100 for Best Practices in Lighthouse.

## Mention the Gen AI services utilized in the submission, and where did you utilize it?
Google Gemini (gemini-2.5-flash, with gemini-2.0-flash as fallback) via the Generative
Language REST API, called directly from the browser with a user-supplied key.

Generative AI is the engine of the product, not a garnish. Five distinct prompt contracts in
js/prompts.js drive five different jobs: (a) analysing the whole year into patterns, turning
points and blind spots with per-insight confidence and cited entry ids; (b) answering free-form
questions grounded in the user's own entries; (c) re-reasoning a conclusion when the user
challenges it, including overturning its own earlier claim; (d) generating the year-ahead plan
bounded by observed capacity; (e) writing the shareable story from public material only.
Four of the five use responseSchema for structured JSON output.

Gemini's citations are then verified in code: entry ids the model invented are dropped and
confidence is downgraded, so "tied to specific evidence" is enforced rather than trusted.

Claude Code (Opus) was used as the development assistant to build the application.
