#!/usr/bin/env python3
"""Tells Bing, Yandex and the other IndexNow search engines that the pages in sitemap.xml changed.

Run after a release:  python3 tools/indexnow.py
The key is the name of the <key>.txt file at the site root, which proves the site sent the ping.
Google does not use IndexNow; it reads sitemap.xml (listed in robots.txt).
"""
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
key = next(p.stem for p in ROOT.glob('*.txt') if re.fullmatch(r'[0-9a-f]{32}', p.stem))
urls = re.findall(r'<loc>(https://bymydes\.com/[^<]*)</loc>', (ROOT / 'sitemap.xml').read_text())
body = json.dumps({'host': 'bymydes.com', 'key': key, 'keyLocation': f'https://bymydes.com/{key}.txt', 'urlList': urls}).encode()
req = urllib.request.Request('https://api.indexnow.org/indexnow', data=body, headers={'Content-Type': 'application/json; charset=utf-8'})
with urllib.request.urlopen(req, timeout=30) as res:
    print(res.status, len(urls), 'addresses sent')
