// The scrolling banner at the top of the studio pages. It picks its season by date, so nothing needs
// editing: the Chinese New Year window from its launch until the Lantern Festival, Little kitchen the
// rest of the year (that one is written in the page, so it shows even before this script runs).
import { CNY_OPENS, CNY_CLOSES } from '/js/seasons.js';

const SEASONS = [
  {
    from: CNY_OPENS,
    until: CNY_CLOSES,
    theme: 'cny',
    href: '/cny2027/',
    label: 'Cut a paper-cut for the MYDES window. Window flowers for the Year of the Goat.',
    lines: ['Window flowers for the Year of the Goat', 'One window, cut by everyone', 'Every paper-cut carries a wish', '新年快乐 Happy New Year'],
    cta: 'Cut yours'
  }
];
// Little kitchen's 3D library is large, so it is fetched quietly once the page has loaded.
const KITCHEN = { prefetch: ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'] };

const bar = document.querySelector('.announce');
if (bar) {
  const now = new Date();
  const season = SEASONS.find((s) => now >= s.from && now < s.until) || KITCHEN;
  const track = bar.querySelector('.announce-track');
  if (season.theme) {
    bar.classList.add(season.theme);
    bar.href = season.href;
    bar.setAttribute('aria-label', season.label);
    track.replaceChildren(...season.lines.flatMap((text, i) => {
      const span = document.createElement('span');
      span.textContent = text;
      if (i === 0) span.className = 'hl';
      return [span, document.createElement('i')];
    }));
    bar.querySelector('.announce-cta').firstChild.textContent = `${season.cta} `;
  }
  // Repeat the message enough times to fill wide screens, then scroll it endlessly.
  track.innerHTML = track.innerHTML.repeat(4);
  track.append(...[...track.children].map((n) => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
  if (season.prefetch) prefetch(season.prefetch);
}

// Low-priority downloads into the browser cache, after the page has loaded and gone quiet.
// Skipped when the visitor saves data or is on a slow connection.
function prefetch(urls) {
  const net = navigator.connection;
  if (net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ''))) return;
  const go = () => urls.forEach((href) => {
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.href = href;
    l.crossOrigin = 'anonymous'; // the tree loads these as modules, which are fetched the same way
    document.head.append(l);
  });
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 1500));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}
