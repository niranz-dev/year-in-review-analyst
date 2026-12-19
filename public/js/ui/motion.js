/** Movement: numbers count up and charts grow as they come into view. */

const MOVING = '.count, .bars, .line-chart, .year-map, .year-strip';
const WAIT_MS = 120;      // gives the eye time to arrive before anything moves
const COUNT_MS = 1000;

/** "1,240 hours" is a number that moves and words that stay: at 0.5 it reads "620 hours". */
export function counting(text) {
  const found = /\d[\d,]*(?:\.(\d+))?/.exec(text);
  if (!found) return () => text;
  const [number, decimals = ''] = found;
  const { format } = new Intl.NumberFormat('en-IN', {
    useGrouping: number.includes(','), minimumFractionDigits: decimals.length, maximumFractionDigits: decimals.length,
  });
  const value = Number(number.replaceAll(',', ''));
  const before = text.slice(0, found.index);
  const after = text.slice(found.index + number.length);
  return (progress) => `${before}${format(value * progress)}${after}`;
}

export const prefersStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t) => 1 - (1 - t) ** 3;

/**
 * The real number stays in the page, for screen readers and for copying. The moving one is
 * drawn over it from data-count (see .counting in charts.css), so nothing around it shifts.
 */
function countUp(node) {
  if (node.classList.contains('counting')) return;
  const textAt = counting(node.textContent);
  const start = performance.now() + WAIT_MS;
  const frame = (now) => {
    const progress = Math.min(Math.max((now - start) / COUNT_MS, 0), 1);
    node.dataset.count = textAt(easeOut(progress));
    node.classList.toggle('counting', progress < 1);
    if (progress < 1) requestAnimationFrame(frame);
  };
  frame(start);
}

/** Charts move with CSS. Each column or row starts a little after the one before it. */
function grow(chart) {
  [...chart.children].forEach((child, i) => child.style.setProperty('--i', i));
  chart.classList.add('play');
}

const play = (node) => (node.matches('.count') ? countUp(node) : grow(node));

let observer;

/** Until it is scrolled to, a chart simply shows its finished state, so it is never blank. */
function playWhenSeen(node) {
  observer ??= new IntersectionObserver((changes) => {
    for (const { target, isIntersecting } of changes) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      play(target);
    }
  }, { rootMargin: '40px' });
  observer.observe(node);
}

function isOnScreen(node) {
  const { top, bottom } = node.getBoundingClientRect();
  return bottom > 0 && top < window.innerHeight;
}

/** Play every number and chart inside `root`: now if it is on screen, otherwise when it is. */
export function animate(root) {
  if (document.hidden || prefersStillness()) return;
  const nodes = [...root.querySelectorAll(MOVING)];
  nodes.forEach((node) => node.classList.remove('play'));
  const onScreen = nodes.map(isOnScreen);      // measured together, so the page is laid out once
  nodes.forEach((node, i) => (onScreen[i] ? play(node) : playWhenSeen(node)));
}
