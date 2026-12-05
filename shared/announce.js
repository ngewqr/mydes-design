// The scrolling banner at the top of the studio pages. It follows the seasons on its own:
// the Christmas tree until 7 January, then the Chinese New Year window from its launch until the
// Lantern Festival. Outside those dates the banner removes itself, so nothing needs editing.
const SEASONS = [
  {
    until: new Date('2027-01-07T00:00:00+08:00')
    // Christmas: the banner as written in the page.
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
  }
}
