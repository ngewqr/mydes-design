// Placeholder cover artwork for the sample projects, drawn as SVG so it stays sharp.
// Replace with real project photography.
export function cover(p, w = 800, h = 600) {
  const cx = w / 2, cy = h / 2, u = Math.min(w, h) / 100;
  const initial = p.title[0];
  let art = '';
  if (p.type === 'packaging') {
    // Three tins of different heights on a shelf line.
    const tins = [[-26, 34, p.a], [0, 46, p.b], [26, 28, p.a]];
    art = tins.map(([dx, th, col], i) => {
      const x = cx + dx * u - 10 * u, y = cy + 24 * u - th * u;
      return `<rect x="${x}" y="${y}" width="${20 * u}" height="${th * u}" rx="${2.4 * u}" fill="${col}"/>
        <rect x="${x}" y="${y}" width="${20 * u}" height="${4 * u}" rx="${1.6 * u}" fill="${p.bg}" opacity=".35"/>
        <circle cx="${x + 10 * u}" cy="${y + th * u * 0.58}" r="${5.4 * u}" fill="${p.bg}"/>
        <text x="${x + 10 * u}" y="${y + th * u * 0.58 + 2.2 * u}" font-size="${6.4 * u}" text-anchor="middle" fill="${col}" font-family="Urbanist, sans-serif" font-weight="700">${initial}</text>`;
    }).join('') + `<rect x="${cx - 40 * u}" y="${cy + 24 * u}" width="${80 * u}" height="${1.2 * u}" fill="${p.b}" opacity=".5"/>`;
  } else if (p.type === 'identity') {
    art = `<circle cx="${cx}" cy="${cy}" r="${30 * u}" fill="${p.a}"/>
      <text x="${cx}" y="${cy + 13 * u}" font-size="${38 * u}" text-anchor="middle" fill="${p.bg}" font-family="Urbanist, sans-serif" font-weight="700">${initial}</text>
      <circle cx="${cx + 24 * u}" cy="${cy - 22 * u}" r="${5 * u}" fill="${p.b}"/>`;
  } else if (p.type === 'character') {
    art = `<ellipse cx="${cx}" cy="${cy + 6 * u}" rx="${28 * u}" ry="${26 * u}" fill="${p.a}"/>
      <path d="M${cx - 24 * u} ${cy - 2 * u} l${-4 * u} ${-24 * u} l${18 * u} ${10 * u}z M${cx + 24 * u} ${cy - 2 * u} l${4 * u} ${-24 * u} l${-18 * u} ${10 * u}z" fill="${p.a}"/>
      <circle cx="${cx - 9 * u}" cy="${cy + 2 * u}" r="${3 * u}" fill="${p.b}"/><circle cx="${cx + 9 * u}" cy="${cy + 2 * u}" r="${3 * u}" fill="${p.b}"/>
      <circle cx="${cx - 16 * u}" cy="${cy + 11 * u}" r="${3.4 * u}" fill="${p.bg}" opacity=".55"/><circle cx="${cx + 16 * u}" cy="${cy + 11 * u}" r="${3.4 * u}" fill="${p.bg}" opacity=".55"/>
      <path d="M${cx - 4 * u} ${cy + 10 * u} q${4 * u} ${4 * u} ${8 * u} 0" stroke="${p.b}" stroke-width="${1.6 * u}" fill="none" stroke-linecap="round"/>`;
  } else {
    // Styling: plinths with a vase and a sphere under an arch.
    art = `<path d="M${cx - 30 * u} ${cy + 28 * u} v${-34 * u} a${30 * u} ${30 * u} 0 0 1 ${60 * u} 0 v${34 * u}z" fill="${p.bg}" stroke="${p.a}" stroke-width="${0.8 * u}" opacity=".9"/>
      <rect x="${cx - 22 * u}" y="${cy + 10 * u}" width="${18 * u}" height="${18 * u}" fill="${p.a}"/>
      <rect x="${cx + 2 * u}" y="${cy + 18 * u}" width="${20 * u}" height="${10 * u}" fill="${p.a}" opacity=".8"/>
      <path d="M${cx - 16 * u} ${cy + 10 * u} c${-4 * u} ${-8 * u} ${-2 * u} ${-16 * u} ${2 * u} ${-20 * u} h${2 * u} c${4 * u} ${4 * u} ${6 * u} ${12 * u} ${2 * u} ${20 * u}z" fill="${p.b}"/>
      <circle cx="${cx + 12 * u}" cy="${cy + 11 * u}" r="${7 * u}" fill="${p.b}" opacity=".9"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${p.bg}"/>${art}</svg>`;
}

export const coverURL = (p, w, h) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cover(p, w, h));
