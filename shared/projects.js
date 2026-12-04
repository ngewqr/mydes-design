// Loads published studio projects from Supabase. There are no stand-in samples on the live site.
import { CONFIG } from '/js/config.js';

const REST = `${CONFIG.supabaseUrl}/rest/v1/studio_projects`;
const HEADERS = { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}` };
export const IMAGE_PREFIX = `${CONFIG.supabaseUrl}/storage/v1/object/public/studio-images/`;

// Only show images from the studio bucket.
export const safeImage = (url) => (typeof url === 'string' && url.startsWith(IMAGE_PREFIX) ? url : null);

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
    /* show nothing */
  }
  return { real: false, projects: [] };
}

export async function getProject(slug) {
  try {
    const rows = await get(`select=*&published=eq.true&slug=eq.${encodeURIComponent(slug)}`);
    if (rows.length) return rows[0];
  } catch (e) {
    /* fall through */
  }
  return null;
}
