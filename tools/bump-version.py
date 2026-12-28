#!/usr/bin/env python3
"""Gives every script and stylesheet a new ?v= address so browsers load the new
files right after an update instead of reusing cached ones for up to 10 minutes.

Run before committing a release:  python3 tools/bump-version.py
"""
import json
import re
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ['index.html', 'project.html', '404.html', 'christmas2026/index.html', 'cny2027/index.html', 'kitchen/index.html', 'admin/index.html', 'admin/projects.html', 'admin/ornaments.html', 'admin/papercuts.html']
VERSION = time.strftime('%Y%m%d%H%M')
MODULES = sorted(f'/{p.relative_to(ROOT).as_posix()}' for d in ('js', 'js/cny', 'js/kitchen', 'admin') for p in (ROOT / d).glob('*.js'))
THREE = {
    'three': 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
    'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/',
}

def importmap():
    imports = dict(THREE)
    # Modules import each other by address; the map sends those to the versioned address.
    for path in MODULES:
        imports[path] = f'{path}?v={VERSION}'
    body = json.dumps({'imports': imports}, indent=2)
    return f'<script type="importmap">\n{body}\n</script>'

for page in PAGES:
    path = ROOT / page
    html = path.read_text()
    html = re.sub(r'<script type="importmap">.*?</script>', lambda m: importmap(), html, count=1, flags=re.S)
    html = re.sub(r'((?:src|href)="/?(?:(?:(?:js|css|admin|shared)/[\w/-]+|app|style|project)\.(?:js|css)|favicon\.ico|assets/apple-touch-icon\.png))(?:\?v=\w+)?"', rf'\1?v={VERSION}"', html)
    path.write_text(html)
    print(f'{page}: v={VERSION}')
