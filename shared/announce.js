// The scrolling banner at the top of the studio pages. It follows the seasons on its own:
// the Christmas tree until 7 January, then the Chinese New Year window from its launch until the
// Lantern Festival. Outside those dates the banner removes itself, so nothing needs editing.
const SEASONS = [
  {
    until: new Date('2027-01-07T00:00:00+08:00'),
    // Christmas: the banner as written in the page. The tree's 3D library is large, so it is fetched
    // quietly once this page has loaded and the tree opens faster from the banner.
    prefetch: ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
      ...['environments/RoomEnvironment', 'postprocessing/EffectComposer', 'postprocessing/RenderPass',
        'postprocessing/UnrealBloomPass', 'postprocessing/OutputPass']
        .map((f) => `https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/${f}.js`)]
  },
  {
    from: new Date('2027-01-13T00:00:00+11:00'),
    until: new Date('2027-02-21T00:00:00+11:00'),
    theme: 'cny',
    href: '/cny2027/',
    label: 'Cut a paper-cut for the MYDES window. Window flowers for the Year of the Goat.',
    lines: ['Window flowers for the Year of the Goat', 'One window, cut by everyone', 'Every paper-cut carries a wish', '新年快乐 Happy New Year'],
    cta: 'Cut yours'
  }
];

const bar = document.querySelector('.announce');
if (bar) {
  const now = new Date();
  const season = SEASONS.find((s) => (!s.from || now >= s.from) && now < s.until);
  if (!season) {
    bar.remove();
    document.documentElement.classList.remove('has-announce');
  } else {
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
    const one = track.innerHTML;
    track.innerHTML = one.repeat(4);
    track.append(...[...track.children].map((n) => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
    if (season.prefetch) prefetch(season.prefetch);
  }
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
