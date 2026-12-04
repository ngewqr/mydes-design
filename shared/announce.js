// The scrolling banner at the top of the studio pages. It points to the Christmas tree and
// removes itself after UNTIL, so nothing needs editing when the season ends.
const UNTIL = new Date('2027-01-07T00:00:00+08:00');

const bar = document.querySelector('.announce');
if (bar) {
  if (new Date() >= UNTIL) {
    bar.remove();
    document.documentElement.classList.remove('has-announce');
  } else {
    // Repeat the message enough times to fill wide screens, then scroll it endlessly.
    const track = bar.querySelector('.announce-track');
    const one = track.innerHTML;
    track.innerHTML = one.repeat(4);
    track.append(...[...track.children].map((n) => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
  }
}
