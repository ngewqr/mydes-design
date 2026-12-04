// Loads studio projects from Supabase. Until any are published, the sample projects are used.
import { CONFIG } from '../../js/config.js';
import { PROJECTS } from './content.js';

const REST = `${CONFIG.supabaseUrl}/rest/v1/studio_projects`;
const HEADERS = { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}` };
export const IMAGE_PREFIX = `${CONFIG.supabaseUrl}/storage/v1/object/public/studio-images/`;

// Only show images from the studio bucket.
export const safeImage = (url) => (typeof url === 'string' && url.startsWith(IMAGE_PREFIX) ? url : null);

const fromSample = (p) => ({ slug: p.slug, title: p.title, kind: p.kind, year: p.year, summary: p.text, body: '', cover_url: null, gallery: [], sample: p });

async function get(query) {
  const res = await fetch(`${REST}?${query}`, { headers: HEADERS });
  if (!res.ok) throw new Error('load failed');
  return res.json();
}

// Returns { real, projects } in display order.
export async function listProjects() {
  try {
    const rows = await get('select=slug,title,kind,year,summary,cover_url&published=eq.true&order=sort.asc,created_at.desc');
    if (rows.length) return { real: true, projects: rows };
  } catch (e) {
    /* fall through to samples */
  }
  return { real: false, projects: PROJECTS.map(fromSample) };
}

export async function getProject(slug) {
  try {
    const rows = await get(`select=*&published=eq.true&slug=eq.${encodeURIComponent(slug)}`);
    if (rows.length) return rows[0];
  } catch (e) {
    /* fall through */
  }
  const s = PROJECTS.find((p) => p.slug === slug);
  return s ? fromSample(s) : null;
}
