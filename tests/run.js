/** Headless runner for the same suite the browser page uses. `npm test` */
import { suite } from './tests.js';

let pass = 0, fail = 0;
for (const { name, fn } of suite) {
  try { await fn(); pass++; console.log(`  ok   ${name}`); }
  catch (err) { fail++; console.error(`  FAIL ${name}\n       ${err.message.replace(/\n/g, '\n       ')}`); }
}
console.log(`\n${pass} passed, ${fail} failed, ${suite.length} total`);
process.exit(fail ? 1 : 0);
