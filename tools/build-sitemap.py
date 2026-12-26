#!/usr/bin/env python3
"""Writes sitemap.xml and a share page for every published studio project.

Each project gets /work/<slug>/index.html: a copy of project.html with the title, description and
cover already in the share tags, because WhatsApp, Facebook and LinkedIn read the page without
running its scripts. Pages for projects that are no longer published are removed.

Runs every hour and after each push (.github/workflows/sitemap.yml), so projects published in
the admin get their share page within the hour. Until then /work/<slug>/ falls back to project.html
through 404.html. Run it by hand with:  python3 tools/build-sitemap.py
Add --ping to also tell Bing and the other IndexNow search engines about every address (after a release).
The IndexNow key is the <32 hex>.txt file at the site root. Google reads the sitemap instead.
Uses only the public anon key from js/config.js, which can read published projects only.
"""
import html
import json
import re
import shutil
import sys
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://bymydes.com'
config = (ROOT / 'js' / 'config.js').read_text()
url = re.search(r"supabaseUrl:\s*'([^']+)'", config).group(1)
key = re.search(r"supabaseAnonKey:\s*'([^']+)'", config, re.S).group(1)

query = 'select=slug,title,summary,kind,year,cover_url,updated_at&published=eq.true&order=sort.asc,created_at.desc'
req = urllib.request.Request(f'{url}/rest/v1/studio_projects?{query}', headers={'apikey': key, 'Authorization': f'Bearer {key}'})
with urllib.request.urlopen(req, timeout=30) as res:
    projects = json.load(res)

newest = max((p['updated_at'] for p in projects), default=None)
def changed(*paths):
    # Last commit date of a page's files, so search engines know when to look again.
    try:
        out = subprocess.run(['git', 'log', '-1', '--format=%cI', '--', *paths], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        return out or None
    except OSError:
        return None

newest = max(filter(None, (newest, changed('index.html', 'app.js', 'style.css'))), default=None)
entries = [(f'{SITE}/', newest, None),
           (f'{SITE}/kitchen/', changed('kitchen', 'js/kitchen', 'css/kitchen.css'), f'{SITE}/assets/kitchen-share-2.jpg'),
           (f'{SITE}/cny2027/', changed('cny2027', 'js/cny'), f'{SITE}/assets/cny2027-share.jpg'),
           (f'{SITE}/christmas2026/', changed('christmas2026'), f'{SITE}/assets/christmas2026-share.jpg')]
IMAGE_PREFIX = f'{url}/storage/v1/object/public/studio-images/'
SLUG = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
projects = [p for p in projects if SLUG.match(p.get('slug') or '')]
image = lambda p: p['cover_url'] if (p.get('cover_url') or '').startswith(IMAGE_PREFIX) else None
entries += [(f"{SITE}/work/{p['slug']}/", p['updated_at'], image(p)) for p in projects]

# Share pages: /work/<slug>/index.html.
template = (ROOT / 'project.html').read_text()

def tag(page, pattern, new):
    page, n = re.subn(pattern, lambda m: new, page, count=1)
    assert n == 1, pattern
    return page

def share_page(p):
    a = lambda v: html.escape(v, quote=True)
    link = f"{SITE}/work/{p['slug']}/"
    title = f"{p['title']} · MYDES"
    detail = ', '.join(str(x) for x in (p.get('kind'), p.get('year')) if x)
    text = (p.get('summary') or f"{p['title']}{', ' + detail if detail else ''}, by MYDES, a digital branding studio.")[:300]
    img = image(p) or f'{SITE}/assets/og-mydes.png'
    page = tag(template, r'<title>.*?</title>', f'<title>{a(title)}</title>')
    page = tag(page, r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{a(text)}">\n<link rel="canonical" href="{a(link)}">')
    page = tag(page, r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{a(title)}">\n<meta property="og:description" content="{a(text)}">\n<meta property="og:url" content="{a(link)}">')
    page = tag(page, r'<meta property="og:image" content="[^"]*">', f'<meta property="og:image" content="{a(img)}">')
    page = tag(page, r'<meta name="twitter:card" content="[^"]*">', f'<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="{a(title)}">\n<meta name="twitter:description" content="{a(text)}">\n<meta name="twitter:image" content="{a(img)}">')
    return page

work = ROOT / 'work'
keep = {p['slug'] for p in projects}
if work.exists():
    for d in work.iterdir():
        if d.is_dir() and d.name not in keep:
            shutil.rmtree(d)
for p in projects:
    (work / p['slug']).mkdir(parents=True, exist_ok=True)
    (work / p['slug'] / 'index.html').write_text(share_page(p))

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
print(f'sitemap.xml: {len(entries)} addresses, {len(projects)} share pages')

if '--ping' in sys.argv:
    key = next(p.stem for p in ROOT.glob('*.txt') if re.fullmatch(r'[0-9a-f]{32}', p.stem))
    body = json.dumps({'host': 'bymydes.com', 'key': key, 'keyLocation': f'{SITE}/{key}.txt',
                       'urlList': [loc for loc, _, _ in entries]}).encode()
    ping = urllib.request.Request('https://api.indexnow.org/indexnow', data=body, headers={'Content-Type': 'application/json; charset=utf-8'})
    with urllib.request.urlopen(ping, timeout=30) as res:
        print(f'IndexNow: {res.status}, {len(entries)} addresses')
