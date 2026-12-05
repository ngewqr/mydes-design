// One project, written like a short article: title, story, cover and gallery.
import { cover } from './shared/art.js';
import { listProjects, getProject, safeImage } from './shared/projects.js';
import { inline } from './shared/richtext.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// /work/<slug>/ (the address people share) or the older /project?p=<slug>.
const slug = new URLSearchParams(location.search).get('p') || decodeURIComponent((location.pathname.match(/^\/work\/([^/]+)/) || [])[1] || '');
const SITE = 'https://bymydes.com/';

// Sets or creates a <meta> or <link> tag in the head.
function headTag(tag, key, keyValue, attr, value) {
  let el = document.head.querySelector(`${tag}[${key}="${keyValue}"]`);
  if (!el) {
    el = document.createElement(tag);
    el.setAttribute(key, keyValue);
    document.head.append(el);
  }
  el.setAttribute(attr, value);
}

// Search and share details for this project: description, canonical address, share tags and
// schema.org data (CreativeWork by MYDES, plus breadcrumbs). Sample projects are kept out of search.
function describe(p, image) {
  const url = `${SITE}work/${encodeURIComponent(p.slug)}/`;
  const title = `${p.title} · MYDES`;
  const text = (p.summary || `${p.title}, ${[p.kind, p.year].filter(Boolean).join(', ')}, by MYDES, a digital branding studio.`).slice(0, 300);
  const img = image || `${SITE}assets/og-mydes.png`;
  headTag('meta', 'name', 'description', 'content', text);
  headTag('link', 'rel', 'canonical', 'href', url);
  headTag('meta', 'property', 'og:title', 'content', title);
  headTag('meta', 'property', 'og:description', 'content', text);
  headTag('meta', 'property', 'og:url', 'content', url);
  headTag('meta', 'property', 'og:image', 'content', img);
  headTag('meta', 'name', 'twitter:title', 'content', title);
  headTag('meta', 'name', 'twitter:description', 'content', text);
  headTag('meta', 'name', 'twitter:image', 'content', img);
  if (p.sample) {
    headTag('meta', 'name', 'robots', 'content', 'noindex');
    return;
  }
  const org = { '@type': 'Organization', '@id': `${SITE}#organization`, name: 'MYDES', url: SITE };
  const images = [image, ...(p.content || []).flatMap((b) => (b.type === 'image' ? [b.url] : b.type === 'pair' ? b.urls || [] : []))]
    .map(safeImage).filter(Boolean);
  const work = {
    '@type': 'CreativeWork',
    '@id': `${url}#work`,
    name: p.title,
    url,
    description: text,
    creator: org,
    publisher: org,
    inLanguage: 'en',
    mainEntityOfPage: url
  };
  if (p.kind) work.genre = p.kind;
  if (p.year) work.dateCreated = String(p.year);
  if (images.length) work.image = [...new Set(images)];
  if (p.created_at) work.datePublished = p.created_at;
  if (p.updated_at) work.dateModified = p.updated_at;
  const crumbs = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: p.title, item: url }
    ]
  };
  const ld = document.createElement('script');
  ld.type = 'application/ld+json';
  ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': [work, crumbs] });
  document.head.append(ld);
}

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
  if (!p) {
    $('missing').hidden = false;
    headTag('meta', 'name', 'robots', 'content', 'noindex');
    return;
  }
  document.title = `${p.title} · MYDES`;
  describe(p, safeImage(p.cover_url));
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
    $('next').href = `/work/${encodeURIComponent(next.slug)}/`;
    $('nextTitle').textContent = next.title;
    $('next').hidden = false;
  }
  $('post').hidden = false;
}
render();
