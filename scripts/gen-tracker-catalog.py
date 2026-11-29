#!/usr/bin/env python3
"""Builds the tracker model catalog for the app and the web from Traccar's official device list.

Source: https://www.traccar.org/devices/ (device name, protocol, port). Every protocol there is
built into the XMart Track server with the same port. Writes:
  traccar-web/src/resources/trackerCatalog.json
  mobile/src/data/trackerCatalog.json
as [[name, protocol, port], ...]; clone devices get protocol "clone" (several protocols are tried)
and Bluetooth tags that need Google's relay get protocol "relay" (not supported on our own server).
Run from the repository root:  python3 scripts/gen-tracker-catalog.py [saved-devices.html]
"""
import html
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(path=None):
    if path:
        return open(path, encoding='utf-8').read()
    request = urllib.request.Request('https://www.traccar.org/devices/', headers={'User-Agent': 'Mozilla/5.0'})
    return urllib.request.urlopen(request, timeout=60).read().decode('utf-8')


def parse(page):
    body = page[page.index('id="devices"'):]
    out = []
    seen = set()
    for row in re.findall(r'<tr>(.*?)</tr>', body, re.S):
        cells = re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)
        if len(cells) < 3:
            continue
        text = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', c))).strip() for c in cells[:3]]
        name = text[0].replace('RECOMMENDED', '').strip()
        protocol, port = text[1], text[2]
        if port == 'clones':
            protocol, port = 'clone', 0
        elif port == 'relay':
            protocol, port = 'relay', 0
        else:
            port = int(port)
        key = (name.lower(), protocol)
        if name and key not in seen:
            seen.add(key)
            out.append([name, protocol, port])
    return out


def main():
    catalog = parse(load(sys.argv[1] if len(sys.argv) > 1 else None))
    data = json.dumps(catalog, ensure_ascii=False, separators=(',', ':'))
    for path in ('traccar-web/src/resources/trackerCatalog.json', 'mobile/src/data/trackerCatalog.json'):
        with open(os.path.join(ROOT, path), 'w', encoding='utf-8') as f:
            f.write(data + '\n')
    print(f'{len(catalog)} models, {len({c[1] for c in catalog})} protocols')


if __name__ == '__main__':
    main()
