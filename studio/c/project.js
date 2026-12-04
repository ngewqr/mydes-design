// One project, written like a short article: title, story, cover and gallery.
import { cover } from '../shared/art.js';
import { listProjects, getProject, safeImage } from '../shared/projects.js';
import { inline } from '../shared/richtext.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const slug = new URLSearchParams(location.search).get('p') || '';

// Shows a picture blocky first, then sharper in steps, then the real image.
function pixelImage(src, alt, w, h) {
  const fig = document.createElement('div');
  fig.className = 'frame';
  // Reserve the space before the picture arrives, so the page does not jump.
  if (w && h) fig.style.aspectRatio = `${w} / ${h}`;
  const img = new Image();
  img.alt = alt;
  img.decoding = 'async';
  fig.append(img);
  img.onload = () => {
    if (reduced) return;
    const c = document.createElement('canvas');
    c.className = 'pix';
    c.setAttribute('aria-hidden', 'true');
    fig.append(c);
    const g = c.getContext('2d');
    const ratio = img.naturalHeight / img.naturalWidth;
    const steps = [6, 12, 24, 48, 96, 192];
    let i = 0;
    const step = () => {
      if (i >= steps.length) { c.classList.add('done'); setTimeout(() => c.remove(), 600); return; }
      const w = steps[i++];
      c.width = w;
      c.height = Math.max(1, Math.round(w * ratio));
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, c.width, c.height);
      setTimeout(step, 110);
    };
    // Start when the picture scrolls into view.
    new IntersectionObserver((entries, obs) => {
      if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); step(); }
    }, { threshold: 0.15 }).observe(fig);
    // Until then, show the blockiest version.
    c.width = steps[0];
    c.height = Math.max(1, Math.round(steps[0] * ratio));
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, c.width, c.height);
  };
  img.src = src;
  return { fig, img };
}

async function render() {
  const [p, all] = await Promise.all([getProject(slug), listProjects()]);
  $('main').removeAttribute('aria-busy');
  if (!p) { $('missing').hidden = false; return; }
  document.title = `${p.title} · MYDES`;
  $('meta').textContent = [p.kind, p.year, p.sample ? 'sample project' : null].filter(Boolean).join(' · ');
  $('title').textContent = p.title;
  $('lead').textContent = p.summary || '';
  $('lead').hidden = !p.summary;

  const hero = $('hero');
  const src = safeImage(p.cover_url);
  if (src) {
    const { fig } = pixelImage(src, p.title);
    hero.replaceWith(fig);
    fig.className = 'hero';
    fig.id = 'hero';
  } else if (p.sample) hero.innerHTML = cover(p.sample, 1600, 1200);
  else hero.hidden = true;

  // The story, block by block.
  const story = (p.content || []).map((b) => {
    if (b.type === 'text') { const el = document.createElement('p'); el.append(inline(b.text)); return el; }
    if (b.type === 'heading') { const el = document.createElement('h2'); el.textContent = b.text; return el; }
    if (b.type === 'quote') {
      const q = document.createElement('blockquote');
      const t = document.createElement('p');
      t.textContent = b.text;
      q.append(t);
      if (b.by) { const c = document.createElement('cite'); c.textContent = b.by; q.append(c); }
      return q;
    }
    if (b.type === 'image' || b.type === 'pair') {
      const urls = (b.type === 'image' ? [b.url] : b.urls || []).map(safeImage).filter(Boolean);
      if (!urls.length) return null;
      const fig = document.createElement('figure');
      const holder = b.type === 'pair' && urls.length > 1 ? Object.assign(document.createElement('div'), { className: 'pair' }) : fig;
      urls.forEach((u) => holder.append(pixelImage(u, b.caption || p.title, b.type === 'image' ? b.w : 0, b.type === 'image' ? b.h : 0).fig));
      if (holder !== fig) fig.append(holder);
      if (b.caption) { const c = document.createElement('figcaption'); c.textContent = b.caption; fig.append(c); }
      return fig;
    }
    return null;
  }).filter(Boolean);
  $('story').replaceChildren(...story);
  $('story').hidden = !story.length;

  const list = all.projects;
  const at = list.findIndex((x) => x.slug === p.slug);
  if (list.length > 1 && at >= 0) {
    const next = list[(at + 1) % list.length];
    $('next').href = `project.html?p=${encodeURIComponent(next.slug)}`;
    $('nextTitle').textContent = next.title;
    $('next').hidden = false;
  }
  $('post').hidden = false;
}
render();
