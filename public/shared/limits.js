/** Limits shared by the browser and the server, so both reject the same things. */
export const LIMITS = Object.freeze({
  maxFileBytes: 2 * 1024 * 1024,
  maxFiles: 12,
  maxEntries: 1500,
  maxEntryChars: 2000,
  maxPasteChars: 200_000,
  maxQuestionChars: 1000,
  citationsPerInsight: 4,
});

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
