/**
 * Lists of entries are replaced, never edited in place, so anything worked out from one stays
 * true for as long as that list exists. Several places need the same answer, and this works it
 * out only once. The answer is forgotten together with its list.
 */
export function oncePerList(workOut) {
  const known = new WeakMap();
  return (list) => {
    if (!known.has(list)) known.set(list, workOut(list));
    return known.get(list);
  };
}
