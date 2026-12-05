#!/usr/bin/env python3
"""Writes sitemap.xml: the home page, the Christmas tree and every published studio project.

Runs every day and after each push (.github/workflows/sitemap.yml), so projects published in
the admin appear within a day. Run it by hand with:  python3 tools/build-sitemap.py
Uses only the public anon key from js/config.js, which can read published projects only.
"""
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://bymydes.com'
config = (ROOT / 'js' / 'config.js').read_text()
url = re.search(r"supabaseUrl:\s*'([^']+)'", config).group(1)
key = re.search(r"supabaseAnonKey:\s*'([^']+)'", config, re.S).group(1)

query = 'select=slug,cover_url,updated_at&published=eq.true&order=sort.asc,created_at.desc'
req = urllib.request.Request(f'{url}/rest/v1/studio_projects?{query}', headers={'apikey': key, 'Authorization': f'Bearer {key}'})
with urllib.request.urlopen(req, timeout=30) as res:
    projects = json.load(res)

newest = max((p['updated_at'] for p in projects), default=None)
entries = [(f'{SITE}/', newest, None), (f'{SITE}/christmas2026/', None, f'{SITE}/assets/christmas2026-share.jpg'),
           (f'{SITE}/cny2027/', None, f'{SITE}/assets/cny2027-share.jpg')]
entries += [(f"{SITE}/project?p={urllib.parse.quote(p['slug'])}", p['updated_at'], p.get('cover_url')) for p in projects]

lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
]
for loc, updated, image in entries:
    lines.append('  <url>')
    lines.append(f'    <loc>{escape(loc)}</loc>')
    if updated:
        lines.append(f'    <lastmod>{updated[:10]}</lastmod>')
    if image:
        lines.append(f'    <image:image><image:loc>{escape(image)}</image:loc></image:image>')
    lines.append('  </url>')
lines.append('</urlset>')
(ROOT / 'sitemap.xml').write_text('\n'.join(lines) + '\n')
print(f'sitemap.xml: {len(entries)} addresses')
