// The pixels of the studio's dot pictures (home page and 404): soft squares with rounded corners.
// Each colour is drawn once into a small stamp and copied for every dot, which is much faster than
// drawing thousands of rounded shapes each frame.
export function dotStamp(color, size, dpr) {
  const px = Math.max(2, Math.round(size * dpr));
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, px, px, px * 0.34);
  else g.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2); // older browsers: a round dot
  g.fill();
  return c;
}
