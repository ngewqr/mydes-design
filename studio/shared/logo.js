// The MYDES wordmark, traced as pen strokes along the middle of each letter (in the
// logo's own 635 x 200 coordinates). Drawing these thick strokes as a mask over the
// real logo reveals it as if written by hand, and ends on the exact logo.
export const LOGO = {
  src: new URL('../../assets/mydes-logo.png', import.meta.url).href,
  width: 635,
  height: 200,
  pen: 60,
  // One array per letter, one path per pen stroke, in writing order.
  letters: [
    ['M22 174 C27 125 33 75 40 34 C52 54 66 84 84 86 C104 82 122 56 137 34 C141 85 145 130 146 174'],
    ['M206 34 C205 75 214 94 240 94 C262 94 274 70 283 28', 'M283 30 C277 75 266 115 258 140 C250 162 228 171 194 168'],
    ['M330 32 C327 80 322 130 317 172', 'M332 28 C372 22 394 68 394 108 C394 150 362 176 318 172'],
    ['M500 22 C474 25 458 28 452 42 C446 82 441 125 442 164 C462 166 480 165 497 160', 'M446 90 C466 88 484 87 500 85'],
    ['M606 28 C580 24 557 30 552 52 C548 78 576 94 594 108 C614 124 616 152 598 164 C584 172 562 170 543 166']
  ]
};

// Loads the logo and returns a canvas of it recoloured to the given colour.
export function tintedLogo(color, scale = 2) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = LOGO.width * scale;
      c.height = LOGO.height * scale;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = reject;
    img.src = LOGO.src;
  });
}
